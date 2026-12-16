<script>
  // Players online over time: one step line per server (peak players in each window).
  // Windows from before the site recorded anything come from block activity and are
  // drawn dashed. Hover or arrow keys show every server's value at that time.
  import { serverColor } from "../lib/state.svelte.js";

  let { data, servers, height = 260, compact = false, table = false, label = "Players online" } = $props();

  let w = $state(0);
  let hover = $state(null); // window index
  const m = $derived(compact ? { l: 0, r: 0, t: 4, b: 4 } : { l: 30, r: 14, t: 10, b: 26 });
  const pw = $derived(Math.max(10, w - m.l - m.r));
  const ph = $derived(height - m.t - m.b);
  const n = $derived(data ? Object.values(data.series)[0]?.v.length ?? 0 : 0);
  const keys = $derived(servers.map((s) => s.key).filter((k) => data?.series[k]));

  const maxV = $derived(Math.max(0, ...keys.flatMap((k) => data.series[k].v.filter((v) => v !== null))));
  const yStep = $derived(maxV <= 5 ? 1 : maxV <= 10 ? 2 : maxV <= 25 ? 5 : 10);
  const yMax = $derived(Math.max(compact ? 2 : 4, Math.ceil(maxV / yStep) * yStep));
  const yTicks = $derived(Array.from({ length: Math.floor(yMax / yStep) + 1 }, (_, i) => i * yStep));

  const xt = (t) => m.l + ((t - data.start) / (data.end - data.start)) * pw;
  const y = (v) => m.t + ph - (v / yMax) * ph;

  function paths(key) {
    const s = data.series[key];
    const nowX = xt(data.now);
    let solid = "", dashed = "", prev = null;
    let last = null;
    for (let i = 0; i < s.v.length; i++) {
      const v = s.v[i];
      if (v === null) {
        prev = null;
        continue;
      }
      const x0 = xt(data.start + i * data.step);
      if (x0 >= nowX) break;
      const x1 = Math.min(xt(data.start + (i + 1) * data.step), nowX);
      const seg = (prev === null ? `M${x0},${y(v)}` : `M${x0},${y(prev)}V${y(v)}`) + `H${x1}`;
      if (s.est[i]) dashed += seg;
      else solid += seg;
      prev = v;
      last = { x: x1, y: y(v), est: s.est[i] };
    }
    return { solid, dashed, last };
  }
  const drawn = $derived(data && w ? keys.map((k) => ({ key: k, ...paths(k) })) : []);
  const anyEst = $derived(keys.some((k) => data.series[k].est.some(Boolean)));

  // X axis ticks on local-time boundaries.
  const xTicks = $derived.by(() => {
    if (!data || compact || !w) return [];
    const span = data.end - data.start;
    const maxTicks = Math.max(2, Math.floor(pw / 84));
    const H = 3600, D = 86400;
    const opts = [H, 3 * H, 6 * H, 12 * H, D, 2 * D, 7 * D, 14 * D, 30 * D, 91 * D];
    const iv = opts.find((o) => span / o <= maxTicks) ?? 91 * D;
    const out = [];
    const d = new Date(data.start * 1000);
    if (iv < D) {
      d.setMinutes(0, 0, 0);
      for (; d.getTime() / 1000 < data.end; d.setHours(d.getHours() + 1)) {
        const t = d.getTime() / 1000;
        if (t < data.start || d.getHours() % (iv / H)) continue;
        out.push({
          t,
          label: d.getHours() === 0
            ? d.toLocaleDateString("en", { month: "short", day: "numeric" })
            : d.toLocaleTimeString("en", { hour: "numeric" }),
        });
      }
    } else if (iv < 30 * D) {
      d.setHours(0, 0, 0, 0);
      let week = 0;
      for (; d.getTime() / 1000 < data.end; d.setDate(d.getDate() + 1)) {
        const t = d.getTime() / 1000;
        if (t < data.start) continue;
        if (iv === 2 * D && d.getDate() % 2) continue;
        if (iv >= 7 * D) {
          if (d.getDay() !== 1) continue;
          if (iv === 14 * D && week++ % 2) continue;
        }
        out.push({ t, label: d.toLocaleDateString("en", { month: "short", day: "numeric" }) });
      }
    } else {
      d.setHours(0, 0, 0, 0);
      d.setDate(1);
      for (; d.getTime() / 1000 < data.end; d.setMonth(d.getMonth() + 1)) {
        const t = d.getTime() / 1000;
        if (t < data.start || (iv > 30 * D && d.getMonth() % 3)) continue;
        out.push({
          t,
          label: d.toLocaleDateString("en", d.getMonth() === 0 ? { month: "short", year: "numeric" } : { month: "short" }),
        });
      }
    }
    return out;
  });

  const lastIndex = $derived(data ? Math.min(n - 1, Math.floor((data.now - data.start) / data.step)) : 0);

  function windowLabel(i) {
    const t0 = data.start + i * data.step, t1 = t0 + data.step;
    if (data.step >= 86400) return new Date(t0 * 1000).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    const d0 = new Date(t0 * 1000);
    const day = d0.toLocaleDateString("en", { month: "short", day: "numeric" });
    const tf = { hour: "numeric", minute: "2-digit" };
    return `${day}, ${d0.toLocaleTimeString("en", tf)} – ${new Date(t1 * 1000).toLocaleTimeString("en", tf)}`;
  }

  function move(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const t = data.start + ((e.clientX - r.left - m.l) / pw) * (data.end - data.start);
    hover = Math.max(0, Math.min(lastIndex, Math.floor((t - data.start) / data.step)));
  }
  function key(e) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const d = e.key === "ArrowLeft" ? -1 : 1;
      hover = Math.max(0, Math.min(lastIndex, (hover ?? lastIndex) + d));
    } else if (e.key === "Escape") hover = null;
  }
  const hx = $derived(hover === null ? 0 : xt(data.start + (hover + 0.5) * data.step));
  const nameOf = (k) => servers.find((s) => s.key === k)?.name ?? k;

  const summary = $derived(
    data ? keys.map((k) => `${nameOf(k)} peak ${Math.max(0, ...data.series[k].v.filter((v) => v !== null))}`).join(", ") : "",
  );
</script>

{#if !compact}
  <div class="legend">
    {#each keys as k}<span><span class="key-line" style="background:{serverColor(k)}"></span>{nameOf(k)}</span>{/each}
    {#if anyEst}<span><span class="key-dash"></span>Estimated from block activity</span>{/if}
  </div>
{/if}

{#if table}
  <div class="table-scroll" style="margin-top:12px">
    <table>
      <thead><tr><th>Time</th>{#each keys as k}<th class="r">{nameOf(k)}</th>{/each}</tr></thead>
      <tbody>
        {#each Array.from({ length: lastIndex + 1 }, (_, i) => lastIndex - i) as i}
          <tr>
            <td>{windowLabel(i)}{#if keys.some((k) => data.series[k].est[i])} <span class="faint">(est.)</span>{/if}</td>
            {#each keys as k}<td class="r">{data.series[k].v[i] ?? "–"}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="chart" bind:clientWidth={w} style="height:{height}px; margin-top:{compact ? 0 : 12}px">
    {#if data && w}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (focusable so arrow keys move the tooltip) -->
      <svg
        width={w}
        {height}
        role="img"
        aria-label="{label}: {summary}"
        tabindex="0"
        onpointermove={move}
        onpointerleave={() => (hover = null)}
        onkeydown={key}
        onblur={() => (hover = null)}
      >
        {#if !compact}
          {#each yTicks as t}
            <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} class="grid" />
            <text x={m.l - 8} y={y(t)} class="ytick" dy="0.32em">{t}</text>
          {/each}
          {#each xTicks as t}
            <text x={xt(t.t)} y={height - 6} class="xtick">{t.label}</text>
          {/each}
        {:else}
          <line x1="0" x2={w} y1={y(0)} y2={y(0)} class="grid" />
        {/if}
        {#each drawn as d}
          <path d={d.dashed} stroke={serverColor(d.key)} class="line" stroke-dasharray="5 4" opacity="0.85" />
          <path d={d.solid} stroke={serverColor(d.key)} class="line" />
        {/each}
        {#each drawn as d}
          {#if d.last && !compact}
            <circle cx={d.last.x} cy={d.last.y} r="4" fill={serverColor(d.key)} class="end" />
          {/if}
        {/each}
        {#if hover !== null}
          <line x1={hx} x2={hx} y1={m.t} y2={m.t + ph} class="cross" />
        {/if}
        <rect x={m.l} y="0" width={pw} {height} fill="transparent" />
      </svg>
      {#if hover !== null}
        <div class="tooltip" style="left:{Math.min(Math.max(hx + 12, 0), w - 200)}px; top:{compact ? -8 : 4}px">
          <div class="t-head">{windowLabel(hover)}</div>
          {#each keys as k}
            {@const v = data.series[k].v[hover]}
            <div class="t-row">
              <span class="key-line" style="background:{serverColor(k)}"></span>
              <b>{v ?? "–"}</b>
              <span class="muted">{nameOf(k)}{v === null ? " (offline)" : ""}</span>
            </div>
          {/each}
          {#if keys.some((k) => data.series[k].est[hover])}
            <div class="faint tiny" style="margin-top:4px">Estimated from block activity</div>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .chart { position: relative; width: 100%; }
  svg { display: block; overflow: visible; touch-action: pan-y; }
  svg:focus-visible { outline: 2px solid var(--text-3); outline-offset: 4px; }
  .grid { stroke: var(--line); stroke-width: 1; }
  .ytick { fill: var(--text-3); font-size: 11px; text-anchor: end; font-variant-numeric: tabular-nums; }
  .xtick { fill: var(--text-3); font-size: 11px; text-anchor: middle; }
  .line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .end { stroke: var(--surface); stroke-width: 2; }
  .cross { stroke: var(--text-2); stroke-width: 1; }
</style>
