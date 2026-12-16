<script>
  import { getJson, site, live, serverColor } from "../lib/state.svelte.js";
  import { hours, num, distance, ago } from "../lib/format.js";
  import Face from "../components/Face.svelte";

  const BOARDS = [
    ["playtime", "Time played", hours],
    ["mined", "Blocks mined", num],
    ["placed", "Blocks placed", num],
    ["mobKills", "Mobs killed", num],
    ["deaths", "Deaths", num],
    ["distance", "Distance travelled", distance],
    ["flown", "Distance flown", distance],
    ["trades", "Villager trades", num],
    ["fish", "Fish caught", num],
    ["jumps", "Jumps", num],
  ];

  let players = $state(null);
  let error = $state(false);
  const load = () => getJson("/api/players").then((d) => (players = d)).catch(() => (error = true));
  load();
  // Refresh "online" marks when the live status changes.
  let lastOnline = "";
  $effect(() => {
    const now = JSON.stringify(live.data?.servers?.map((s) => s.players.map((p) => p.uuid)) ?? []);
    if (lastOnline && now !== lastOnline) load();
    lastOnline = now;
  });

  const params = new URLSearchParams(location.search);
  let server = $state(params.get("server") ?? "survival");
  let board = $state(params.get("by") ?? "playtime");
  let query = $state("");
  if (!BOARDS.some((b) => b[0] === board)) board = "playtime";

  $effect(() => {
    const q = new URLSearchParams();
    if (server !== "survival") q.set("server", server);
    if (board !== "playtime") q.set("by", board);
    const s = q.toString();
    history.replaceState({}, "", s ? `/players?${s}` : "/players");
  });

  const servers = $derived(site.config?.servers ?? []);
  const b = $derived(BOARDS.find((x) => x[0] === board));
  const rows = $derived.by(() => {
    if (!players) return [];
    const list = players
      .filter((p) => p.servers[server])
      .map((p) => ({ ...p, value: p.servers[server][board] ?? 0 }))
      .sort((a, z) => z.value - a.value || a.name.localeCompare(z.name));
    let rank = 0, prev = null;
    list.forEach((r, i) => {
      if (r.value !== prev) rank = i + 1;
      prev = r.value;
      r.rank = rank;
    });
    const q = query.trim().toLowerCase();
    return q ? list.filter((r) => r.name.toLowerCase().includes(q)) : list;
  });
  const max = $derived(Math.max(1, ...rows.map((r) => r.value)));
</script>

<div class="wrap">
  <div class="title">
    <h1>Players</h1>
    <p class="muted">Everyone who has played on Azalea, ranked. Click a name for their page.</p>
  </div>

  <div class="filters">
    <div class="seg" role="group" aria-label="Server">
      {#each servers as s (s.key)}
        <button aria-pressed={server === s.key} onclick={() => (server = s.key)}>{s.name}</button>
      {/each}
    </div>
    <label class="sel">
      <span class="sr-only">Rank by</span>
      <select bind:value={board}>
        {#each BOARDS as [k, label]}<option value={k}>{label}</option>{/each}
      </select>
    </label>
    <input type="search" placeholder="Find a player" bind:value={query} aria-label="Find a player" />
  </div>

  {#if error}
    <div class="card empty">Couldn't load players. Try again in a minute.</div>
  {:else if !players}
    <div class="card empty">Loading…</div>
  {:else if !rows.length}
    <div class="card empty">{query ? "No player by that name." : "Nobody has played here yet."}</div>
  {:else}
    <ol class="card board" aria-label="{b[1]} on {servers.find((s) => s.key === server)?.name}">
      {#each rows as r (r.uuid)}
        <li>
          <a href="/players/{r.name}">
            <span class="rank num">{r.rank}</span>
            <Face uuid={r.uuid} name={r.name} size={28} title={false} />
            <span class="who">
              <span class="name">{r.name}</span>
              <span class="tiny muted">
                {#if r.online}<span class="pill tiny"><span class="dot" style="background:var(--good)"></span>Online now</span>
                {:else}Last on {ago(r.lastSeen)}{/if}
              </span>
            </span>
            <span class="track" aria-hidden="true"><span class="fill" style="width:{(r.value / max) * 100}%; background:{serverColor(server)}"></span></span>
            <span class="val num">{b[2](r.value)}</span>
          </a>
        </li>
      {/each}
    </ol>
    <p class="tiny faint note">
      From the game's own statistics{board === "placed" ? " (blocks placed: from the block log, since Season 3)" : ""}. Statistics save every few minutes.
    </p>
  {/if}
</div>

<style>
  .title { padding-top: 40px; display: grid; gap: 6px; }
  .filters { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 24px 0 16px; }
  select, input {
    font: inherit;
    font-size: 0.9rem;
    color: var(--text);
    background: var(--surface-2);
    border: 1px solid var(--line-2);
    border-radius: var(--radius);
    height: 34px;
    padding: 0 10px;
  }
  input { margin-left: auto; width: 200px; }
  .board { list-style: none; margin: 0; padding: 0; }
  .board li + li { border-top: 1px solid var(--line); }
  .board a {
    display: grid;
    grid-template-columns: 32px 28px minmax(120px, 220px) 1fr auto;
    align-items: center;
    gap: 14px;
    padding: 10px 18px;
    text-decoration: none;
  }
  .board a:hover { background: var(--surface-2); }
  .rank { color: var(--text-3); text-align: right; font-weight: 600; }
  .who { display: flex; flex-direction: column; min-width: 0; }
  .name { font-weight: 650; overflow: hidden; text-overflow: ellipsis; }
  .track { height: 8px; background: var(--surface-2); border-radius: 2px; overflow: hidden; }
  .fill { display: block; height: 100%; border-radius: 0 2px 2px 0; }
  .val { font-weight: 650; width: 100px; text-align: right; white-space: nowrap; }
  .note { margin-top: 10px; }
  @media (max-width: 640px) {
    .board a { grid-template-columns: 24px 28px 1fr auto; gap: 10px; padding: 10px 12px; }
    .track { display: none; }
    input { margin-left: 0; width: 100%; }
  }
</style>
