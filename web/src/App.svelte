<script>
  import { route, go, live, site } from "./lib/state.svelte.js";
  import Home from "./pages/Home.svelte";
  import MapPage from "./pages/Map.svelte";
  import Stats from "./pages/Stats.svelte";
  import Players from "./pages/Players.svelte";
  import Player from "./pages/Player.svelte";
  import Join from "./pages/Join.svelte";
  import Gallery from "./pages/Gallery.svelte";
  import NotFound from "./pages/NotFound.svelte";
  import discord from "./lib/discord.svg";

  // Gallery shows up once its folder has pictures.
  const NAV = $derived([
    ["/", "Home"],
    ["/map", "Map"],
    ["/stats", "Stats"],
    ["/players", "Players"],
    ...(site.config?.gallery ? [["/gallery", "Gallery"]] : []),
    ["/join", "Join"],
  ]);

  const page = $derived.by(() => {
    const p = route.path.replace(/\/+$/, "") || "/";
    if (p === "/") return { c: Home, title: "" };
    let m = /^\/map(?:\/([a-z0-9-]+))?$/.exec(p);
    if (m) return { c: MapPage, props: { server: m[1] }, title: "Map" };
    if (p === "/stats") return { c: Stats, title: "Stats" };
    if (p === "/players") return { c: Players, title: "Players" };
    m = /^\/players\/([A-Za-z0-9_-]{1,36})$/.exec(p);
    if (m) return { c: Player, props: { name: m[1] }, title: m[1] };
    if (p === "/join") return { c: Join, title: "How to join" };
    if (p === "/gallery") return { c: Gallery, title: "Gallery" };
    return { c: NotFound, title: "Not found" };
  });

  const name = $derived(site.config?.name ?? "Azalea SMP");
  $effect(() => {
    document.title = page.title ? `${page.title} · ${name}` : name;
  });

  const active = (href) => (href === "/" ? route.path === "/" : route.path.startsWith(href));
  const onlineTotal = $derived(live.data?.servers?.reduce((a, s) => a + (s.online || 0), 0) ?? null);

  // Same-site links change the page without reloading.
  function clicks(e) {
    const a = e.target.closest?.("a");
    if (!a || a.target || a.hasAttribute("download") || e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
    e.preventDefault();
    go(url.pathname);
  }
  const fullBleed = $derived(page.c === MapPage);
</script>

<svelte:document onclick={clicks} />

<header>
  <div class="wrap bar">
    <a class="brand" href="/">
      <img src="/azalea.png" alt="" width="28" height="28" />
      <span>{name}</span>
    </a>
    <nav aria-label="Main">
      {#each NAV as [href, label]}
        <a {href} class:active={active(href)} aria-current={active(href) ? "page" : undefined}>{label}</a>
      {/each}
    </nav>
    <div class="right">
      {#if onlineTotal !== null}
        <a class="online small" href="/" title="Players online now">
          <span class="dot" style="background:{onlineTotal ? 'var(--good)' : 'var(--text-3)'}"></span>
          <span class="num">{onlineTotal}</span> online
        </a>
      {/if}
      {#if live.data?.discord}
        <a class="btn small" href={live.data.discord.invite} target="_blank" rel="noopener">
          <img src={discord} alt="" /> Discord
        </a>
      {/if}
    </div>
  </div>
</header>

<main class:full={fullBleed}>
  <page.c {...page.props ?? {}} />
</main>

{#if !fullBleed}
  <footer class="wrap">
    <span>{name}</span>
    <span class="faint">Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</span>
  </footer>
{/if}

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 20;
    background: rgba(12, 15, 12, 0.92);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--line);
  }
  .bar { display: flex; align-items: center; gap: 28px; height: 60px; }
  .brand { display: flex; align-items: center; gap: 10px; text-decoration: none; font-weight: 720; letter-spacing: -0.01em; white-space: nowrap; }
  .brand img { image-rendering: pixelated; }
  nav { display: flex; gap: 4px; }
  nav a {
    text-decoration: none;
    color: var(--text-2);
    font-weight: 550;
    font-size: 0.95rem;
    padding: 6px 10px;
    border-radius: var(--radius);
  }
  nav a:hover { color: var(--text); }
  nav a.active { color: var(--text); box-shadow: inset 0 -2px 0 var(--text); border-radius: 0; }
  .right { margin-left: auto; display: flex; align-items: center; gap: 14px; }
  .online { display: inline-flex; align-items: center; gap: 7px; color: var(--text-2); text-decoration: none; white-space: nowrap; }
  main { min-height: calc(100vh - 60px - 90px); padding-bottom: 56px; }
  main.full { min-height: 0; padding-bottom: 0; }
  footer {
    display: flex;
    justify-content: space-between;
    gap: 8px 24px;
    flex-wrap: wrap;
    padding-top: 24px;
    padding-bottom: 32px;
    border-top: 1px solid var(--line);
    font-size: 0.85rem;
    color: var(--text-2);
  }
  @media (max-width: 760px) {
    .bar { flex-wrap: wrap; height: auto; padding-top: 10px; gap: 6px 16px; }
    nav { order: 3; width: 100%; overflow-x: auto; margin: 0 -10px; padding-bottom: 4px; }
    .right { gap: 10px; }
    .brand span { font-size: 0.95rem; }
  }
</style>
