<script>
  import { getJson, tz, site, live } from "../lib/state.svelte.js";
  import { num, date, dateTime } from "../lib/format.js";
  import LineChart from "../components/LineChart.svelte";
  import Columns from "../components/Columns.svelte";
  import Heatmap from "../components/Heatmap.svelte";

  const RANGES = [
    ["24h", "24h"],
    ["7d", "7 days"],
    ["30d", "30 days"],
    ["90d", "90 days"],
    ["all", "All"],
  ];
  let range = $state(new URLSearchParams(location.search).get("range") ?? "7d");
  if (!RANGES.some((r) => r[0] === range)) range = "7d";
  let data = $state(null);
  let loading = $state(false);
  let error = $state("");
  let tables = $state({ line: false, cols: false, heat: false });

  $effect(() => {
    const r = range;
    loading = true;
    error = "";
    history.replaceState({}, "", r === "7d" ? "/stats" : `/stats?range=${r}`);
    getJson(`/api/history?range=${r}&tz=${encodeURIComponent(tz)}`)
      .then((d) => r === range && (data = d))
      .catch(() => (error = "Couldn't load the numbers. Try again in a minute."))
      .finally(() => (loading = false));
  });

  const servers = $derived(site.config?.servers ?? []);
  const nameOf = (k) => servers.find((s) => s.key === k)?.name ?? k;
  const peak = $derived(data?.summary.peak);
</script>

<div class="wrap">
  <div class="title">
    <h1>Stats</h1>
    <p class="muted">How many people play, and when. Updated every 30 seconds.</p>
  </div>

  <div class="filters">
    <div class="seg" role="group" aria-label="Time range">
      {#each RANGES as [k, label]}
        <button aria-pressed={range === k} onclick={() => (range = k)}>{label}</button>
      {/each}
    </div>
    {#if data?.estimated && data.measuredFrom}
      <span class="small faint">Before {date(data.measuredFrom)}, counts are estimated from block activity.</span>
    {/if}
  </div>

  {#if error}<div class="card empty">{error}</div>{/if}

  {#if data}
    <div class="body" class:loading>
      <div class="grid cols-4">
        <div class="card tile">
          <div class="label">Most online at once</div>
          <div class="value">{peak ? peak.value : 0}</div>
          <div class="note">{peak && peak.value ? `${nameOf(peak.server)}, ${dateTime(peak.t)}` : "Nobody on in this range"}</div>
        </div>
        <div class="card tile">
          <div class="label">Different players</div>
          <div class="value">{num(data.summary.players)}</div>
          <div class="note">played in this range</div>
        </div>
        <div class="card tile">
          <div class="label">Hours played</div>
          <div class="value">{data.summary.hours < 10 ? data.summary.hours.toFixed(1) : num(data.summary.hours)}</div>
          <div class="note">all players together{data.estimated ? " (partly estimated)" : ""}</div>
        </div>
        <div class="card tile">
          <div class="label">Uptime</div>
          <div class="ups">
            {#each servers as s}
              <div><span class="value">{data.summary.uptime[s.key] === null ? "–" : `${data.summary.uptime[s.key]}%`}</span><span class="note">{s.name}</span></div>
            {/each}
          </div>
        </div>
      </div>

      <section class="card section">
        <div class="card-head">
          <h2>Players online</h2>
          <button class="btn small" onclick={() => (tables.line = !tables.line)}>{tables.line ? "Chart" : "Table"}</button>
        </div>
        <div class="card-body">
          <p class="small muted sub">Most players on at once in each {data.step >= 86400 ? "day" : data.step >= 3600 ? `${data.step / 3600} hours` : `${data.step / 60} minutes`}. Gaps are times the server was off.</p>
          <LineChart {data} {servers} table={tables.line} />
        </div>
      </section>

      <div class="grid cols-2 section">
        <section class="card">
          <div class="card-head">
            <h2>Players per {data.units.kind}</h2>
            <button class="btn small" onclick={() => (tables.cols = !tables.cols)}>{tables.cols ? "Chart" : "Table"}</button>
          </div>
          <div class="card-body">
            <p class="small muted sub">Different people who played, both servers together.</p>
            <Columns units={data.units} {servers} table={tables.cols} />
          </div>
        </section>
        <section class="card">
          <div class="card-head">
            <h2>Busiest times</h2>
            <button class="btn small" onclick={() => (tables.heat = !tables.heat)}>{tables.heat ? "Chart" : "Table"}</button>
          </div>
          <div class="card-body">
            <p class="small muted sub">Average players online by day and hour.</p>
            <Heatmap heat={data.heat} table={tables.heat} />
          </div>
        </section>
      </div>
    </div>
  {:else if !error}
    <div class="card empty">Loading…</div>
  {/if}
</div>

<style>
  .title { padding-top: 40px; display: grid; gap: 6px; }
  .filters { display: flex; align-items: center; gap: 12px 20px; flex-wrap: wrap; margin: 24px 0 20px; }
  .body { transition: opacity 0.15s; }
  .body.loading { opacity: 0.55; }
  .section { margin-top: 16px; }
  .sub { margin-bottom: 12px; }
  .tile .value { white-space: nowrap; }
  .ups { display: flex; gap: 20px; flex-wrap: wrap; }
  .ups > div { display: grid; }
</style>
