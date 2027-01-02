<script lang="ts">
  import { drawMonthArc, ticksOf } from "#lib/month-arc.ts";
  import type { TimelineMonth } from "#lib/timeline.ts";

  let { month }: { month: TimelineMonth } = $props();

  // Drawn for both, since the page is built before the screen's size is known,
  // and one scaled to fit would have ticks too small on a phone.
  const sizes = [
    { width: 736, drop: 76, shown: "max-[560px]:hidden" },
    { width: 350, drop: 48, shown: "min-[560px]:hidden" },
  ];
  const ticks = $derived(ticksOf(month.entries));
  const drawings = $derived(
    sizes.map((size) => ({
      ...size,
      ...drawMonthArc(ticks, size.width, size.drop),
    })),
  );
</script>

<h2
  class="relative mx-auto mt-28 mb-0 w-full max-w-[46rem] font-display first-of-type:mt-0"
>
  {#each drawings as { width, drop, shown, arc, quiet, notes, essays } (width)}
    <svg
      class={["absolute inset-x-0 top-0 h-auto w-full overflow-visible", shown]}
      viewBox="0 0 {width} {drop}"
      fill="none"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <g stroke="url(#month-arc)">
        <path d={arc} stroke-width="5" opacity="0.16" />
        <path d={arc} stroke-width="1.5" />
      </g>
      <path d={quiet} stroke="url(#month-arc-quiet)" />
      <path
        class="stroke-ink-strong drop-shadow-[0_0_4px_rgb(157_125_255)]"
        d={notes}
        stroke-width="2"
      />
      <path
        class="stroke-crystal drop-shadow-[0_0_4px_rgb(255_47_79/0.9)]"
        d={essays}
        stroke-width="2"
      />
    </svg>
  {/each}
  <!-- The year is read after the month, but shown above it. -->
  <span
    class="relative mx-auto flex w-fit flex-col-reverse items-center pt-5 max-[560px]:pt-4"
    data-writing
  >
    <span
      class="bg-[linear-gradient(180deg,var(--color-ink-strong)_35%,#a98dff_92%)] bg-clip-text pb-[0.12em] text-[clamp(2rem,1.7rem+1.25vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.035em] text-transparent light:bg-[linear-gradient(180deg,var(--color-ink-strong)_35%,var(--color-violet)_92%)]"
      >{month.name}</span
    >
    <span
      class="text-[0.95rem] leading-tight font-normal tracking-normal text-ink-muted"
      >{month.year}</span
    >
  </span>
</h2>
