<script>
  import { live, site, go, serverColor } from "../lib/state.svelte.js";
  import Status from "../components/Status.svelte";

  let { server } = $props();
  const servers = $derived((site.config?.servers ?? []).filter((s) => s.map));
  const current = $derived(servers.find((s) => s.key === server) ?? servers[0]);
  const status = $derived(live.data?.servers?.find((s) => s.key === current?.key));
  // The map runs inside the Minecraft server: it is only there while the server is awake.
  const up = $derived(!status || status.state === "online");
</script>

<div class="maps">
  <div class="tabs wrap">
    <div class="seg" role="group" aria-label="World">
      {#each servers as s (s.key)}
        <button aria-pressed={current?.key === s.key} onclick={() => go(`/map/${s.key}`)}>
          <span class="sw" style="background:{serverColor(s.key)}"></span>{s.name}
        </button>
      {/each}
    </div>
    {#if status}<Status state={status.state} />{/if}
    {#if current && up}
      <a class="btn small ext" href={current.map} target="_blank" rel="noopener">Open full screen ↗</a>
    {/if}
  </div>

  <div class="frame">
    {#if current && up}
      {#key current.key}
        <iframe src={current.map} title="{current.name} map" allow="fullscreen"></iframe>
      {/key}
    {:else if current}
      <div class="down">
        <h2>The {current.name} map is {status?.state === "sleeping" ? "asleep" : "offline"}</h2>
        <p class="muted">
          {#if status?.state === "sleeping"}
            {current.name} sleeps when nobody is on, and its map sleeps with it. Join the server to wake both up;
            it takes about a minute.
          {:else if status?.state === "starting"}
            The server is starting. The map comes back in a minute or two.
          {:else}
            The map runs on the server, so it's back when the server is.
          {/if}
        </p>
      </div>
    {/if}
  </div>
</div>

<style>
  .maps { display: flex; flex-direction: column; height: calc(100vh - 61px); height: calc(100dvh - 61px); }
  .tabs { display: flex; align-items: center; gap: 16px; padding-top: 10px; padding-bottom: 10px; width: 100%; flex-wrap: wrap; }
  .seg button { display: inline-flex; align-items: center; gap: 8px; }
  .sw { width: 8px; height: 8px; border-radius: 1px; }
  .ext { margin-left: auto; }
  .frame { flex: 1; min-height: 360px; border-top: 1px solid var(--line); position: relative; background: var(--surface); }
  iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block; }
  .down { max-width: 520px; margin: 0 auto; padding: 80px 16px; text-align: center; display: grid; gap: 10px; }
  @media (max-width: 760px) { .maps { height: calc(100dvh - 100px); } }
</style>
