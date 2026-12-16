// History and player numbers for the Stats and Players pages.
// Two sources: what this site recorded (5-minute buckets, sessions) and, for the time
// before it started recording, Ledger block activity (who did something in each 10
// minutes). Points from Ledger are flagged `est`: they count active players, so they
// undercount AFK players.
import { ACTIVITY_STEP, Imports, ServerImport } from "./imports.ts";
import { Session, STEP, Store } from "./store.ts";
import type { SiteConfig } from "./config.ts";

export const RANGES: Record<string, { span: number | null; step: number }> = {
  "24h": { span: 86400, step: 300 },
  "7d": { span: 7 * 86400, step: 1800 },
  "30d": { span: 30 * 86400, step: 7200 },
  "90d": { span: 90 * 86400, step: 21600 },
  "all": { span: null, step: 86400 },
};

// --- time zones -------------------------------------------------------------------

const zones = new Map<string, (t: number) => { day: string; weekday: number; hour: number }>();

export function validZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Local calendar day, weekday (0 = Monday) and hour of a unix time in `tz`. */
function zone(tz: string) {
  let f = zones.get(tz);
  if (f) return f;
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const memo = new Map<number, { day: string; weekday: number; hour: number }>();
  f = (t: number) => {
    const k = Math.floor(t / 900);
    let r = memo.get(k);
    if (r) return r;
    const p: Record<string, string> = {};
    for (const x of fmt.formatToParts(new Date(k * 900_000))) p[x.type] = x.value;
    r = { day: `${p.year}-${p.month}-${p.day}`, weekday: days.indexOf(p.weekday), hour: Number(p.hour) % 24 };
    if (memo.size > 200_000) memo.clear();
    memo.set(k, r);
    return r;
  };
  if (zones.size > 100) zones.clear();
  zones.set(tz, f);
  return f;
}

/** Monday of the local week containing `day` (YYYY-MM-DD), as YYYY-MM-DD. */
function weekOf(day: string, weekday: number): string {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - weekday);
  return d.toISOString().slice(0, 10);
}

// --- shared ----------------------------------------------------------------------------

type Summary = Record<
  | "playtime" | "deaths" | "mobKills" | "playerKills" | "distance" | "flown" | "mined" | "crafted"
  | "placed" | "trades" | "jumps" | "fish" | "bred" | "enchants" | "chests",
  number
>;

const ticksToSeconds = (t: number) => Math.round(t / 20);

function overlap(s: Session, from: number, to: number) {
  return Math.max(0, Math.min(s.last, to) - Math.max(s.start, from));
}

export class Analytics {
  constructor(private cfg: SiteConfig, private store: Store, private imports: Imports) {}

  #hidden(uuid: string, name?: string) {
    const h = this.cfg.hiddenPlayers;
    return h.includes(uuid) || (name !== undefined && h.includes(name.toLowerCase()));
  }

  /** When this site started recording each server (unix seconds), or Infinity. */
  #measuredFrom(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const s of this.cfg.servers) out[s.key] = this.store.firstBucket(s.key) ?? Infinity;
    return out;
  }

  /** Peak players per window of `step` seconds over [start, end), per server. */
  #series(start: number, end: number, step: number, measuredFrom: Record<string, number>) {
    const rows = this.store.buckets(start, end);
    const byServer = new Map<string, Map<number, { up: number; peak: number }>>();
    for (const r of rows) {
      let m = byServer.get(r.server);
      if (!m) byServer.set(r.server, m = new Map());
      m.set(r.t, r);
    }
    const out: Record<string, { v: (number | null)[]; est: boolean[] }> = {};
    for (const s of this.cfg.servers) {
      const imp = this.imports.server(s.key);
      const measured = byServer.get(s.key) ?? new Map();
      const from = measuredFrom[s.key];
      const v: (number | null)[] = [], est: boolean[] = [];
      for (let w = start; w < end; w += step) {
        if (w + step <= from) {
          if (imp.coverage.some((c) => w < c.to && w + step > c.from)) {
            let peak = 0;
            for (let t = w - (w % ACTIVITY_STEP); t < w + step; t += ACTIVITY_STEP) {
              peak = Math.max(peak, imp.buckets.get(t)?.length ?? 0);
            }
            v.push(peak);
            est.push(true);
          } else {
            v.push(null);
            est.push(false);
          }
          continue;
        }
        let peak: number | null = null;
        for (let t = w; t < w + step; t += STEP) {
          const b = measured.get(t);
          if (b && b.up > 0) peak = Math.max(peak ?? 0, b.peak);
        }
        v.push(peak);
        est.push(false);
      }
      out[s.key] = { v, est };
    }
    return out;
  }

  history(range: string, tz: string) {
    const r = RANGES[range];
    const now = Math.floor(Date.now() / 1000);
    const measuredFrom = this.#measuredFrom();
    const end = Math.ceil((now + 1) / r.step) * r.step;
    let start: number;
    if (r.span !== null) start = end - r.span;
    else {
      let earliest = Math.min(...Object.values(measuredFrom), now);
      for (const s of this.cfg.servers) {
        const cov = this.imports.server(s.key).coverage;
        if (cov.length) earliest = Math.min(earliest, cov[0].from);
      }
      start = Math.floor(earliest / r.step) * r.step;
    }
    const series = this.#series(start, end, r.step, measuredFrom);

    // Headline numbers for the range.
    let peak: { value: number; t: number; server: string } | null = null;
    for (const [key, s] of Object.entries(series)) {
      s.v.forEach((v, i) => {
        if (v !== null && (peak === null || v > peak.value)) peak = { value: v, t: start + i * r.step, server: key };
      });
    }
    const sessions = this.store.sessions(start, end).filter((s) => !this.#hidden(s.uuid));
    const unique = new Set<string>();
    let seconds = 0;
    for (const s of sessions) {
      unique.add(s.uuid);
      seconds += overlap(s, start, end);
    }

    // Players per day (or per week for "all"), per server and in total.
    const z = zone(tz);
    const byWeek = range === "all";
    const unitOf = (t: number) => {
      const p = z(t);
      return byWeek ? weekOf(p.day, p.weekday) : p.day;
    };
    const units: string[] = [];
    for (let t = start; t < end; t += 3600) {
      const u = unitOf(t);
      if (units[units.length - 1] !== u) units.push(u);
    }
    const perUnit = new Map<string, Map<string, Set<string>>>(); // unit -> server -> uuids
    const add = (unit: string, server: string, uuid: string) => {
      let m = perUnit.get(unit);
      if (!m) perUnit.set(unit, m = new Map());
      let set = m.get(server);
      if (!set) m.set(server, set = new Set());
      set.add(uuid);
    };
    for (const s of sessions) {
      for (let t = Math.max(s.start, start); t <= Math.min(s.last, end - 1); t += 3600) add(unitOf(t), s.server, s.uuid);
      if (s.last >= start && s.last < end) add(unitOf(s.last), s.server, s.uuid);
    }
    let estimated = false;
    for (const sc of this.cfg.servers) {
      const imp = this.imports.server(sc.key);
      for (const [t, uuids] of imp.buckets) {
        if (t < start || t >= end || t >= measuredFrom[sc.key]) continue;
        for (const u of uuids) {
          if (this.#hidden(u)) continue;
          add(unitOf(t), sc.key, u);
          unique.add(u);
          seconds += ACTIVITY_STEP;
          estimated = true;
        }
      }
    }
    const days = units.map((u) => {
      const m = perUnit.get(u);
      const row: Record<string, number | string> = { key: u };
      const all = new Set<string>();
      for (const sc of this.cfg.servers) {
        const set = m?.get(sc.key);
        row[sc.key] = set?.size ?? 0;
        set?.forEach((x) => all.add(x));
      }
      row.total = all.size;
      return row;
    });

    // Busiest times: average players online (both servers together) per local weekday and
    // hour, over the hours of the range that have any data.
    const hStart = Math.floor(start / 3600) * 3600;
    const hourly = this.#series(hStart, end, 3600, measuredFrom);
    const sum = Array.from({ length: 7 }, () => new Array(24).fill(0));
    const cnt = Array.from({ length: 7 }, () => new Array(24).fill(0));
    const n = Object.values(hourly)[0]?.v.length ?? 0;
    for (let i = 0; i < n; i++) {
      let total: number | null = null;
      for (const s of Object.values(hourly)) {
        const v = s.v[i];
        if (v !== null) total = (total ?? 0) + v;
      }
      if (total === null) continue;
      const p = z(hStart + i * 3600);
      sum[p.weekday][p.hour] += total;
      cnt[p.weekday][p.hour] += 1;
    }
    const heat = sum.map((row, d) => row.map((v, h) => cnt[d][h] ? Math.round((v / cnt[d][h]) * 100) / 100 : null));

    // Uptime, from this site's own pings.
    const uptime: Record<string, number | null> = {};
    const rows = this.store.buckets(start, end);
    for (const sc of this.cfg.servers) {
      let polls = 0, up = 0;
      for (const b of rows) if (b.server === sc.key) polls += b.polls, up += b.up;
      uptime[sc.key] = polls ? Math.round((up / polls) * 1000) / 10 : null;
    }

    const firstMeasured = Math.min(...Object.values(measuredFrom));
    return {
      range,
      start,
      end,
      step: r.step,
      now,
      tz,
      series,
      measuredFrom: Number.isFinite(firstMeasured) ? firstMeasured : null,
      estimated: estimated || Object.values(series).some((s) => s.est.some(Boolean)),
      summary: { peak, players: unique.size, hours: Math.round(seconds / 360) / 10, uptime },
      units: { kind: byWeek ? "week" : "day", rows: days },
      heat,
    };
  }

  // --- players -------------------------------------------------------------------------

  #summary(imp: ServerImport, uuid: string): Summary | null {
    const st = imp.stats.get(uuid)?.stats;
    const c = st?.["minecraft:custom"] ?? {};
    const sum = (o?: Record<string, number>) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
    let cm = 0;
    for (const [k, v] of Object.entries(c)) if (k.endsWith("_one_cm")) cm += v;
    const led = imp.counts.get(uuid) ?? {};
    if (!st && !imp.counts.has(uuid)) return null;
    return {
      playtime: ticksToSeconds(c["minecraft:play_time"] ?? c["minecraft:play_one_minute"] ?? 0),
      deaths: c["minecraft:deaths"] ?? 0,
      mobKills: c["minecraft:mob_kills"] ?? 0,
      playerKills: c["minecraft:player_kills"] ?? 0,
      distance: Math.round(cm / 100),
      flown: Math.round((c["minecraft:aviate_one_cm"] ?? 0) / 100),
      mined: sum(st?.["minecraft:mined"]),
      crafted: sum(st?.["minecraft:crafted"]),
      placed: led.placed ?? 0,
      trades: c["minecraft:traded_with_villager"] ?? 0,
      jumps: c["minecraft:jump"] ?? 0,
      fish: c["minecraft:fish_caught"] ?? 0,
      bred: c["minecraft:animals_bred"] ?? 0,
      enchants: c["minecraft:enchant_item"] ?? 0,
      chests: c["minecraft:open_chest"] ?? 0,
    };
  }

  #uuids(): Map<string, string> {
    const names = new Map<string, string>(); // uuid -> best known name
    for (const sc of this.cfg.servers) {
      const imp = this.imports.server(sc.key);
      for (const uuid of [...imp.stats.keys(), ...imp.ledgerJoins.keys()]) {
        const n = imp.names.get(uuid);
        if (n || !names.has(uuid)) names.set(uuid, n ?? names.get(uuid) ?? "");
      }
    }
    for (const s of this.store.db.prepare(
      "SELECT uuid, name FROM sessions s WHERE start = (SELECT max(start) FROM sessions WHERE uuid = s.uuid)",
    ).all() as { uuid: string; name: string }[]) names.set(s.uuid, s.name);
    for (const [u, n] of names) if (!n || this.#hidden(u, n)) names.delete(u);
    return names;
  }

  players(online: Map<string, string>) {
    const spans = new Map(this.store.playerSpans().map((s) => [s.uuid, s]));
    const out = [];
    for (const [uuid, name] of this.#uuids()) {
      let first = spans.get(uuid)?.first ?? Infinity, last = spans.get(uuid)?.last ?? 0;
      const servers: Record<string, Summary> = {};
      for (const sc of this.cfg.servers) {
        const imp = this.imports.server(sc.key);
        const j = imp.ledgerJoins.get(uuid);
        if (j) first = Math.min(first, j.first), last = Math.max(last, j.last);
        const s = this.#summary(imp, uuid);
        if (s) servers[sc.key] = s;
      }
      out.push({
        uuid,
        name,
        online: online.get(uuid) ?? null,
        firstSeen: Number.isFinite(first) ? first : null,
        lastSeen: last || null,
        servers,
      });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  }

  player(nameOrUuid: string, online: Map<string, string>, tz: string) {
    const key = nameOrUuid.toLowerCase();
    const all = this.players(online);
    const p = all.find((x) => x.uuid === key || x.name.toLowerCase() === key);
    if (!p) return null;
    const top = (o: Record<string, number> | undefined, n: number) =>
      Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k.replace(/^minecraft:/, ""), v]);
    const details: Record<string, unknown> = {};
    for (const sc of this.cfg.servers) {
      const st = this.imports.server(sc.key).stats.get(p.uuid)?.stats;
      if (!st) continue;
      details[sc.key] = {
        mined: top(st["minecraft:mined"], 8),
        killed: top(st["minecraft:killed"], 8),
        killedBy: top(st["minecraft:killed_by"], 5),
        crafted: top(st["minecraft:crafted"], 8),
      };
    }
    // Minutes active per local day: Ledger buckets before recording began, sessions after.
    const z = zone(tz);
    const minutes = new Map<string, number>();
    const measuredFrom = this.#measuredFrom();
    for (const sc of this.cfg.servers) {
      for (const [t, uuids] of this.imports.server(sc.key).buckets) {
        if (t < measuredFrom[sc.key] && uuids.includes(p.uuid)) {
          const d = z(t).day;
          minutes.set(d, (minutes.get(d) ?? 0) + ACTIVITY_STEP / 60);
        }
      }
    }
    for (const s of this.store.allSessionsOf(p.uuid)) {
      for (let t = s.start; t < s.last; t += 60) {
        const d = z(t).day;
        minutes.set(d, (minutes.get(d) ?? 0) + Math.min(60, s.last - t) / 60);
      }
    }
    return {
      ...p,
      details,
      days: [...minutes].map(([day, m]) => ({ day, minutes: Math.round(m) })).sort((a, b) => a.day.localeCompare(b.day)),
      sessions: this.store.playerSessions(p.uuid, 10).map((s) => ({ server: s.server, start: s.start, end: s.last })),
    };
  }
}
