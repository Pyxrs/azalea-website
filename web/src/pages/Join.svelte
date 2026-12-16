<script>
  import { live, site, getJson, serverColor } from "../lib/state.svelte.js";
  import Address from "../components/Address.svelte";
  import discord from "../lib/discord.svg";

  let mods = $state(null);
  getJson("/api/mods").then((m) => (mods = m)).catch(() => {});

  const cfg = $derived(site.config);
  const servers = $derived(live.data?.servers ?? []);
  const version = $derived(servers.find((s) => s.version)?.version ?? "");
  const side = (e) => (e === "server" ? "Server only" : e === "client" ? "Client" : "Both");
</script>

<div class="wrap narrow">
  <div class="title">
    <h1>How to join</h1>
    <p class="muted">Three steps. The servers are whitelisted, so the first step matters.</p>
  </div>

  <ol class="steps">
    <li class="card">
      <span class="n">1</span>
      <div>
        <h2>Get on the whitelist</h2>
        <p class="muted">Join the Discord and ask to be added. Tell us your Minecraft name.</p>
        {#if live.data?.discord}
          <a class="btn primary" href={live.data.discord.invite} target="_blank" rel="noopener"><img src={discord} alt="" class="dc" /> Join the Discord</a>
        {/if}
      </div>
    </li>
    <li class="card">
      <span class="n">2</span>
      <div>
        <h2>Start Minecraft: Java Edition{version ? ` ${version}` : ""}</h2>
        <p class="muted">
          The plain game works; no mods needed. Pick version <b>{version || "–"}</b> in the launcher if it isn't already the latest.
          Bedrock (console, phone) can't join.
        </p>
      </div>
    </li>
    <li class="card">
      <span class="n">3</span>
      <div>
        <h2>Add the server</h2>
        <p class="muted">Multiplayer → Add Server, then paste an address.</p>
        <div class="addrs">
          {#each servers as s (s.key)}
            <div class="addr-row">
              <span class="lbl"><span class="sw" style="background:{serverColor(s.key)}"></span>{s.name}</span>
              <Address address={s.address} />
            </div>
          {/each}
        </div>
        {#if servers.some((s) => s.sleeps)}
          <p class="small faint">
            {servers.filter((s) => s.sleeps).map((s) => s.name).join(" and ")} sleeps when empty. If it says it's starting,
            wait a minute and join again.
          </p>
        {/if}
      </div>
    </li>
  </ol>

  {#if cfg?.rules?.length}
    <section class="section">
      <h2>Rules</h2>
      <ol class="rules card">
        {#each cfg.rules as r}<li>{r}</li>{/each}
      </ol>
    </section>
  {/if}

  {#if cfg?.recommendedMods?.length}
    <section class="section">
      <h2>Mods worth adding</h2>
      <p class="muted sub">Optional. The server already runs them, so they work as soon as you install them (Fabric).</p>
      <div class="card list">
        {#each cfg.recommendedMods as m}
          <a href={m.url} target="_blank" rel="noopener" class="mod">
            <span class="mname">{m.name} ↗</span>
            <span class="muted small">{m.why}</span>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  {#if mods}
    <section class="section">
      <h2>What the servers run</h2>
      <p class="muted sub">Fabric mods on each server. You don't need these.</p>
      {#each servers as s (s.key)}
        {#if mods[s.key]?.length}
          <details class="card">
            <summary><span class="sw" style="background:{serverColor(s.key)}"></span>{s.name} <span class="faint">· {mods[s.key].length} mods</span></summary>
            <table>
              <thead><tr><th>Mod</th><th>Version</th><th>Side</th></tr></thead>
              <tbody>
                {#each mods[s.key] as m}
                  <tr>
                    <td>
                      {#if m.homepage && /^https:\/\//.test(m.homepage)}<a href={m.homepage} target="_blank" rel="noopener">{m.name}</a>{:else}{m.name}{/if}
                      {#if m.description}<div class="tiny faint">{m.description}</div>{/if}
                    </td>
                    <td class="num small">{m.version ?? ""}</td>
                    <td class="small muted">{side(m.environment)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </details>
        {/if}
      {/each}
    </section>
  {/if}
</div>

<style>
  .narrow { max-width: 800px; }
  .title { padding-top: 40px; display: grid; gap: 6px; }
  .steps { list-style: none; padding: 0; margin: 28px 0 0; display: grid; gap: 12px; }
  .steps li { display: grid; grid-template-columns: 40px 1fr; gap: 16px; padding: 20px; }
  .steps li > div { display: grid; gap: 10px; justify-items: start; min-width: 0; }
  .n {
    width: 32px; height: 32px; display: grid; place-items: center;
    border: 1px solid var(--line-2); font-weight: 700; border-radius: var(--radius);
  }
  .dc { filter: invert(1); }
  .addrs { display: grid; gap: 8px; width: 100%; }
  .addr-row { display: grid; grid-template-columns: 96px 1fr; align-items: center; gap: 12px; }
  .lbl, summary { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
  .sw { width: 8px; height: 8px; border-radius: 1px; display: inline-block; }
  .sub { margin: 6px 0 14px; }
  .rules { margin: 14px 0 0; padding: 16px 18px 16px 40px; display: grid; gap: 8px; }
  .list { display: grid; }
  .mod { display: grid; gap: 2px; padding: 12px 18px; text-decoration: none; border-bottom: 1px solid var(--line); }
  .mod:last-child { border-bottom: 0; }
  .mod:hover { background: var(--surface-2); }
  .mname { font-weight: 650; }
  details { margin-bottom: 10px; }
  summary { padding: 14px 18px; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::before { content: "▸"; color: var(--text-3); width: 12px; }
  details[open] summary::before { content: "▾"; }
  details table td a { text-decoration: none; font-weight: 600; }
  details table td a:hover { text-decoration: underline; }
  @media (max-width: 520px) { .addr-row { grid-template-columns: 1fr; gap: 4px; } .steps li { grid-template-columns: 1fr; } }
</style>
