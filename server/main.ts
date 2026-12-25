// Azalea website server: pings both Minecraft servers every 30 s, records player counts
// and sessions, serves the JSON API and the built Svelte page (dist/).
//
// Env: AZALEA_CONFIG (/config/site.json), AZALEA_DATA (/data), AZALEA_IMPORT (/import),
//      AZALEA_DIST (/app/dist), AZALEA_GALLERY (/gallery), PORT (8080)
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { loadConfig, ServerConfig } from "./config.ts";
import { ping } from "./ping.ts";
import { Store, STEP } from "./store.ts";
import { Imports } from "./imports.ts";
import { Analytics, RANGES, validZone } from "./analytics.ts";

const env = (k: string, d: string) => process.env[k] ?? d;
const cfg = loadConfig(env("AZALEA_CONFIG", "/config/site.json"));
const DATA = env("AZALEA_DATA", "/data");
const DIST = env("AZALEA_DIST", "/app/dist");
const PORT = Number(env("PORT", "8080"));
const POLL_MS = 30_000;
const GALLERY = env("AZALEA_GALLERY", "/gallery");

mkdirSync(`${DATA}/skins`, { recursive: true });
const store = new Store(`${DATA}/azalea.db`);
const imports = new Imports(env("AZALEA_IMPORT", "/import"));
const analytics = new Analytics(cfg, store, imports);
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

// --- live status -------------------------------------------------------------------

type State = "online" | "sleeping" | "starting" | "offline";

interface Live {
  key: string;
  name: string;
  address: string;
  map: string | null;
  description: string;
  sleeps: boolean;
  state: State;
  online: number;
  max: number;
  players: { uuid: string; name: string }[];
  version: string;
  motd: string;
  latencyMs: number | null;
  since: number; // when `state` last changed
  checked: number;
}

const live = new Map<string, Live>();
const favicons = new Map<string, string>();
const hidden = (uuid: string, name: string) => cfg.hiddenPlayers.includes(uuid) || cfg.hiddenPlayers.includes(name.toLowerCase());

async function poll(s: ServerConfig) {
  const now = Math.floor(Date.now() / 1000);
  const amp = imports.amp(s.key);
  let state: State = "offline";
  let r: Awaited<ReturnType<typeof ping>> | null = null;
  try {
    r = await ping(s.pingHost, s.pingPort, s.address);
  } catch { /* unreachable */ }
  if (r) {
    // AMP answers pings for a sleeping server itself. Prefer AMP's own word; without it,
    // AMP's stand-in reply is the one without enforcesSecureChat.
    if (amp) state = amp.state === "sleeping" ? "sleeping" : amp.state === "running" ? "online" : "starting";
    else state = r.secureChatField ? "online" : "sleeping";
  } else if (amp && ["starting", "preparing", "restarting", "updating"].includes(amp.state)) {
    state = "starting";
  }
  const awake = state === "online";
  const players = awake && r ? r.sample.map((p) => ({ uuid: p.id, name: p.name })) : [];
  const prev = live.get(s.key);
  live.set(s.key, {
    key: s.key,
    name: s.name,
    address: s.address,
    map: s.map ?? null,
    description: s.description ?? "",
    sleeps: !!s.sleeps,
    state,
    online: awake && r ? r.online : 0,
    max: (state === "sleeping" ? amp?.maxPlayers : r?.max) ?? amp?.maxPlayers ?? prev?.max ?? 0,
    players: players.filter((p) => !hidden(p.uuid, p.name)),
    version: r?.version ?? prev?.version ?? "",
    motd: awake && r ? r.motd : prev?.motd ?? "",
    latencyMs: r?.latencyMs ?? null,
    since: prev && prev.state === state ? prev.since : now,
    checked: now,
  });
  if (awake && r?.favicon) favicons.set(s.key, r.favicon);

  // Record: one row per 5 minutes, updated on every poll.
  const t = now - (now % STEP);
  const b = store.loadBucket(s.key, t) ?? { server: s.key, t, polls: 0, up: 0, sum: 0, peak: 0 };
  const count = awake && r ? r.online : 0;
  b.polls += 1;
  if (r) b.up += 1;
  b.sum += count;
  b.peak = Math.max(b.peak, count);
  store.saveBucket(b);
  if (awake && r) store.seen(s.key, players.map((p) => ({ id: p.uuid, name: p.name })), now, r.sample.length >= r.online);
  else store.closeAll(s.key);
  if (prev && prev.state !== state) log(`${s.key}: ${prev.state} -> ${state}`);
}

const listeners = new Set<ReadableStreamDefaultController<Uint8Array>>();
const enc = new TextEncoder();

function statusJson() {
  return {
    name: cfg.name,
    servers: cfg.servers.map((s) => live.get(s.key)).filter(Boolean),
    discord: discordInfo,
    updated: Math.floor(Date.now() / 1000),
  };
}

function broadcast() {
  const msg = enc.encode(`data: ${JSON.stringify(statusJson())}\n\n`);
  for (const c of listeners) {
    try {
      c.enqueue(msg);
    } catch {
      listeners.delete(c);
    }
  }
}

async function pollAll() {
  await Promise.all(cfg.servers.map((s) => poll(s).catch((e) => log(`poll ${s.key}:`, e))));
  broadcast();
}

// --- Discord invite (member counts), every 10 minutes ---------------------------------

let discordInfo: { invite: string; name: string; members: number; online: number } | null = null;

async function refreshDiscord() {
  if (!cfg.discordInvite) return;
  try {
    const r = await fetch(
      `https://discord.com/api/v10/invites/${encodeURIComponent(cfg.discordInvite)}?with_counts=true`,
      { signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "azalea-website" } },
    );
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    discordInfo = {
      invite: `https://discord.gg/${cfg.discordInvite}`,
      name: String(d.guild?.name ?? ""),
      members: Number(d.approximate_member_count) || 0,
      online: Number(d.approximate_presence_count) || 0,
    };
  } catch (e) {
    log("discord:", e instanceof Error ? e.message : e);
    discordInfo ??= { invite: `https://discord.gg/${cfg.discordInvite}`, name: "", members: 0, online: 0 };
  }
}

// --- skins (fetched from Mojang by the server, so visitors' browsers never are) -------

const skinFetches = new Map<string, Promise<Uint8Array<ArrayBuffer> | null>>();

async function fetchSkin(uuid: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const r = await fetch(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid.replaceAll("-", "")}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (r.status === 204 || r.status === 404) return null;
  if (!r.ok) throw new Error(`profile HTTP ${r.status}`);
  const prof = await r.json();
  const tex = prof.properties?.find((p: { name: string }) => p.name === "textures");
  if (!tex) return null;
  const url = JSON.parse(atob(tex.value)).textures?.SKIN?.url as string | undefined;
  if (!url) return null;
  const u = new URL(url);
  if (u.hostname !== "textures.minecraft.net") return null;
  u.protocol = "https:";
  const img = await fetch(u, { signal: AbortSignal.timeout(10_000) });
  if (!img.ok) throw new Error(`skin HTTP ${img.status}`);
  const bytes = new Uint8Array(await img.arrayBuffer());
  if (bytes.length > 64_000 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return null;
  return bytes;
}

async function skin(uuid: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const path = `${DATA}/skins/${uuid}.png`;
  const missing = `${DATA}/skins/${uuid}.none`;
  for (const [p, isSkin] of [[path, true], [missing, false]] as const) {
    try {
      const st = statSync(p);
      if (Date.now() - st.mtimeMs < 12 * 3600_000) return isSkin ? readFileSync(p) : null;
    } catch { /* not cached */ }
  }
  let job = skinFetches.get(uuid);
  if (!job) {
    job = fetchSkin(uuid).then((b) => {
      if (b) writeFileSync(path, b);
      else writeFileSync(missing, "");
      return b;
    }).catch((e) => {
      log(`skin ${uuid}:`, e instanceof Error ? e.message : e);
      try {
        return readFileSync(path); // stale copy beats nothing
      } catch {
        return null;
      }
    }).finally(() => skinFetches.delete(uuid));
    skinFetches.set(uuid, job);
  }
  return job;
}

// --- gallery: pictures dropped into a folder (\\lab\dev\azalea\gallery) ---------------
// Optional captions.json there: {"file name.png": "caption"}. Newest first.

const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
const SAFE_NAME = /^[A-Za-z0-9 ._()\-]{1,120}$/;

function gallery(): { file: string; caption: string; t: number }[] {
  let captions: Record<string, string> = {};
  try {
    captions = JSON.parse(readFileSync(`${GALLERY}/captions.json`, "utf8"));
  } catch { /* none */ }
  const out = [];
  try {
    for (const e of readdirSync(GALLERY, { withFileTypes: true })) {
      const ext = e.name.slice(e.name.lastIndexOf(".")).toLowerCase();
      if (!e.isFile() || !IMAGE_TYPES[ext] || !SAFE_NAME.test(e.name) || e.name.startsWith(".")) continue;
      const st = statSync(`${GALLERY}/${e.name}`);
      if (st.size > 25_000_000) continue;
      out.push({
        file: e.name,
        caption: String(captions[e.name] ?? "").slice(0, 300),
        t: Math.floor(st.mtimeMs / 1000),
      });
    }
  } catch { /* no folder */ }
  return out.sort((a, b) => b.t - a.t || a.file.localeCompare(b.file));
}

// --- HTTP ---------------------------------------------------------------------------

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy": [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "connect-src 'self'",
    `frame-src ${[...new Set(cfg.servers.flatMap((s) => (s.map ? [new URL(s.map).origin] : [])))].join(" ") || "'none'"}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join("; "),
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function json(data: unknown, maxAge = 0, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store",
      ...SECURITY_HEADERS,
    },
  });
}

const cache = new Map<string, { at: number; body: unknown }>();
function cached<T>(key: string, ttlMs: number, f: () => T): T {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.body as T;
  const body = f();
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: Date.now(), body });
  return body;
}

const onlineMap = () => {
  const m = new Map<string, string>();
  for (const l of live.values()) for (const p of l.players) m.set(p.uuid, l.key);
  return m;
};

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

async function staticFile(path: string): Promise<Response | null> {
  if (path.includes("..") || path.includes("\0")) return null;
  const file = `${DIST}${path}`;
  try {
    const st = await stat(file);
    if (!st.isFile()) return null;
    const ext = path.slice(path.lastIndexOf("."));
    return new Response(await readFile(file), {
      headers: {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=300",
        ...SECURITY_HEADERS,
      },
    });
  } catch {
    return null;
  }
}

let indexHtml: Uint8Array<ArrayBuffer> | null = null;
async function page(status = 200) {
  indexHtml ??= await readFile(`${DIST}/index.html`);
  return new Response(indexHtml, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", ...SECURITY_HEADERS },
  });
}

const PAGES = /^\/(|map(\/[a-z0-9-]+)?|stats|players(\/[A-Za-z0-9_-]{1,36})?|join|gallery)\/?$/;

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });

  if (path === "/healthz") return new Response("ok");
  if (path === "/api/status") return json(statusJson());
  if (path === "/api/config") {
    return json({
      name: cfg.name,
      tagline: cfg.tagline,
      announcement: cfg.announcement ?? null,
      timezone: cfg.timezone,
      recommendedMods: cfg.recommendedMods,
      rules: cfg.rules,
      gallery: cached("gallery", 30_000, gallery).length,
      servers: cfg.servers.map((s) => ({ key: s.key, name: s.name, address: s.address, map: s.map ?? null, sleeps: !!s.sleeps })),
    }, 60);
  }
  if (path === "/api/live") {
    let ctl: ReadableStreamDefaultController<Uint8Array>;
    let keepalive: ReturnType<typeof setInterval>;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        ctl = c;
        if (listeners.size > 2000) return c.close();
        listeners.add(c);
        c.enqueue(enc.encode(`retry: 5000\ndata: ${JSON.stringify(statusJson())}\n\n`));
        keepalive = setInterval(() => {
          try {
            c.enqueue(enc.encode(": keepalive\n\n"));
          } catch {
            clearInterval(keepalive);
          }
        }, 25_000);
      },
      cancel() {
        listeners.delete(ctl);
        clearInterval(keepalive);
      },
    });
    return new Response(body, {
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
    });
  }
  if (path === "/api/history") {
    const range = url.searchParams.get("range") ?? "24h";
    const tz = url.searchParams.get("tz") ?? cfg.timezone;
    if (!(range in RANGES)) return json({ error: "unknown range" }, 0, 400);
    if (tz.length > 64 || !validZone(tz)) return json({ error: "unknown time zone" }, 0, 400);
    return json(cached(`h:${range}:${tz}`, 60_000, () => analytics.history(range, tz)), 60);
  }
  if (path === "/api/players") {
    return json(cached("players", 30_000, () => analytics.players(onlineMap())), 30);
  }
  let m = /^\/api\/players\/([A-Za-z0-9_-]{1,36})$/.exec(path);
  if (m) {
    const tz = url.searchParams.get("tz") ?? cfg.timezone;
    if (tz.length > 64 || !validZone(tz)) return json({ error: "unknown time zone" }, 0, 400);
    const p = cached(`p:${m[1].toLowerCase()}:${tz}`, 30_000, () => analytics.player(m![1], onlineMap(), tz));
    return p ? json(p, 30) : json({ error: "no such player" }, 0, 404);
  }
  if (path === "/api/gallery") return json(cached("gallery", 30_000, gallery), 30);
  const g = /^\/gallery\/([^/]+)$/.exec(path);
  if (g) {
    let name = "";
    try {
      name = decodeURIComponent(g[1]);
    } catch { /* bad escape */ }
    const ext = name.slice(name.lastIndexOf(".")).toLowerCase();
    if (SAFE_NAME.test(name) && IMAGE_TYPES[ext] && !name.startsWith(".")) {
      try {
        const file = `${GALLERY}/${name}`;
        await stat(file);
        return new Response(Bun.file(file), {
          headers: { "Content-Type": IMAGE_TYPES[ext], "Cache-Control": "public, max-age=3600", ...SECURITY_HEADERS },
        });
      } catch { /* missing */ }
    }
    return new Response("not found", { status: 404 });
  }
  if (path === "/api/mods") {
    return json(Object.fromEntries(cfg.servers.map((s) => [s.key, imports.server(s.key).mods])), 300);
  }
  m = /^\/api\/skin\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.png$/.exec(path);
  if (m) {
    const known = analytics.players(onlineMap()).some((p) => p.uuid === m![1]) ||
      [...live.values()].some((l) => l.players.some((p) => p.uuid === m![1]));
    const bytes = known ? await skin(m[1]) : null;
    if (!bytes) return new Response("no skin", { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
    return new Response(bytes, {
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400", ...SECURITY_HEADERS },
    });
  }
  m = /^\/api\/icon\/([a-z0-9-]+)\.png$/.exec(path);
  if (m) {
    const f = favicons.get(m[1]);
    if (!f) return new Response("no icon", { status: 404 });
    return new Response(Uint8Array.from(atob(f.slice(22)), (c) => c.charCodeAt(0)), {
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600", ...SECURITY_HEADERS },
    });
  }
  if (path.startsWith("/api/")) return json({ error: "not found" }, 0, 404);

  const file = await staticFile(path);
  if (file) return file;
  if (PAGES.test(path)) return page();
  return page(404);
}

// --- start --------------------------------------------------------------------------

await refreshDiscord();
await pollAll();
setInterval(pollAll, POLL_MS);
setInterval(refreshDiscord, 600_000);

Bun.serve({
  port: PORT,
  hostname: "0.0.0.0",
  idleTimeout: 0, // Bun's default of 10 s would cut off /api/live between keepalives
  async fetch(req) {
    try {
      return await handle(req);
    } catch (e) {
      log("error:", e);
      return json({ error: "server error" }, 0, 500);
    }
  },
});
log(`listening on :${PORT}`);
