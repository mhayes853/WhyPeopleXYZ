<script module lang="ts">
  import type { Foot } from "#lib/month-arc.ts";

  // Where the tick's foot is on the screen.
  export type PointedDay = { iso: string; essay: boolean; foot: Foot };
</script>

<script lang="ts">
  import { MonthArc, ticksOf, type Tick } from "#lib/month-arc.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import type { TimelineMonth } from "#lib/timeline.ts";
  import { backOut, cubicOut } from "svelte/easing";

  let {
    month,
    pointed,
    onpoint,
    onleave,
    onopen,
  }: {
    month: TimelineMonth;
    pointed: string | undefined;
    onpoint: (day: PointedDay) => void;
    onleave: () => void;
    onopen: (iso: string) => void;
  } = $props();

  const MOUSE_REACH = 24;
  const SLIDE_DISTANCE = 6;

  // Drawn for both, since the page is built before the screen's size is known,
  // and one scaled to fit would have ticks too small on a phone.
  const sizes = [
    { arc: new MonthArc(736, 76), shown: "max-[560px]:hidden" },
    { arc: new MonthArc(350, 48), shown: "min-[560px]:hidden" },
  ];
  const ticks = $derived(ticksOf(month.entries));
  const ofKind = (kind: Tick["kind"]) =>
    ticks.filter((tick) => tick.kind === kind);
  const pointedTicks = $derived(ticks.filter(({ iso }) => iso === pointed));

  // It starts out covering the tick it's drawn over, and grows from its foot.
  const POINTED_SCALE = 1.75;
  const grow = (
    _: Element,
    { duration, easing }: { duration: number; easing: (t: number) => number },
  ) => ({
    duration: prefersReducedMotion() ? 0 : duration,
    easing,
    css: (t: number) => `scale: ${1 + (POINTED_SCALE - 1) * t}`,
  });

  type ArcEvent = MouseEvent & { currentTarget: HTMLElement };

  let press: { x: number; sliding: boolean; pointed?: string } | null = null;

  const pointAt = (event: ArcEvent, arc: MonthArc, reach: number) => {
    const drawing = event.currentTarget.parentElement!;
    const { left, top, width } = drawing.getBoundingClientRect();
    const scale = width / arc.width;
    const x = (event.clientX - left) / scale;
    const y = (event.clientY - top) / scale;
    // A finger that's sliding doesn't have to follow the curve.
    const isPointing = press?.sliding || arc.isByTicks({ x, y });
    const tick = isPointing && arc.nearestWritten(ticks, x, reach / scale);
    if (!tick) {
      onleave();
    } else if (tick.iso !== pointed) {
      const foot = arc.footOf(tick);
      onpoint({
        iso: tick.iso,
        essay: tick.kind === "essay",
        foot: { ...foot, x: left + foot.x * scale, y: top + foot.y * scale },
      });
    }
  };

  const onpointerdown = (event: PointerEvent) => {
    if (!event.isPrimary || event.pointerType !== "touch") return;
    press = { x: event.clientX, sliding: false, pointed };
  };

  const onpointermove = (event: PointerEvent & ArcEvent, arc: MonthArc) => {
    if (!event.isPrimary) return;
    if (event.pointerType !== "touch") {
      // The page moved under a mouse that's still, like when following a beam.
      if (event.movementX === 0 && event.movementY === 0) return;
      pointAt(event, arc, MOUSE_REACH);
    } else if (press) {
      // A finger may only be starting to scroll.
      press.sliding ||= Math.abs(event.clientX - press.x) > SLIDE_DISTANCE;
      if (press.sliding) pointAt(event, arc, Infinity);
    }
  };

  const onpointerup = (event: PointerEvent & ArcEvent, arc: MonthArc) => {
    if (press?.sliding && event.isPrimary) pointAt(event, arc, Infinity);
  };

  const onpointerleave = (event: PointerEvent) => {
    if (event.pointerType !== "touch") onleave();
  };

  // The ticks are too close together to trust a tap, so the first one only
  // shows where it leads.
  const onclick = (event: ArcEvent, arc: MonthArc) => {
    const tap = press;
    press = null;
    if (tap?.sliding) return;
    if (tap) {
      pointAt(event, arc, Infinity);
      if (tap.pointed !== pointed) return;
    }
    if (pointed) onopen(pointed);
  };
</script>

<h2
  class="relative mx-auto mt-28 mb-0 w-full max-w-[46rem] font-display first-of-type:mt-0"
>
  {#each sizes as { arc, shown } (arc)}
    <div class={["absolute inset-x-0 top-0", shown]}>
      <svg
        class="block h-auto w-full overflow-visible"
        viewBox="0 0 {arc.width} {arc.drop}"
        fill="none"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <g stroke="url(#month-arc)">
          <path d={arc.line} stroke-width="5" opacity="0.16" />
          <path d={arc.line} stroke-width="1.5" />
        </g>
        <path d={arc.draw(ofKind("quiet"))} stroke="url(#month-arc-quiet)" />
        <path
          class="stroke-ink-strong drop-shadow-[0_0_4px_rgb(157_125_255)]"
          d={arc.draw(ofKind("note"))}
          stroke-width="2"
        />
        <path
          class="stroke-crystal drop-shadow-[0_0_4px_rgb(255_47_79/0.9)]"
          d={arc.draw(ofKind("essay"))}
          stroke-width="2"
        />
        {#each pointedTicks as tick (tick.iso)}
          {@const bottom = arc.bottomOf(tick)}
          <path
            class={tick.kind === "essay"
              ? "stroke-crystal drop-shadow-[0_0_4px_rgb(255_47_79)]"
              : "stroke-ink-strong drop-shadow-[0_0_4px_rgb(157_125_255)]"}
            style:scale={POINTED_SCALE}
            style:transform-origin="{bottom.x}px {bottom.y}px"
            d={arc.draw([tick])}
            stroke-width="2"
            in:grow={{ duration: 380, easing: backOut }}
            out:grow={{ duration: 220, easing: cubicOut }}
          />
        {/each}
      </svg>
      <!-- Only a shortcut to the entries below, which are links already. It isn't
           in the drawing, since browsers ignore `touch-action` there. -->
      <div
        class={[
          "absolute inset-x-0 -top-12 -bottom-6 touch-pan-y select-none [-webkit-tap-highlight-color:transparent]",
          pointedTicks.length > 0 && "cursor-pointer",
        ]}
        role="presentation"
        data-month-ticks
        {onpointerdown}
        onpointermove={(event) => onpointermove(event, arc)}
        onpointerup={(event) => onpointerup(event, arc)}
        onpointercancel={() => (press = null)}
        {onpointerleave}
        onclick={(event) => onclick(event, arc)}
      ></div>
    </div>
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
