<script lang="ts">
  import CrystalLogo from "#lib/components/CrystalLogo.svelte";
  import CrystalChecked from "#lib/components/CrystalChecked.svelte";
  import { CHECK_PATH } from "#lib/components/check-path.ts";
  import MonthHeading, {
    type PointedDay,
  } from "#lib/components/home/MonthHeading.svelte";
  import TimelineAura from "#lib/components/effects/TimelineAura.svelte";
  import { drawBeam } from "#lib/month-arc.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { readingHistory, type ReadingStatus } from "#lib/reading-history.ts";
  import { minutesToRead } from "#lib/reading-time.ts";
  import { scatter } from "#lib/scatter.ts";
  import type { TimelineMonth } from "#lib/timeline.ts";
  import { onDestroy } from "svelte";
  import { fade } from "svelte/transition";

  let { months }: { months: TimelineMonth[] } = $props();

  const entries = $derived(months.flatMap((month) => month.entries));

  const spots = $derived.by(() => {
    const addresses = entries
      .filter(({ essay }) => !essay || essay.small)
      .map(({ href }) => href);
    const scattered = scatter(addresses);
    return new Map(addresses.map((address, i) => [address, scattered[i]]));
  });

  const statuses = $derived(
    new Map(entries.map(({ href }) => [href, readingHistory.status(href)])),
  );

  const unread = $derived(
    entries.filter(({ href }) => statuses.get(href) !== "read"),
  );
  const readCount = $derived(entries.length - unread.length);
  const totalMinutes = (writings: { words: number }[]) =>
    minutesToRead(writings.reduce((sum, { words }) => sum + words, 0));

  const glow =
    "before:absolute before:bg-[radial-gradient(closest-side,rgb(255_47_79/0.36),rgb(255_47_79/0.13)_45%,transparent)]";
  // Only the check keeps its color, so it stands out from its halo.
  const faded =
    "[--color-ink-strong:var(--color-ink-read)] [--color-ink:var(--color-ink-read)]";
  // A mask over something this tall is slow to scroll, so the sides fade in
  // the color itself, and only the short caps are masked. Short of the edge on
  // xl, so a scrollbar counted in 100vw can't push it past the page.
  const wash = [
    "pointer-events-none absolute inset-x-[calc(-1*var(--bleed))] inset-y-24 -z-1 bg-bg/45 light:hidden",
    "[--gutter:calc(1.5rem+max(0px,(100vw-64rem)/2))] max-[720px]:[--gutter:1.25rem] [--bleed:var(--gutter)] xl:[--bleed:calc(var(--gutter)-1rem)] [--dark:rgb(from_var(--color-bg)_r_g_b/0.45)] [--fade:transparent,rgb(0_0_0/0.1)_20%,rgb(0_0_0/0.33)_40%,rgb(0_0_0/0.67)_60%,rgb(0_0_0/0.9)_80%,#000]",
    "xl:bg-transparent xl:bg-[linear-gradient(90deg,transparent,rgb(from_var(--color-bg)_r_g_b/0.045)_calc(var(--bleed)*0.2),rgb(from_var(--color-bg)_r_g_b/0.15)_calc(var(--bleed)*0.4),rgb(from_var(--color-bg)_r_g_b/0.3)_calc(var(--bleed)*0.6),rgb(from_var(--color-bg)_r_g_b/0.405)_calc(var(--bleed)*0.8),var(--dark)_var(--bleed),var(--dark)_calc(100%-var(--bleed)),rgb(from_var(--color-bg)_r_g_b/0.405)_calc(100%-var(--bleed)*0.8),rgb(from_var(--color-bg)_r_g_b/0.3)_calc(100%-var(--bleed)*0.6),rgb(from_var(--color-bg)_r_g_b/0.15)_calc(100%-var(--bleed)*0.4),rgb(from_var(--color-bg)_r_g_b/0.045)_calc(100%-var(--bleed)*0.2),transparent)]",
    "before:absolute before:inset-x-0 before:bottom-full before:h-48 before:[background:inherit] before:[mask-image:linear-gradient(180deg,var(--fade))]",
    "after:absolute after:inset-x-0 after:top-full after:h-48 after:[background:inherit] after:[mask-image:linear-gradient(0deg,var(--fade))]",
  ];

  // The aura has already measured the entries as the page starts, so only later
  // changes count.
  let aura: TimelineAura;
  let measuredStatuses: typeof statuses | undefined;
  $effect(() => {
    if (measuredStatuses && measuredStatuses !== statuses) aura.remeasure();
    measuredStatuses = statuses;
  });

  // Long enough to follow the beam down to where it leads.
  const FOLLOW_MS = 2500;

  let track: HTMLElement;
  let pointed = $state.raw<{
    iso: string;
    essay: boolean;
    beams: string[];
  } | null>(null);
  let following: ReturnType<typeof setTimeout> | undefined;

  const marksOn = (iso: string) => [
    ...track.querySelectorAll<HTMLElement>(`[data-mark="${iso}"]`),
  ];

  const stopPointing = () => {
    clearTimeout(following);
    following = undefined;
    pointed = null;
  };
  onDestroy(() => clearTimeout(following));

  const pointTo = ({ iso, essay, foot }: PointedDay) => {
    stopPointing();
    const { left, top } = track.getBoundingClientRect();
    const from = { ...foot, x: foot.x - left, y: foot.y - top };
    const beams = marksOn(iso).map((mark) => {
      const box = mark.getBoundingClientRect();
      // A crystal is tall enough for the beam to land on its tip.
      const landing = mark.dataset.dot === undefined ? 0 : box.height / 2;
      return drawBeam(from, {
        x: box.left + box.width / 2 - left,
        y: box.top + landing - top,
      });
    });
    pointed = { iso, essay, beams };
  };

  // The page scrolling away from under the mouse also counts as leaving.
  const leave = () => {
    if (following === undefined) stopPointing();
  };

  const follow = (iso: string) => {
    clearTimeout(following);
    following = setTimeout(stopPointing, FOLLOW_MS);
    marksOn(iso)[0]?.closest("li")?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "center",
    });
  };

  const onpointerdown = ({ target }: PointerEvent) => {
    if (!(target as Element).closest?.("[data-month-ticks]")) stopPointing();
  };

  const litCrystal =
    "scale-[1.14] brightness-115 drop-shadow-[0_0_14px_rgb(255_47_79/0.9)]";
</script>

{#snippet crystal(status: ReadingStatus)}
  <svg
    class="relative block h-full w-auto"
    viewBox="0 0 116.25 168.085"
    aria-hidden="true"
  >
    <use
      href={status === "read" ? "#timeline-crystal-checked" : "#timeline-crystal"}
    />
  </svg>
{/snippet}

{#snippet statusForScreenReaders(status: ReadingStatus)}
  {#if status !== "unread"}
    <span class="sr-only">· {status === "read" ? "Read" : "Opened"}</span>
  {/if}
{/snippet}

<svelte:window {onpointerdown} onresize={stopPointing} />

<section class="timeline relative isolate w-full [--color-check:var(--color-ink-strong)]" aria-label="Timeline">
  <div class={wash} aria-hidden="true"></div>
  <!-- In the page once for every essay and month to draw. It's sized to nothing because
       `display: none` would also turn off its gradients. -->
  <svg class="absolute size-0" aria-hidden="true">
    <defs>
      <g id="timeline-crystal"><CrystalLogo /></g>
      <g id="timeline-crystal-checked"><CrystalChecked /></g>
      <linearGradient
        id="month-arc"
        class="[--far:#9d7dff] [--mid:#d9c8ff] [--top:#fff] light:[--mid:#5b3fd0] light:[--top:#3b2f9a]"
      >
        <stop stop-color="var(--far)" stop-opacity="0" />
        <stop offset="0.2" stop-color="var(--far)" stop-opacity="0.4" />
        <stop offset="0.39" stop-color="var(--mid)" stop-opacity="0.85" />
        <stop offset="0.5" stop-color="var(--top)" />
        <stop offset="0.61" stop-color="var(--mid)" stop-opacity="0.85" />
        <stop offset="0.8" stop-color="var(--far)" stop-opacity="0.4" />
        <stop offset="1" stop-color="var(--far)" stop-opacity="0" />
      </linearGradient>
      <linearGradient
        id="month-arc-quiet"
        class="text-[#e6dcff] light:text-[#2f2674]"
      >
        <stop stop-color="currentColor" stop-opacity="0.25" />
        <stop offset="0.5" stop-color="currentColor" stop-opacity="0.72" />
        <stop offset="1" stop-color="currentColor" stop-opacity="0.25" />
      </linearGradient>
    </defs>
  </svg>
  <div class="relative" bind:this={track}>
    <TimelineAura bind:this={aura} />
    {#if pointed}
      {#key pointed}
        <svg
          class={[
            "pointer-events-none absolute inset-0 size-full overflow-visible",
            pointed.essay
              ? "[--beam:var(--color-crystal)] [--beam-glow:var(--color-crystal)]"
              : "[--beam:var(--color-ink-strong)] [--beam-glow:var(--color-violet)]",
          ]}
          fill="none"
          stroke-linecap="round"
          stroke-dasharray="1"
          aria-hidden="true"
          out:fade|global={{ duration: 150 }}
        >
          {#each pointed.beams as beam (beam)}
            <g class="*:animate-beam motion-reduce:*:animate-none">
              <path d={beam} pathLength="1" stroke="var(--beam-glow)" stroke-width="9" opacity="0.16" />
              <path d={beam} pathLength="1" stroke="var(--beam-glow)" stroke-width="3.5" opacity="0.35" />
              <path d={beam} pathLength="1" stroke="var(--beam)" stroke-width="1.4" opacity="0.8" />
            </g>
          {/each}
        </svg>
      {/key}
    {/if}
    <p
      class="relative mx-auto mt-0 mb-20 w-fit text-center leading-tight text-ink"
      data-writing
    >
      <span
        class="block font-display text-[clamp(3rem,2.2rem+3vw,4.5rem)] leading-none font-semibold tracking-[-0.045em] text-ink-strong tabular-nums"
        >{totalMinutes(entries)}
        <span class="text-[0.45em] font-normal tracking-[-0.02em]">min</span
        ></span
      >
      <span class="mt-2.5 block text-[0.95em]"
        >Total reading time for all writings</span
      >
      <!-- It takes its line from the space below, so nothing moves when it
           shows up. -->
      {#if readCount > 0}
        <span class="mt-1.5 -mb-[calc(1lh+0.375rem)] block text-[0.95em] tabular-nums"
          >{totalMinutes(unread)} min left · {readCount} of {entries.length} read</span
        >
      {/if}
    </p>
    {#each months as month (month.iso)}
      <MonthHeading
        {month}
        pointed={pointed?.iso}
        onpoint={pointTo}
        onleave={leave}
        onopen={follow}
      />
      <ol class="mx-auto my-0 max-w-[46rem] list-none p-0">
        {#each month.entries as entry (entry.href)}
          {@const status = statuses.get(entry.href)!}
          {@const isPointed = pointed?.iso === entry.iso}
          {#if entry.essay && !entry.essay.small}
            <li
              id={entry.anchor}
              class={[
                "essay relative m-0 flex scroll-mt-[25vh] flex-col items-center pt-20 pb-4 text-center",
                status !== "unread" && faded,
              ]}
            >
              <span
                class={[
                  "relative block h-24 transition-[scale,filter] duration-300 ease-settle max-[720px]:h-19",
                  isPointed && litCrystal,
                  status !== "read" && [glow, "before:-inset-x-19 before:-inset-y-14"],
                ]}
                data-crystal
                data-mark={entry.iso}
              >
                {@render crystal(status)}
              </span>
              <a
                class="group mt-3 block max-w-[34rem] rounded-2xl px-5 py-3.5 text-ink hover:text-ink"
                href={entry.href}
                data-writing
              >
                <span class="text-[0.8em] text-ink"
                  ><time datetime={entry.iso}>{entry.day}</time> · {entry.essay
                    .theme}
                  {@render statusForScreenReaders(status)}</span
                >
                <h3
                  class="mt-1 mb-2 font-display text-[clamp(1.45rem,1.2rem+1vw,1.9rem)] leading-[1.15] font-semibold tracking-[-0.025em] text-balance text-ink-strong transition-colors duration-200 group-hover:text-link-hover"
                >
                  {entry.title}
                </h3>
                <p class="m-0 text-[0.93em] leading-relaxed text-balance text-ink">
                  {entry.essay.subtitle}
                </p>
              </a>
            </li>
          {:else}
            {@const spot = spots.get(entry.href)!}
            <!-- The space left over is split either side of an entry, so it never
                 runs past the column's edges. It's positioned to sit over the
                 smoke, which is too, and kept clear of the smoke below an
                 essay. -->
            <li
              id={entry.anchor}
              class={[
                "relative m-0 grid scroll-mt-[25vh] [.essay+&]:mt-20",
                entry.essay
                  ? "mt-[calc(3rem+var(--space-above)*2rem)] grid-cols-[minmax(0,var(--before))_fit-content(88%)_minmax(0,var(--after))]"
                  : "mt-[calc(2rem+var(--space-above)*2.75rem)] grid-cols-[minmax(0,var(--before))_fit-content(82%)_minmax(0,var(--after))]",
                status !== "unread" && faded,
              ]}
              style:--before="{spot.across.toFixed(3)}fr"
              style:--after="{(1 - spot.across).toFixed(3)}fr"
              style:--space-above={spot.spaceAbove.toFixed(3)}
            >
              {#if entry.essay}
                <a
                  class="group col-start-2 flex max-w-[27rem] items-start gap-4 py-1 text-ink hover:text-ink"
                  href={entry.href}
                  data-writing
                >
                  <span
                    class={[
                      "relative mt-[0.15rem] block h-[2.6rem] flex-none transition-[scale,filter] duration-300 ease-settle",
                      isPointed && litCrystal,
                      status !== "read" && [glow, "before:-inset-x-[1.9rem] before:-inset-y-6"],
                    ]}
                    data-mark={entry.iso}
                  >
                    {@render crystal(status)}
                  </span>
                  <span>
                    <span class="block text-[0.8em] leading-normal"
                      ><time datetime={entry.iso}>{entry.day}</time> · {entry
                        .essay.theme}
                      {@render statusForScreenReaders(status)}</span
                    >
                    <h3
                      class="mt-0.5 mb-1 font-display text-xl leading-tight font-semibold tracking-tight text-balance text-ink-strong transition-colors duration-200 group-hover:text-link-hover"
                    >
                      {entry.title}
                    </h3>
                    <span class="block text-[0.9em] leading-normal text-pretty"
                      >{entry.essay.subtitle}</span
                    >
                  </span>
                </a>
              {:else}
                <a
                  class="group col-start-2 flex items-center gap-4 py-1 text-ink hover:text-link-hover"
                  href={entry.href}
                  data-writing
                >
                  <!-- A check takes up only the dot's space, so the title stays
                       in place. -->
                  <span
                    class={[
                      "size-1.75 flex-none rounded-full transition-[scale,box-shadow] duration-300 ease-settle",
                      isPointed &&
                        "scale-150 shadow-[0_0_0_5px_rgb(from_var(--color-violet)_r_g_b/0.28),0_0_26px_9px_rgb(from_var(--color-violet)_r_g_b/0.85)]",
                      status === "read" ? "grid place-content-center" : "bg-ink/85",
                    ]}
                    data-dot={status === "read" ? "check" : ""}
                    data-mark={entry.iso}
                    aria-hidden="true"
                  >
                    {#if status === "read"}
                      <svg
                        class="size-[15px]"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="var(--color-check)"
                        stroke-width="2.4"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d={CHECK_PATH} />
                      </svg>
                    {/if}
                  </span>
                  <span>
                    <span class="block text-[0.8em] leading-normal"
                      ><time datetime={entry.iso}>{entry.day}</time>
                      {@render statusForScreenReaders(status)}</span
                    >
                    <span
                      class="block leading-snug text-balance wrap-anywhere underline decoration-transparent decoration-1 underline-offset-4 transition-colors group-hover:decoration-current"
                      >{entry.title}</span
                    >
                  </span>
                </a>
              {/if}
            </li>
          {/if}
        {/each}
      </ol>
    {/each}
  </div>
</section>
