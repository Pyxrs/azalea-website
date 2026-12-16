<script>
  import { getJson } from "../lib/state.svelte.js";
  import { date } from "../lib/format.js";

  let items = $state(null);
  let open = $state(null); // index of the picture shown large
  getJson("/api/gallery").then((d) => (items = d)).catch(() => (items = []));

  const src = (it) => `/gallery/${encodeURIComponent(it.file)}`;
  function key(e) {
    if (open === null) return;
    if (e.key === "Escape") open = null;
    else if (e.key === "ArrowRight") open = (open + 1) % items.length;
    else if (e.key === "ArrowLeft") open = (open - 1 + items.length) % items.length;
  }
</script>

<svelte:window onkeydown={key} />

<div class="wrap">
  <div class="title">
    <h1>Gallery</h1>
    <p class="muted">Pictures from Azalea.</p>
  </div>

  {#if items === null}
    <div class="card empty">Loading…</div>
  {:else if !items.length}
    <div class="card empty">No pictures yet.</div>
  {:else}
    <div class="grid-g">
      {#each items as it, i (it.file)}
        <button class="shot" onclick={() => (open = i)} aria-label="Show {it.caption || it.file} larger">
          <img src={src(it)} alt={it.caption} loading="lazy" decoding="async" />
          {#if it.caption}<span class="cap small">{it.caption}</span>{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

{#if open !== null && items?.[open]}
  {@const it = items[open]}
  <div class="box" role="dialog" aria-modal="true" aria-label={it.caption || it.file}>
    <button class="close btn small" onclick={() => (open = null)}>Close</button>
    <img src={src(it)} alt={it.caption} />
    <div class="meta">
      <span>{it.caption}</span>
      <span class="faint small">{date(it.t)} · {open + 1} of {items.length} · ← → to browse</span>
    </div>
    <button class="bg" aria-label="Close" onclick={() => (open = null)}></button>
  </div>
{/if}

<style>
  .title { padding-top: 40px; display: grid; gap: 6px; margin-bottom: 24px; }
  .grid-g { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
  .shot {
    position: relative; padding: 0; border: 1px solid var(--line); border-radius: var(--radius);
    background: var(--surface); cursor: zoom-in; overflow: hidden; aspect-ratio: 16 / 9; color: inherit; font: inherit;
  }
  .shot img { width: 100%; height: 100%; object-fit: cover; image-rendering: auto; }
  .shot:hover { border-color: var(--text-3); }
  .cap {
    position: absolute; left: 0; right: 0; bottom: 0; padding: 18px 10px 8px; text-align: left;
    background: linear-gradient(transparent, rgba(0, 0, 0, 0.75)); color: #fff;
  }
  .box {
    position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; align-content: center;
    gap: 12px; padding: 56px 16px 24px; background: rgba(6, 8, 6, 0.94);
  }
  .box img { position: relative; z-index: 1; max-width: 100%; max-height: calc(100vh - 140px); object-fit: contain; }
  .meta { position: relative; z-index: 1; display: flex; gap: 16px; flex-wrap: wrap; justify-content: center; }
  .close { position: absolute; top: 12px; right: 16px; z-index: 2; }
  .bg { position: absolute; inset: 0; background: none; border: 0; cursor: zoom-out; }
</style>
