const nf = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export const num = (n) => (n == null ? "–" : n >= 100_000 ? compact.format(n) : nf.format(Math.round(n)));

export function hours(seconds) {
  if (seconds == null) return "–";
  const h = seconds / 3600;
  if (h >= 10) return `${nf.format(Math.round(h))} h`;
  if (h >= 1) return `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min`;
  return `${Math.round(seconds / 60)} min`;
}

export function distance(m) {
  if (m == null) return "–";
  return m >= 1000 ? `${(m / 1000).toFixed(m >= 100_000 ? 0 : 1)} km` : `${nf.format(m)} m`;
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
export function ago(t) {
  if (!t) return "never";
  const s = Date.now() / 1000 - t;
  if (s < 90) return "just now";
  const units = [["minute", 60], ["hour", 3600], ["day", 86400], ["week", 604800], ["month", 2629800], ["year", 31557600]];
  let u = units[0];
  for (const x of units) if (s >= x[1]) u = x;
  return rtf.format(-Math.round(s / u[1]), u[0]);
}

export const date = (t, opts = { month: "short", day: "numeric", year: "numeric" }) =>
  t ? new Date(t * 1000).toLocaleDateString("en", opts) : "–";

export const dateTime = (t) =>
  new Date(t * 1000).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export const time = (t) => new Date(t * 1000).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });

/** "oak_log" -> "Oak log" */
export const thing = (id) => {
  const s = String(id).replace(/^minecraft:/, "").replaceAll("_", " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function duration(seconds) {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
