<script>
  // Busiest times: average players online per weekday and hour, in the visitor's time zone.
  // One hue, dark (few) to light (many). Empty cells = no data for that hour.
  let { heat, table = false } = $props();

  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  let hover = $state(null);
  const max = $derived(Math.max(0, ...heat.flat().filter((v) => v !== null)));
  const hourLabel = (h) => new Date(2000, 0, 1, h).toLocaleTimeString("en", { hour: "numeric" });

  // Mix between --heat-lo and --heat-hi in OKLab space via color-mix.
  const fill = (v) =>
    v === null ? "transparent" : max === 0 ? "var(--heat-lo)" : `color-mix(in oklab, var(--heat-hi) ${Math.round((v / max) * 100)}%, var(--heat-lo))`;
  const fmt = (v) => (v === null ? "no data" : `${v.toFixed(v >= 10 ? 0 : 1)} players on average`);
</script>

{#if table}
  <div class="table-scroll">
    <table>
      <thead><tr><th>Hour</th>{#each DAYS as d}<th class="r">{d}</th>{/each}</tr></thead>
      <tbody>
        {#each Array.from({ length: 24 }, (_, h) => h) as h}
          <tr><td>{hourLabel(h)}</td>{#each DAYS as _, d}<td class="r">{heat[d][h] === null ? "–" : heat[d][h].toFixed(1)}</td>{/each}</tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="heat" role="grid" aria-label="Average players online by weekday and hour">
    <div></div>
    {#each Array.from({ length: 24 }, (_, h) => h) as h}
      <div class="hl">{h % 6 === 0 ? hourLabel(h).replace(" ", " ") : ""}</div>
    {/each}
    {#each DAYS as day, d}
      <div class="dl">{day}</div>
      {#each heat[d] as v, h}
        <div
          class="cell"
          class:none={v === null}
          class:on={hover && hover.d === d && hover.h === h}
          style="background:{fill(v)}"
          role="gridcell"
          tabindex={v === null ? -1 : 0}
          aria-label="{day} {hourLabel(h)}: {fmt(v)}"
          onpointerenter={() => (hover = { d, h })}
          onpointerleave={() => (hover = null)}
          onfocus={() => (hover = { d, h })}
          onblur={() => (hover = null)}
        ></div>
      {/each}
    {/each}
  </div>
  <div class="foot">
    <span class="muted small">
      {#if hover}
        <b style="color:var(--text)">{DAYS[hover.d]} {hourLabel(hover.h)}–{hourLabel((hover.h + 1) % 24)}</b>: {fmt(heat[hover.d][hover.h])}
      {:else}
        Hover a square for the number. Times are in your time zone.
      {/if}
    </span>
    <span class="scale small muted">0 <span class="ramp"></span> {max ? max.toFixed(max >= 10 ? 0 : 1) : 0}</span>
  </div>
{/if}

<style>
  .heat {
    display: grid;
    grid-template-columns: 36px repeat(24, minmax(0, 1fr));
    gap: 2px;
    align-items: center;
  }
  .hl { font-size: 11px; color: var(--text-3); white-space: nowrap; overflow: visible; height: 16px; }
  .dl { font-size: 12px; color: var(--text-2); }
  .cell { aspect-ratio: 1; min-height: 10px; border-radius: 2px; }
  .cell.none { border: 1px solid var(--line); }
  .cell.on, .cell:focus-visible { outline: 2px solid var(--text); outline-offset: 0; }
  .foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
  .scale { display: inline-flex; align-items: center; gap: 8px; }
  .ramp { width: 96px; height: 8px; border-radius: 2px; background: linear-gradient(90deg, var(--heat-lo), var(--heat-hi)); }
</style>
