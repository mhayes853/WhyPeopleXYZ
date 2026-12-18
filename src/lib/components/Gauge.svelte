<!--
  @component
  A frosted glass capsule label. The optional detail sits after a fine divider.
  A fill from 0 to 1 adds a reading progress ring. With a ring, the
  capsule grows smoothly when the detail arrives, and shrinks back when
  it leaves.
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

  // Keep the last detail so it can still be seen while it slides away.
  let kept = $state<string>();
  $effect(() => {
    if (detail) kept = detail;
  });
  const shown = $derived(detail ?? kept);
  // A capsule with a ring always holds the room for its detail, so the
  // detail grows into place instead of popping in.
  const grows = $derived(fill !== undefined);
</script>

<span
  class={[
    "glass-capsule inline-flex max-w-full items-center gap-2.5 rounded-full px-3.5 py-1.5 align-middle font-sans text-sm leading-snug font-[520] tracking-normal text-ink-strong normal-case tabular-nums",
    fill !== undefined && "min-h-[2.375rem] pl-2.5",
  ]}
>
  {#if fill !== undefined}
    <svg
      class="size-[1.1875rem] shrink-0"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="8" opacity="0.18" />
      {#if fill > 0}
        <!-- Leave room for the round caps and a visible gap until completion. -->
        <circle
          class="text-[#f18e9e] light:text-[#bd415c]"
          cx="10"
          cy="10"
          r="8"
          transform="rotate(-90 10 10)"
          pathLength="100"
          stroke-dasharray="100"
          stroke-dashoffset={fill === 1 ? 0 : 100 - 92 * fill}
          stroke-linecap="round"
        />
      {/if}
      {#if fill === 1}
        <path
          d="m6.5 10 2.3 2.4 4.8-5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      {/if}
    </svg>
  {/if}
  <span>{label}</span>
  {#if grows || detail}
    <span
      class="gauge-detail"
      class:open={!!detail}
      class:grows
      aria-hidden={detail ? undefined : "true"}
    >
      <span class="min-w-0 overflow-hidden">
        <span
          class="gauge-detail-text ml-2.5 block border-l border-(--glass-line) pl-2.5 text-[0.8125rem] leading-none font-normal whitespace-nowrap text-ink-muted"
          >{shown}</span
        >
      </span>
    </span>
  {/if}
</span>

<style>
  /* Collapsed, the detail takes no room and cancels the gap before it. */
  .gauge-detail {
    display: grid;
    flex-shrink: 0;
    grid-template-columns: 0fr;
    margin-left: -0.625rem;
  }

  .gauge-detail.open {
    grid-template-columns: 1fr;
  }

  .gauge-detail-text {
    opacity: 0;
    transform: translateX(-0.75rem);
    filter: blur(4px);
  }

  .open .gauge-detail-text {
    opacity: 1;
    transform: none;
    filter: none;
  }

  .grows {
    transition: grid-template-columns 520ms cubic-bezier(0.2, 0.7, 0.1, 1);
  }

  .grows .gauge-detail-text {
    transition:
      opacity 360ms ease-out,
      transform 520ms cubic-bezier(0.2, 0.7, 0.1, 1),
      filter 360ms ease-out;
  }

  .grows.open .gauge-detail-text {
    transition-delay: 120ms;
  }

  @media (prefers-reduced-motion: reduce) {
    .grows,
    .grows .gauge-detail-text {
      transition: none;
    }
  }
</style>
