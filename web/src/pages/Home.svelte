<script>
  import { live, site, getJson, tz, serverColor } from "../lib/state.svelte.js";
  import { hours, num, ago } from "../lib/format.js";
  import Status from "../components/Status.svelte";
  import Face from "../components/Face.svelte";
  import Address from "../components/Address.svelte";
  import LineChart from "../components/LineChart.svelte";

  let day = $state(null);
  let players = $state(null);
  getJson(`/api/history?range=24h&tz=${encodeURIComponent(tz)}`).then((d) => (day = d)).catch(() => {});
  getJson("/api/players").then((d) => (players = d)).catch(() => {});

  const servers = $derived(live.data?.servers ?? []);
  const cfg = $derived(site.config);
  const totalHours = $derived(
    players ? players.reduce((a, p) => a + Object.values(p.servers).reduce((b, s) => b + s.playtime, 0), 0) : null,
  );
  const recent = $derived(
    players ? [...players].filter((p) => p.lastSeen).sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || b.lastSeen - a.lastSeen).slice(0, 8) : [],
  );

  function since(s) {
    if (s.state === "sleeping") return "Wakes up when someone joins";
    if (s.state === "online") return `Up ${ago(s.since).replace(" ago", "")}`.replace("Up just now", "Just started");
    if (s.state === "starting") return "Starting up";
    return `Down since ${new Date(s.since * 1000).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
  }
</script>

<section class="hero wrap">
  <div class="text">
    <h1>{cfg?.name ?? "Azalea SMP"}</h1>
    {#if cfg?.tagline}<p class="tag muted">{cfg.tagline}</p>{/if}
    <div class="actions">
      <a class="btn primary" href="/join">How to join</a>
      <a class="btn" href="/map">Open the map</a>
    </div>
  </div>
  <img class="logo" src="/azalea.png" alt="" width="148" height="148" />
</section>

{#if cfg?.announcement}
  <div class="wrap"><div class="announce card">{cfg.announcement}</div></div>
{/if}

<section class="wrap">
  <div class="grid cols-2">
    {#each servers as s (s.key)}
      <article class="card server" style="--c:{serverColor(s.key)}">
        <div class="card-head">
          <h2><span class="swatch"></span>{s.name}</h2>
          <Status state={s.state} />
        </div>
        <div class="card-body">
          {#if s.description}<p class="muted small">{s.description}</p>{/if}
          <div class="count">
            <span class="big num">{s.online}</span>
            <span class="muted">/ {s.max} players online</span>
          </div>
          <div class="faces">
            {#each s.players as p (p.uuid)}
              <a href="/players/{p.name}" class="who"><Face uuid={p.uuid} name={p.name} size={24} /><span>{p.name}</span></a>
            {:else}
              <span class="faint small">{since(s)}</span>
            {/each}
          </div>
          {#if day && day.series[s.key]?.v.some((v) => v)}
            <div class="spark">
              <div class="tiny faint">Last 24 hours</div>
              <LineChart data={{ ...day, series: { [s.key]: day.series[s.key] } }} servers={[s]} height={44} compact />
            </div>
          {/if}
          <Address address={s.address} />
          <div class="meta small muted">
            <span>Java {s.version || "–"}</span>
            {#if s.map}<a href="/map/{s.key}">View map →</a>{/if}
          </div>
        </div>
      </article>
    {:else}
      <div class="card empty">Checking the servers…</div>
    {/each}
  </div>
</section>

<section class="wrap section">
  <div class="grid cols-3">
    <div class="card tile">
      <div class="label">Players</div>
      <div class="value">{players ? num(players.length) : "–"}</div>
      <div class="note">have played on Azalea</div>
    </div>
    <div class="card tile">
      <div class="label">Time played</div>
      <div class="value">{totalHours === null ? "–" : hours(totalHours)}</div>
      <div class="note">by everyone, all servers</div>
    </div>
    <div class="card tile">
      <div class="label">Discord</div>
      <div class="value">{live.data?.discord?.members ? num(live.data.discord.members) : "–"}</div>
      <div class="note">
        members{#if live.data?.discord?.online}, {num(live.data.discord.online)} online now{/if}
      </div>
    </div>
  </div>
</section>

{#if recent.length}
  <section class="wrap section">
    <div class="head-row">
      <h2>Recently on</h2>
      <a class="small muted" href="/players">All players →</a>
    </div>
    <div class="recent card">
      {#each recent as p (p.uuid)}
        <a href="/players/{p.name}" class="row">
          <Face uuid={p.uuid} name={p.name} size={28} title={false} />
          <span class="name">{p.name}</span>
          <span class="small muted when">
            {#if p.online}<span class="pill"><span class="dot" style="background:var(--good)"></span>On {servers.find((s) => s.key === p.online)?.name ?? p.online}</span>
            {:else}{ago(p.lastSeen)}{/if}
          </span>
        </a>
      {/each}
    </div>
  </section>
{/if}

<style>
  .hero { display: flex; align-items: center; justify-content: space-between; gap: 32px; padding-top: 56px; padding-bottom: 40px; }
  .tag { font-size: 1.15rem; margin-top: 10px; max-width: 34em; }
  .actions { display: flex; gap: 10px; margin-top: 24px; flex-wrap: wrap; }
  .logo { image-rendering: pixelated; flex: none; }
  .announce { padding: 14px 18px; margin-bottom: 20px; border-left: 3px solid var(--creative); font-weight: 550; }
  .server { border-top: 3px solid var(--c); }
  .server h2 { display: flex; align-items: center; gap: 10px; }
  .swatch { width: 10px; height: 10px; background: var(--c); border-radius: 1px; }
  .server .card-body { display: flex; flex-direction: column; gap: 14px; }
  .count { display: flex; align-items: baseline; gap: 8px; }
  .big { font-size: 2.5rem; font-weight: 720; letter-spacing: -0.03em; line-height: 1; }
  .faces { display: flex; flex-wrap: wrap; gap: 8px 14px; min-height: 26px; align-items: center; }
  .who { display: inline-flex; align-items: center; gap: 7px; text-decoration: none; font-weight: 550; font-size: 0.92rem; }
  .who:hover span { text-decoration: underline; }
  .spark { display: flex; flex-direction: column; gap: 4px; }
  .meta { display: flex; gap: 6px 16px; flex-wrap: wrap; }
  .meta a { margin-left: auto; color: var(--text); text-decoration: none; font-weight: 600; }
  .meta a:hover { text-decoration: underline; }
  .head-row { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 14px; }
  .head-row a { text-decoration: none; }
  .recent { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .row { display: flex; align-items: center; gap: 12px; padding: 10px 16px; text-decoration: none; border-bottom: 1px solid var(--line); }
  .row:hover { background: var(--surface-2); }
  .row .name { font-weight: 600; }
  .row .when { margin-left: auto; }
  @media (max-width: 700px) {
    .hero { padding-top: 32px; }
    .logo { width: 88px; height: 88px; }
    .recent { grid-template-columns: 1fr; }
  }
</style>
