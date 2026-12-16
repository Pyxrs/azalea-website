// Shared state: the current route, the live server status (pushed over /api/live)
// and the site settings from /api/config.

export const route = $state({ path: location.pathname });

export function go(href) {
  if (href === location.pathname) return;
  history.pushState({}, "", href);
  route.path = location.pathname;
  window.scrollTo(0, 0);
}

addEventListener("popstate", () => (route.path = location.pathname));

export const live = $state({ data: null, connected: false });

let es;
function connect() {
  es = new EventSource("/api/live");
  es.onopen = () => (live.connected = true);
  es.onmessage = (e) => {
    try {
      live.data = JSON.parse(e.data);
    } catch { /* ignore */ }
  };
  es.onerror = () => (live.connected = false); // EventSource reconnects by itself
}
connect();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && es.readyState === EventSource.CLOSED) connect();
});

export const site = $state({ config: null });
fetch("/api/config").then((r) => r.json()).then((c) => (site.config = c)).catch(() => {});

export const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}

/** Server colour by key: color follows the server everywhere on the site. */
export const serverColor = (key) => (key === "creative" ? "var(--creative)" : "var(--survival)");

export const STATES = {
  online: { label: "Online", color: "var(--good)" },
  sleeping: { label: "Asleep", color: "var(--warn)" },
  starting: { label: "Starting", color: "var(--warn)" },
  offline: { label: "Offline", color: "var(--bad)" },
};
