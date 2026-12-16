<script>
  // A player's face cut from their skin (front face + hat layer), drawn with sharp pixels.
  // Skins come through this site's own server (/api/skin), never straight from Mojang.
  let { uuid, name = "", size = 24, title = true } = $props();
  let failed = $state(false);
  const src = $derived(`/api/skin/${uuid}.png`);
</script>

<img {src} alt="" class="probe" onerror={() => (failed = true)} />
<span
  class="face"
  class:failed
  style="--s:{size}px; {failed ? '' : `background-image:url(${src})`}"
  title={title ? name : undefined}
  role="img"
  aria-label={name}
>
  {#if failed}{name.slice(0, 1).toUpperCase()}{/if}
</span>

<style>
  .probe { display: none; }
  .face {
    position: relative;
    display: inline-block;
    flex: none;
    width: var(--s);
    height: var(--s);
    background-size: calc(var(--s) * 8) auto;
    background-position: calc(var(--s) * -1) calc(var(--s) * -1);
    image-rendering: pixelated;
    background-color: var(--surface-2);
  }
  .face::after {
    content: "";
    position: absolute;
    inset: 0;
    background-image: inherit;
    background-size: inherit;
    background-position: calc(var(--s) * -5) calc(var(--s) * -1);
    image-rendering: pixelated;
  }
  .failed {
    display: inline-grid;
    place-items: center;
    font-size: calc(var(--s) * 0.5);
    font-weight: 700;
    color: var(--text-2);
    border: 1px solid var(--line-2);
  }
</style>
