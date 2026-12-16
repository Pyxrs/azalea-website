<script>
  import { STATES } from "../lib/state.svelte.js";
  let { state } = $props();
  const s = $derived(STATES[state] ?? STATES.offline);
</script>

<span class="pill"><span class="dot" style="background:{s.color}"></span>{s.label}</span>
