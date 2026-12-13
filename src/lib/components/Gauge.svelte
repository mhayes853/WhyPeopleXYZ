<!--
  @component
  A smoked-glass label. The optional detail sits after a fine divider.
  A fill from 0 to 1 adds a reading progress ring.
-->
<script lang="ts">
  let {
    label,
    detail,
    fill,
  }: {
    label: string;
    detail?: string;
    fill?: number;
  } = $props();
</script>

<span
  class={[
    "smoked-glass inline-flex max-w-full items-center gap-2.5 rounded-full px-3.5 py-1.5 align-middle font-sans text-sm leading-snug font-[520] tracking-normal text-ink-strong normal-case tabular-nums",
    fill !== undefined && "min-h-[2.375rem] pl-2.5",
  ]}
>
  {#if fill !== undefined}
    <svg
      class="size-[1.1875rem] shrink-0 -rotate-90"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="8" opacity="0.18" />
      {#if fill > 0}
        <circle
          class="text-[#f18e9e] light:text-[#bd415c]"
          cx="10"
          cy="10"
          r="8"
          pathLength="100"
          stroke-dasharray="100"
          stroke-dashoffset={100 * (1 - fill)}
          stroke-linecap="round"
        />
      {/if}
    </svg>
  {/if}
  <span>{label}</span>
  {#if detail}
    <span
      class="shrink-0 border-l border-(--glass-line) pl-2.5 text-[0.8125rem] leading-none font-normal whitespace-nowrap text-ink-muted"
      >{detail}</span
    >
  {/if}
</span>
