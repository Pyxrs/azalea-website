// Site settings: /config/site.json (mounted read-only; edit it and restart the container).
// config/site.example.json in the repo documents every field.
import { readFileSync } from "node:fs";

export interface ServerConfig {
  key: string; // "survival" / "creative": also the folder name under /import
  name: string;
  address: string; // what players type into Minecraft
  pingHost: string; // where the website pings it from inside its container
  pingPort: number;
  map?: string; // BlueMap URL, shown in an iframe
  description?: string;
  /** AMP puts this server to sleep when it's empty; it wakes when someone joins. */
  sleeps?: boolean;
}

export interface SiteConfig {
  name: string;
  tagline: string;
  announcement?: string | null;
  discordInvite?: string;
  timezone: string;
  servers: ServerConfig[];
  recommendedMods: { name: string; url: string; why: string }[];
  rules: string[];
  hiddenPlayers: string[]; // names or uuids that never appear on the site
}

const DEFAULTS: SiteConfig = {
  name: "Azalea SMP",
  tagline: "",
  announcement: null,
  timezone: "America/Denver",
  servers: [],
  recommendedMods: [],
  rules: [],
  hiddenPlayers: [],
};

export function loadConfig(path: string): SiteConfig {
  const raw = JSON.parse(readFileSync(path, "utf8"));
  const cfg = { ...DEFAULTS, ...raw } as SiteConfig;
  for (const s of cfg.servers) {
    if (!/^[a-z0-9-]+$/.test(s.key)) throw new Error(`bad server key ${s.key}`);
  }
  cfg.hiddenPlayers = cfg.hiddenPlayers.map((h) => h.toLowerCase());
  return cfg;
}
