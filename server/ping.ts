// Minecraft Java "server list ping" (the request the multiplayer screen sends):
// handshake with next state 1, then a status request; the reply is one JSON document.
// https://minecraft.wiki/w/Java_Edition_protocol/Server_List_Ping

export interface PingResult {
  online: number;
  max: number;
  sample: { id: string; name: string }[];
  version: string;
  motd: string;
  favicon: string | null;
  /** Real Fabric/vanilla servers send this; AMP's sleep listener doesn't. */
  secureChatField: boolean;
  latencyMs: number;
}

function varint(n: number): number[] {
  const out: number[] = [];
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n) b |= 0x80;
    out.push(b);
  } while (n);
  return out;
}

function packet(id: number, body: number[]): Uint8Array {
  const inner = [...varint(id), ...body];
  return new Uint8Array([...varint(inner.length), ...inner]);
}

function str(s: string): number[] {
  const b = new TextEncoder().encode(s);
  return [...varint(b.length), ...b];
}

/** Flatten a chat component (string or {text, extra}) to plain text without § codes. */
export function chatText(c: unknown): string {
  if (typeof c === "string") return c.replace(/§./g, "");
  if (Array.isArray(c)) return c.map(chatText).join("");
  if (c && typeof c === "object") {
    const o = c as { text?: unknown; extra?: unknown[]; translate?: unknown };
    return chatText(o.text ?? "") + (o.extra ? o.extra.map(chatText).join("") : "");
  }
  return "";
}

export async function ping(host: string, port: number, vhost: string, timeoutMs = 5000): Promise<PingResult> {
  const started = performance.now();
  const conn = await Promise.race([
    Deno.connect({ hostname: host, port }),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error("connect timeout")), timeoutMs)),
  ]);
  const timer = setTimeout(() => {
    try {
      conn.close();
    } catch { /* closed */ }
  }, timeoutMs);
  try {
    const hs = [...varint(774), ...str(vhost), (port >> 8) & 0xff, port & 0xff, ...varint(1)];
    await conn.write(packet(0, hs));
    await conn.write(packet(0, []));

    let buf = new Uint8Array(0);
    const chunk = new Uint8Array(16384);
    const need = async (n: number) => {
      while (buf.length < n) {
        const r = await conn.read(chunk);
        if (r === null) throw new Error("connection closed");
        const next = new Uint8Array(buf.length + r);
        next.set(buf);
        next.set(chunk.subarray(0, r), buf.length);
        buf = next;
        if (buf.length > 1 << 21) throw new Error("reply too large");
      }
    };
    const readVar = async (pos: number): Promise<[number, number]> => {
      let n = 0;
      for (let i = 0; i < 5; i++) {
        await need(pos + i + 1);
        const b = buf[pos + i];
        n |= (b & 0x7f) << (7 * i);
        if (!(b & 0x80)) return [n, pos + i + 1];
      }
      throw new Error("bad varint");
    };
    const [len, p1] = await readVar(0);
    await need(p1 + len);
    const [, p2] = await readVar(p1); // packet id
    const [slen, p3] = await readVar(p2);
    const json = JSON.parse(new TextDecoder().decode(buf.subarray(p3, p3 + slen)));
    const players = json.players ?? {};
    return {
      online: Number(players.online) || 0,
      max: Number(players.max) || 0,
      sample: Array.isArray(players.sample)
        ? players.sample.filter((p: { id?: string; name?: string }) =>
          typeof p?.id === "string" && typeof p?.name === "string" && /^[0-9a-f-]{36}$/i.test(p.id) &&
          p.id !== "00000000-0000-0000-0000-000000000000"
        ).map((p: { id: string; name: string }) => ({ id: p.id.toLowerCase(), name: p.name }))
        : [],
      version: String(json.version?.name ?? ""),
      motd: chatText(json.description).trim(),
      favicon: typeof json.favicon === "string" && json.favicon.startsWith("data:image/png;base64,")
        ? json.favicon
        : null,
      secureChatField: "enforcesSecureChat" in json,
      latencyMs: Math.round(performance.now() - started),
    };
  } finally {
    clearTimeout(timer);
    try {
      conn.close();
    } catch { /* closed */ }
  }
}
