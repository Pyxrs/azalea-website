// What the website records itself: player counts every 5 minutes and play sessions.
// SQLite (node:sqlite, built into Deno) at /data/azalea.db.
import { DatabaseSync } from "node:sqlite";

export const STEP = 300; // seconds per recorded bucket

export interface Bucket {
  server: string;
  t: number; // bucket start, unix seconds
  polls: number;
  up: number; // polls that reached the server (awake or asleep)
  sum: number; // players summed over polls
  peak: number;
}

export interface Session {
  server: string;
  uuid: string;
  name: string;
  start: number;
  last: number;
}

export class Store {
  db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS buckets (
        server TEXT NOT NULL, t INTEGER NOT NULL, polls INTEGER NOT NULL, up INTEGER NOT NULL,
        sum INTEGER NOT NULL, peak INTEGER NOT NULL, PRIMARY KEY (server, t)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY, server TEXT NOT NULL, uuid TEXT NOT NULL, name TEXT NOT NULL,
        start INTEGER NOT NULL, last INTEGER NOT NULL, open INTEGER NOT NULL DEFAULT 1);
      CREATE INDEX IF NOT EXISTS sessions_uuid ON sessions (uuid, start);
      CREATE INDEX IF NOT EXISTS sessions_time ON sessions (last);
    `);
    // A restart ends whatever was open at the last time we saw those players.
    this.db.exec("UPDATE sessions SET open = 0 WHERE open = 1");
  }

  saveBucket(b: Bucket) {
    this.db.prepare(
      `INSERT INTO buckets (server, t, polls, up, sum, peak) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (server, t) DO UPDATE SET polls = excluded.polls, up = excluded.up,
         sum = excluded.sum, peak = excluded.peak`,
    ).run(b.server, b.t, b.polls, b.up, b.sum, b.peak);
  }

  loadBucket(server: string, t: number): Bucket | undefined {
    return this.db.prepare("SELECT server, t, polls, up, sum, peak FROM buckets WHERE server = ? AND t = ?")
      .get(server, t) as Bucket | undefined;
  }

  buckets(from: number, to: number): Bucket[] {
    return this.db.prepare(
      "SELECT server, t, polls, up, sum, peak FROM buckets WHERE t >= ? AND t < ? ORDER BY t",
    ).all(from, to) as unknown as Bucket[];
  }

  firstBucket(server: string): number | null {
    const r = this.db.prepare("SELECT min(t) AS t FROM buckets WHERE server = ?").get(server) as
      | { t: number | null }
      | undefined;
    return r?.t ?? null;
  }

  /** Mark these players as on `server` at time `now`: extend open sessions or open new ones. */
  seen(server: string, players: { id: string; name: string }[], now: number, complete: boolean) {
    const open = this.db.prepare("SELECT id, uuid FROM sessions WHERE server = ? AND open = 1").all(server) as {
      id: number;
      uuid: string;
    }[];
    const byUuid = new Map(open.map((o) => [o.uuid, o.id]));
    const ext = this.db.prepare("UPDATE sessions SET last = ?, name = ? WHERE id = ?");
    const ins = this.db.prepare("INSERT INTO sessions (server, uuid, name, start, last) VALUES (?, ?, ?, ?, ?)");
    const here = new Set<string>();
    for (const p of players) {
      here.add(p.id);
      const id = byUuid.get(p.id);
      if (id !== undefined) ext.run(now, p.name, id);
      else ins.run(server, p.id, p.name, now, now);
    }
    if (complete) {
      const close = this.db.prepare("UPDATE sessions SET open = 0 WHERE id = ?");
      for (const [uuid, id] of byUuid) if (!here.has(uuid)) close.run(id);
    }
  }

  closeAll(server: string) {
    this.db.prepare("UPDATE sessions SET open = 0 WHERE server = ? AND open = 1").run(server);
  }

  sessions(from: number, to: number): Session[] {
    return this.db.prepare(
      "SELECT server, uuid, name, start, last FROM sessions WHERE last >= ? AND start < ? ORDER BY start",
    ).all(from, to) as unknown as Session[];
  }

  playerSessions(uuid: string, limit: number): Session[] {
    return this.db.prepare(
      "SELECT server, uuid, name, start, last FROM sessions WHERE uuid = ? ORDER BY start DESC LIMIT ?",
    ).all(uuid, limit) as unknown as Session[];
  }

  allSessionsOf(uuid: string): Session[] {
    return this.db.prepare("SELECT server, uuid, name, start, last FROM sessions WHERE uuid = ?")
      .all(uuid) as unknown as Session[];
  }

  playerSpans(): { uuid: string; first: number; last: number }[] {
    return this.db.prepare("SELECT uuid, min(start) AS first, max(last) AS last FROM sessions GROUP BY uuid")
      .all() as unknown as { uuid: string; first: number; last: number }[];
  }
}
