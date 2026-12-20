<!--
  @component
  A frosted glass capsule label. The optional detail sits after a fine divider.
-->
<script lang="ts">
  let { label, detail }: { label: string; detail?: string } = $props();
</script>

<span
  class="glass-capsule inline-flex max-w-full items-center gap-2.5 rounded-full px-3.5 py-1.5 align-middle font-sans text-sm leading-snug font-[520] tracking-normal text-ink-strong normal-case tabular-nums"
>
  <span>{label}</span>
  {#if detail}
    <span
      class="border-l border-(--glass-line) pl-2.5 text-[0.8125rem] leading-none font-normal whitespace-nowrap text-ink-muted"
      >{detail}</span
    >
  {/if}
</span>
