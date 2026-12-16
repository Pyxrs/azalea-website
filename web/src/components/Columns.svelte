<script>
  // Different players per day (or week): one column per day, both servers together.
  // Hover a column for the per-server split.
  let { units, servers, height = 200, table = false } = $props();

  let w = $state(0);
  let hover = $state(null);
  const m = { l: 30, r: 8, t: 10, b: 26 };
  const rows = $derived(units?.rows ?? []);
  const pw = $derived(Math.max(10, w - m.l - m.r));
  const ph = $derived(height - m.t - m.b);
  const maxV = $derived(Math.max(0, ...rows.map((r) => r.total)));
  const yStep = $derived(maxV <= 5 ? 1 : maxV <= 10 ? 2 : maxV <= 25 ? 5 : 10);
  const yMax = $derived(Math.max(4, Math.ceil(maxV / yStep) * yStep));
  const band = $derived(rows.length ? pw / rows.length : 0);
  const bw = $derived(Math.max(1, Math.min(24, band - 2)));
  const y = (v) => m.t + ph - (v / yMax) * ph;

  const label = (k, long = false) => {
    const d = new Date(k + "T12:00:00");
    if (units.kind === "week") return (long ? "Week of " : "") + d.toLocaleDateString("en", { month: "short", day: "numeric", ...(long ? { year: "numeric" } : {}) });
    return d.toLocaleDateString("en", long ? { weekday: "short", month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
  };
  const every = $derived(Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor(pw / 64)))));

  // Rounded top (4px), square at the baseline.
  function col(x, top, base, width) {
    const h = base - top;
    if (h <= 0) return "";
    const r = Math.min(4, width / 2, h);
    return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${base}Z`;
  }
</script>

{#if table}
  <div class="table-scroll">
    <table>
      <thead><tr><th>{units.kind === "week" ? "Week" : "Day"}</th><th class="r">Players</th>{#each servers as s}<th class="r">{s.name}</th>{/each}</tr></thead>
      <tbody>
        {#each [...rows].reverse() as r}
          <tr><td>{label(r.key, true)}</td><td class="r">{r.total}</td>{#each servers as s}<td class="r">{r[s.key] ?? 0}</td>{/each}</tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="chart" bind:clientWidth={w} style="height:{height}px">
    {#if w && rows.length}
      <svg width={w} {height} role="img" aria-label="Different players per {units.kind}; most in one {units.kind}: {maxV}">
        {#each Array.from({ length: yMax / yStep + 1 }, (_, i) => i * yStep) as t}
          <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} class="grid" />
          <text x={m.l - 8} y={y(t)} dy="0.32em" class="ytick">{t}</text>
        {/each}
        {#each rows as r, i}
          {@const x = m.l + i * band + (band - bw) / 2}
          <path d={col(x, y(r.total), y(0), bw)} class="bar" class:on={hover === i} />
          {#if i % every === 0}
            <text x={x + bw / 2} y={height - 6} class="xtick">{label(r.key)}</text>
          {/if}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (focus shows the tooltip) -->
          <rect
            x={m.l + i * band}
            y={m.t}
            width={band}
            height={ph}
            fill="transparent"
            role="img"
            aria-label="{label(r.key, true)}: {r.total} players"
            tabindex={r.total ? 0 : -1}
            onpointerenter={() => (hover = i)}
            onpointerleave={() => (hover = null)}
            onfocus={() => (hover = i)}
            onblur={() => (hover = null)}
          />
        {/each}
      </svg>
      {#if hover !== null}
        {@const r = rows[hover]}
        {@const hx = m.l + (hover + 0.5) * band}
        <div class="tooltip" style="left:{Math.min(Math.max(hx + 10, 0), w - 180)}px; top:0">
          <div class="t-head">{label(r.key, true)}</div>
          <div class="t-row"><b>{r.total}</b><span class="muted">different players</span></div>
          {#each servers as s}
            <div class="t-row"><span class="key-line" style="background:var(--{s.key === 'creative' ? 'creative' : 'survival'})"></span><b>{r[s.key] ?? 0}</b><span class="muted">{s.name}</span></div>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .chart { position: relative; width: 100%; }
  svg { display: block; overflow: visible; }
  .grid { stroke: var(--line); stroke-width: 1; }
  .ytick { fill: var(--text-3); font-size: 11px; text-anchor: end; font-variant-numeric: tabular-nums; }
  .xtick { fill: var(--text-3); font-size: 11px; text-anchor: middle; }
  .bar { fill: #b9c4b3; }
  .bar.on { fill: var(--text); }
  rect:focus { outline: none; }
</style>
