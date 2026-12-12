<!--
  @component
  A small capsule label that can hold a number: how many pieces a section
  holds, or how far through a piece the reader is. `count` sits in a
  bubble at the end, `detail` follows the label more quietly, and `fill`
  (0 to 1) fills the capsule from the left. A `raised` capsule is solid and
  casts a shadow, for one that floats over the page.
-->
<script lang="ts">
  let {
    label,
    count,
    detail,
    fill,
    raised = false,
  }: {
    label: string;
    count?: string | number;
    detail?: string;
    fill?: number;
    raised?: boolean;
  } = $props();
</script>

<span
  class={[
    "relative inline-flex h-7 max-w-full items-center gap-2.5 overflow-hidden rounded-full border border-line bg-surface/70 pl-3 align-middle font-display text-[0.8rem] font-medium tracking-normal whitespace-nowrap text-ink-strong normal-case shadow-[inset_0_1px_0_rgb(200_210_255/0.06)] backdrop-blur-md light:bg-white/70 light:shadow-none",
    count === undefined ? "pr-3" : "pr-1",
    raised &&
      "bg-surface/95 shadow-[0_10px_28px_-10px_rgb(0_0_0/0.7),inset_0_1px_0_rgb(200_210_255/0.08)] light:bg-white/95 light:shadow-[0_10px_28px_-12px_rgb(30_40_80/0.35)]",
  ]}
>
  {#if fill !== undefined}
    <span
      class="absolute inset-0 origin-left bg-[linear-gradient(90deg,rgb(255_47_79/0.38),rgb(255_74_99/0.55))] shadow-[4px_0_14px_rgb(255_47_79/0.45)] transition-transform duration-150 ease-linear light:bg-[linear-gradient(90deg,rgb(255_47_79/0.16),rgb(255_74_99/0.26))] light:shadow-none"
      style:transform="scaleX({fill})"
      aria-hidden="true"
    ></span>
  {/if}
  <span class="relative">{label}</span>
  {#if detail}
    <span class="relative font-sans font-normal text-ink-muted">{detail}</span>
  {/if}
  {#if count !== undefined}
    <span
      class="relative grid h-[1.2rem] min-w-[1.2rem] place-items-center rounded-full bg-accent/20 px-1.5 text-[0.72rem] font-semibold text-accent-soft light:bg-accent/10"
      >{count}</span
    >
  {/if}
</span>
