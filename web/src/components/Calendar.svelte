<script>
  // A player's activity per day: one square per day, weeks as columns, one hue.
  let { days } = $props(); // [{day: "YYYY-MM-DD", minutes}]

  const byDay = $derived(new Map(days.map((d) => [d.day, d.minutes])));
  const max = $derived(Math.max(1, ...days.map((d) => d.minutes)));
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // From the Monday on/before the first active day (at most a year back) to today.
  const weeks = $derived.by(() => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    let from = days.length ? new Date(days[0].day + "T12:00:00") : new Date(today);
    const yearAgo = new Date(today);
    yearAgo.setDate(yearAgo.getDate() - 364);
    if (from < yearAgo) from = yearAgo;
    from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
    const out = [];
    for (const d = new Date(from); d <= today;) {
      const week = [];
      for (let i = 0; i < 7; i++, d.setDate(d.getDate() + 1)) week.push(d <= today ? iso(d) : null);
      out.push(week);
    }
    return out;
  });
  let hover = $state(null);
  const fill = (m) => (m ? `color-mix(in oklab, var(--heat-hi) ${Math.round(25 + (m / max) * 75)}%, var(--heat-lo))` : "var(--surface-2)");
  const fmt = (k) => {
    const m = byDay.get(k) ?? 0;
    const d = new Date(k + "T12:00:00").toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    return `${d}: ${m ? (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`) : "not on"}`;
  };
  const months = $derived(weeks.map((w, i) => {
    const d = new Date(w[0] + "T12:00:00");
    // Label the week that holds the 1st of a month.
    const end = new Date(d);
    end.setDate(end.getDate() + 6);
    return end.getMonth() !== d.getMonth() || d.getDate() === 1 ? end.toLocaleDateString("en", { month: "short" }) : "";
  }));
</script>

<div class="scroll">
  <div class="cal" style="grid-template-columns: repeat({weeks.length}, 12px)">
    {#each months as mo}<div class="mo">{mo}</div>{/each}
    {#each Array.from({ length: 7 }, (_, r) => r) as r}
      {#each weeks as w}
        {#if w[r]}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (focus shows the day) -->
          <div
            class="c"
            style="background:{fill(byDay.get(w[r]))}"
            role="img"
            tabindex={byDay.get(w[r]) ? 0 : -1}
            aria-label={fmt(w[r])}
            onpointerenter={() => (hover = w[r])}
            onpointerleave={() => (hover = null)}
            onfocus={() => (hover = w[r])}
            onblur={() => (hover = null)}
          ></div>
        {:else}<div></div>{/if}
      {/each}
    {/each}
  </div>
</div>
<p class="small muted" style="margin-top:8px">{hover ? fmt(hover) : "Each square is a day. Brighter means more time on."}</p>

<style>
  .scroll { overflow-x: auto; padding-bottom: 4px; }
  .cal { display: grid; grid-auto-rows: 12px; gap: 3px; width: max-content; }
  .mo { font-size: 11px; color: var(--text-3); white-space: nowrap; overflow: visible; height: 14px; }
  .c { width: 12px; height: 12px; border-radius: 2px; }
  .c:hover, .c:focus-visible { outline: 2px solid var(--text); outline-offset: 0; }
</style>
