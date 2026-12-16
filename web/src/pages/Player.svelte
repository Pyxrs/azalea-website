<script>
  import { getJson, tz, site, serverColor } from "../lib/state.svelte.js";
  import { hours, num, distance, ago, date, dateTime, thing, duration } from "../lib/format.js";
  import Face from "../components/Face.svelte";
  import Calendar from "../components/Calendar.svelte";

  let { name } = $props();
  let p = $state(null);
  let missing = $state(false);
  let server = $state(null);

  $effect(() => {
    const n = name;
    p = null;
    missing = false;
    getJson(`/api/players/${encodeURIComponent(n)}?tz=${encodeURIComponent(tz)}`)
      .then((d) => {
        p = d;
        server = Object.keys(d.servers).includes("survival") ? "survival" : Object.keys(d.servers)[0] ?? null;
      })
      .catch(() => (missing = true));
  });

  const servers = $derived((site.config?.servers ?? []).filter((s) => p?.servers[s.key]));
  const nameOf = (k) => site.config?.servers.find((s) => s.key === k)?.name ?? k;
  const s = $derived(p && server ? p.servers[server] : null);
  const d = $derived(p && server ? p.details[server] : null);
  const tiles = $derived(s ? [
    ["Time played", hours(s.playtime)],
    ["Blocks mined", num(s.mined)],
    ["Blocks placed", num(s.placed)],
    ["Mobs killed", num(s.mobKills)],
    ["Deaths", num(s.deaths)],
    ["Distance travelled", distance(s.distance)],
    ["Villager trades", num(s.trades)],
    ["Items crafted", num(s.crafted)],
  ] : []);
  const lists = $derived(d ? [
    ["Most mined", d.mined],
    ["Most killed", d.killed],
    ["Killed by", d.killedBy],
    ["Most crafted", d.crafted],
  ].filter((l) => l[1].length) : []);
</script>

<div class="wrap">
  {#if missing}
    <div class="title">
      <h1>No player called {name}</h1>
      <p class="muted">They haven't played here, or the name is different. <a href="/players">See all players</a>.</p>
    </div>
  {:else if !p}
    <div class="title"><h1>{name}</h1><p class="muted">Loading…</p></div>
  {:else}
    <div class="head">
      <Face uuid={p.uuid} name={p.name} size={72} title={false} />
      <div class="id">
        <h1>{p.name}</h1>
        <p class="muted">
          {#if p.online}
            <span class="pill"><span class="dot" style="background:var(--good)"></span>Online now on {nameOf(p.online)}</span>
          {:else}
            Last on {ago(p.lastSeen)}
          {/if}
          {#if p.firstSeen}<span class="faint"> · First joined {date(p.firstSeen)}</span>{/if}
        </p>
      </div>
    </div>

    {#if servers.length > 1}
      <div class="seg tabs" role="group" aria-label="Server">
        {#each servers as sv (sv.key)}
          <button aria-pressed={server === sv.key} onclick={() => (server = sv.key)}>
            <span class="sw" style="background:{serverColor(sv.key)}"></span>{sv.name}
          </button>
        {/each}
      </div>
    {/if}

    {#if s}
      <div class="grid cols-4 tiles">
        {#each tiles as [label, value]}
          <div class="card tile"><div class="label">{label}</div><div class="value">{value}</div></div>
        {/each}
      </div>
    {/if}

    {#if p.days.length}
      <section class="card section">
        <div class="card-head"><h2>When they played</h2></div>
        <div class="card-body"><Calendar days={p.days} /></div>
      </section>
    {/if}

    {#if lists.length}
      <div class="grid cols-4 section lists">
        {#each lists as [title, items]}
          <section class="card">
            <div class="card-head"><h3>{title}</h3></div>
            <ol class="card-body">
              {#each items as [id, n]}
                <li><span>{thing(id)}</span><span class="num muted">{num(n)}</span></li>
              {/each}
            </ol>
          </section>
        {/each}
      </div>
    {/if}

    {#if p.sessions.length}
      <section class="card section">
        <div class="card-head"><h2>Recent sessions</h2></div>
        <div class="card-body">
          <table>
            <thead><tr><th>Server</th><th>Started</th><th class="r">Length</th></tr></thead>
            <tbody>
              {#each p.sessions as x}
                <tr>
                  <td><span class="pill"><span class="sw" style="background:{serverColor(x.server)}"></span>{nameOf(x.server)}</span></td>
                  <td>{dateTime(x.start)}</td>
                  <td class="r">{duration(x.end - x.start)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {/if}
  {/if}
</div>

<style>
  .title { padding-top: 40px; display: grid; gap: 8px; }
  .head { display: flex; align-items: center; gap: 20px; padding-top: 40px; }
  .id { display: grid; gap: 6px; }
  .tabs { margin-top: 24px; }
  .tabs button { display: inline-flex; align-items: center; gap: 8px; }
  .sw { width: 8px; height: 8px; border-radius: 1px; display: inline-block; }
  .tiles { margin-top: 20px; }
  .section { margin-top: 16px; }
  .lists ol { list-style: none; margin: 0; display: grid; gap: 6px; font-size: 0.9rem; }
  .lists li { display: flex; justify-content: space-between; gap: 10px; }
  .lists li span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media (max-width: 860px) { .lists { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 520px) { .lists { grid-template-columns: 1fr; } }
</style>
