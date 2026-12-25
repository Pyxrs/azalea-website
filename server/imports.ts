// Files that lab-azalea-export (a root timer on the host) copies out of the AMP servers
// into /import every minute: names, vanilla stats, mod lists, Ledger block activity, AMP state.
import { readdirSync, readFileSync, statSync } from "node:fs";

const join = (...parts: string[]) => parts.join("/");

export const ACTIVITY_STEP = 600; // Ledger buckets are 10 minutes

export interface AmpState {
  state: string; // running, sleeping, starting, stopped, ...
  maxPlayers?: number;
  players?: number;
}

export interface Mod {
  file: string;
  id?: string;
  name: string;
  version?: string;
  description?: string;
  environment?: string; // "*", "server", "client"
  homepage?: string;
}

export interface ServerImport {
  names: Map<string, string>; // uuid -> name
  whitelist: Set<string>;
  ledgerJoins: Map<string, { first: number; last: number }>;
  stats: Map<string, { mtime: number; stats: Record<string, Record<string, number>> }>;
  mods: Mod[];
  /** Ledger activity: bucket start -> players who did something in those 10 minutes. */
  buckets: Map<number, string[]>;
  /** Per player: placed / broken / kills / items / changed / other, summed over all days. */
  counts: Map<string, Record<string, number>>;
  /** Stretches of days with Ledger activity (unix seconds, UTC midnight). Quiet gaps of up
   * to 3 days count as covered (nobody on); longer gaps don't (the server was likely off). */
  coverage: { from: number; to: number }[];
}

const readJson = <T>(path: string, fallback: T): T => {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return fallback;
  }
};

const ledgerTime = (s: string) => Math.floor(Date.parse(s.replace(" ", "T") + "Z") / 1000);

export class Imports {
  #root: string;
  #cache = new Map<string, { at: number; data: ServerImport }>();
  #amp: { at: number; data: { updated: number; servers: Record<string, AmpState> } } | null = null;

  constructor(root: string) {
    this.#root = root;
  }

  amp(key: string): AmpState | null {
    const now = Date.now();
    if (!this.#amp || now - this.#amp.at > 20_000) {
      this.#amp = { at: now, data: readJson(join(this.#root, "amp.json"), { updated: 0, servers: {} }) };
    }
    const d = this.#amp.data;
    if (now / 1000 - d.updated > 180) return null; // stale: the exporter isn't running
    return d.servers[key] ?? null;
  }

  server(key: string): ServerImport {
    const hit = this.#cache.get(key);
    if (hit && Date.now() - hit.at < 60_000) return hit.data;
    const data = this.#load(key);
    this.#cache.set(key, { at: Date.now(), data });
    return data;
  }

  #load(key: string): ServerImport {
    const dir = join(this.#root, key);
    const p = readJson<{
      names?: Record<string, string>;
      whitelist?: string[];
      ledger?: Record<string, { name: string; firstJoin: string; lastJoin: string }>;
    }>(join(dir, "players.json"), {});
    const names = new Map(Object.entries(p.names ?? {}));
    const ledgerJoins = new Map<string, { first: number; last: number }>();
    for (const [uuid, l] of Object.entries(p.ledger ?? {})) {
      ledgerJoins.set(uuid, { first: ledgerTime(l.firstJoin), last: ledgerTime(l.lastJoin) });
    }

    const stats = new Map<string, { mtime: number; stats: Record<string, Record<string, number>> }>();
    try {
      for (const e of readdirSync(join(dir, "stats"), { withFileTypes: true })) {
        if (!e.isFile() || !e.name.endsWith(".json")) continue;
        const path = join(dir, "stats", e.name);
        const s = readJson<{ stats?: Record<string, Record<string, number>> }>(path, {});
        if (!s.stats) continue;
        const mtime = Math.floor(statSync(path).mtimeMs / 1000);
        stats.set(e.name.slice(0, 36), { mtime, stats: s.stats });
      }
    } catch { /* no stats yet */ }

    const buckets = new Map<number, string[]>();
    const counts = new Map<string, Record<string, number>>();
    const active: number[] = [];
    try {
      for (const name of readdirSync(join(dir, "activity"))) {
        const m = /^(\d{4}-\d{2}-\d{2})\.json$/.exec(name);
        if (!m) continue;
        const day = Date.parse(m[1] + "T00:00:00Z") / 1000;
        const d = readJson<{ buckets?: Record<string, string[]>; counts?: Record<string, Record<string, number>> }>(
          join(dir, "activity", name),
          {},
        );
        for (const [t, uuids] of Object.entries(d.buckets ?? {})) buckets.set(Number(t), uuids);
        for (const [uuid, c] of Object.entries(d.counts ?? {})) {
          const acc = counts.get(uuid) ?? {};
          for (const [k, v] of Object.entries(c)) acc[k] = (acc[k] ?? 0) + v;
          counts.set(uuid, acc);
        }
        if (Object.keys(d.buckets ?? {}).length) active.push(day);
      }
    } catch { /* no Ledger */ }

    const coverage: { from: number; to: number }[] = [];
    for (const day of active.sort((a, b) => a - b)) {
      const last = coverage[coverage.length - 1];
      if (last && day - last.to <= 3 * 86400) last.to = day + 86400;
      else coverage.push({ from: day, to: day + 86400 });
    }
    return {
      names,
      whitelist: new Set(p.whitelist ?? []),
      ledgerJoins,
      stats,
      mods: readJson<Mod[]>(join(dir, "mods.json"), []),
      buckets,
      counts,
      coverage,
    };
  }
}
