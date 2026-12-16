<script>
  // A server address with a copy button.
  let { address } = $props();
  let copied = $state(false);
  let timer;

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
    } catch {
      const r = document.createRange();
      r.selectNodeContents(field);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      document.execCommand("copy");
    }
    copied = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 1600);
  }
  let field;
</script>

<div class="addr">
  <code bind:this={field}>{address}</code>
  <button class="btn small" onclick={copy} aria-label="Copy {address}">
    {copied ? "Copied" : "Copy"}
  </button>
</div>

<style>
  .addr {
    display: flex;
    align-items: stretch;
    border: 1px solid var(--line-2);
    border-radius: var(--radius);
    background: var(--bg);
    min-width: 0;
  }
  code {
    flex: 1;
    min-width: 0;
    padding: 6px 10px;
    display: flex;
    align-items: center;
    overflow-x: auto;
    white-space: nowrap;
    user-select: all;
  }
  .btn {
    border: 0;
    border-left: 1px solid var(--line-2);
    border-radius: 0;
    height: auto;
    min-height: 32px;
    min-width: 72px;
  }
</style>
