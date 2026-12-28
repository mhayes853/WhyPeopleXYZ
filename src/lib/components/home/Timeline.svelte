<!--
  @component
  Everything written on the site, newest first, down a straight column of
  smoke. Global notes are scattered across it at random, though always in
  the same places, and so are the smaller essays, each with a little red
  crystal. The other essays sit in the middle, with a big one.

  What the visitor has opened is quieter, and what they've read also has a
  check, in place of a note's dot or within an essay's crystal. That's
  known once the page has started.

  The positions are all CSS, so the page is laid out the same before its
  script runs; `TimelineAura` then measures where the entries landed and
  draws the smoke behind them, and lights them up as they're scrolled past.

  It's many screens tall with well over a hundred entries, so it avoids
  anything the browser would have to composite or mask over its whole
  height, or keep a layer for in every entry: that's what makes scrolling
  stutter.
-->
<script lang="ts">
  import CrystalLogo from "#lib/components/CrystalLogo.svelte";
  import CrystalChecked from "#lib/components/CrystalChecked.svelte";
  import { CHECK_PATH } from "#lib/components/check-path.ts";
  import TimelineAura from "#lib/components/effects/TimelineAura.svelte";
  import { readingHistory, type ReadingStatus } from "#lib/reading-history.ts";
  import { minutesToRead } from "#lib/reading-time.ts";
  import { scatter } from "#lib/scatter.ts";
  import type { TimelineMonth } from "#lib/timeline.ts";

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
  /** How long some of the writings take to read together. */
  const minutesFor = (writings: { words: number }[]) =>
    minutesToRead(writings.reduce((sum, { words }) => sum + words, 0));

  // The smoke and halos follow what the entries look like. They're already
  // measured as the page starts, so only later changes count.
  let aura: TimelineAura;
  let measured: typeof statuses | undefined;
  $effect(() => {
    if (measured && measured !== statuses) aura.remeasure();
    measured = statuses;
  });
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

<!-- What the color and the mark show, for screen readers. -->
{#snippet note(status: ReadingStatus)}
  {#if status !== "unread"}
    <span class="sr-only">· {status === "read" ? "Read" : "Opened"}</span>
  {/if}
{/snippet}

<section class="timeline relative isolate w-full" aria-label="Timeline">
  <div class="wash" aria-hidden="true"></div>
  <!-- The site's crystal, in the page once for every essay to draw. It's
       sized to nothing instead of `display: none`, which would also turn off
       its gradients. -->
  <svg class="absolute size-0" aria-hidden="true">
    <defs>
      <g id="timeline-crystal"><CrystalLogo /></g>
      <g id="timeline-crystal-checked"><CrystalChecked /></g>
    </defs>
  </svg>
  <div class="relative">
    <TimelineAura bind:this={aura} />
    <p
      class="relative mx-auto mt-0 mb-20 w-fit text-center leading-tight text-ink"
      data-writing
    >
      <span
        class="block font-display text-[clamp(3rem,2.2rem+3vw,4.5rem)] leading-none font-semibold tracking-[-0.045em] text-ink-strong tabular-nums"
        >{minutesFor(entries)}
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
          >{minutesFor(unread)} min left · {readCount} of {entries.length} read</span
        >
      {/if}
    </p>
    {#each months as month (month.iso)}
      <h2
        class="month relative font-display text-2xl leading-tight font-semibold tracking-tight text-ink-strong"
        data-writing
      >
        {month.name}
        <span class="ml-1 text-[0.7em] font-normal text-ink-muted"
          >{month.year}</span
        >
      </h2>
      <ol class="mx-auto my-0 max-w-[46rem] list-none p-0">
        {#each month.entries as entry (entry.href)}
          {@const status = statuses.get(entry.href)!}
          {#if entry.essay && !entry.essay.small}
            <li
              id={entry.anchor}
              class={[
                "essay relative m-0 flex flex-col items-center text-center",
                status !== "unread" && "opened",
                status === "read" && "read",
              ]}
            >
              <span class="core" data-crystal>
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
                  {@render note(status)}</span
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
            <li
              id={entry.anchor}
              class={[
                "scattered",
                entry.essay && "small-essay",
                status !== "unread" && "opened",
                status === "read" && "read",
              ]}
              style:--before="{spot.across.toFixed(3)}fr"
              style:--after="{(1 - spot.across).toFixed(3)}fr"
              style:--above={spot.above.toFixed(3)}
            >
              {#if entry.essay}
                <a
                  class="group col-start-2 flex max-w-[27rem] items-start gap-4 py-1 text-ink hover:text-ink"
                  href={entry.href}
                  data-writing
                >
                  <span class="small-core">
                    {@render crystal(status)}
                  </span>
                  <span>
                    <span class="block text-[0.8em] leading-normal"
                      ><time datetime={entry.iso}>{entry.day}</time> · {entry
                        .essay.theme}
                      {@render note(status)}</span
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
                  <span
                    class="mote"
                    data-dot={status === "read" ? "check" : ""}
                    aria-hidden="true"
                  >
                    {#if status === "read"}
                      <svg class="check" viewBox="0 0 16 16">
                        <path d={CHECK_PATH} />
                      </svg>
                    {/if}
                  </span>
                  <span>
                    <span class="block text-[0.8em] leading-normal"
                      ><time datetime={entry.iso}>{entry.day}</time>
                      {@render note(status)}</span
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

<style>
  /* Darkens whatever the scene puts behind the timeline at night, like the
     backing of the lists after it (`HomeList.svelte`), and as far to the
     sides. That one is masked to fade out at its edges, but a mask this
     tall is slow to scroll. Here the sides fade in the color itself, and
     only the short caps at the top and bottom are masked. */
  .wash {
    --gutter: calc(1.5rem + max(0px, (100vw - 64rem) / 2));
    --bleed: var(--gutter);
    --cap: 12rem;
    --dark: rgb(from var(--color-bg) r g b / 0.45);
    position: absolute;
    inset: 6rem calc(-1 * var(--bleed));
    z-index: -1;
    pointer-events: none;
    background: var(--dark);
  }

  .wash::before,
  .wash::after {
    content: "";
    position: absolute;
    inset-inline: 0;
    height: var(--cap);
    background: inherit;
    --fade:
      transparent, rgb(0 0 0 / 0.1) 20%, rgb(0 0 0 / 0.33) 40%,
      rgb(0 0 0 / 0.67) 60%, rgb(0 0 0 / 0.9) 80%, #000;
  }

  .wash::before {
    bottom: 100%;
    mask-image: linear-gradient(180deg, var(--fade));
  }

  .wash::after {
    top: 100%;
    mask-image: linear-gradient(0deg, var(--fade));
  }

  @media (max-width: 720px) {
    .wash {
      --gutter: 1.25rem;
    }
  }

  @media (min-width: 1280px) {
    .wash {
      /* Short of the edge, so a scrollbar counted in 100vw can't push it
         past the page. */
      --bleed: calc(var(--gutter) - 1rem);
      background: linear-gradient(
        90deg,
        transparent,
        rgb(from var(--color-bg) r g b / 0.045) calc(var(--bleed) * 0.2),
        rgb(from var(--color-bg) r g b / 0.15) calc(var(--bleed) * 0.4),
        rgb(from var(--color-bg) r g b / 0.3) calc(var(--bleed) * 0.6),
        rgb(from var(--color-bg) r g b / 0.405) calc(var(--bleed) * 0.8),
        var(--dark) var(--bleed),
        var(--dark) calc(100% - var(--bleed)),
        rgb(from var(--color-bg) r g b / 0.405) calc(100% - var(--bleed) * 0.8),
        rgb(from var(--color-bg) r g b / 0.3) calc(100% - var(--bleed) * 0.6),
        rgb(from var(--color-bg) r g b / 0.15) calc(100% - var(--bleed) * 0.4),
        rgb(from var(--color-bg) r g b / 0.045) calc(100% - var(--bleed) * 0.2),
        transparent
      );
    }
  }

  :global([data-theme="light"]) .wash {
    display: none;
  }

  .month {
    width: fit-content;
    margin: 5.5rem auto 0;
  }

  .month:first-of-type {
    margin-top: 0;
  }

  /* An entry takes only the width it needs, and the space left over is split
     either side of it, so it never runs past the column's edges. It's
     positioned to sit over the smoke, which is too. */
  .scattered {
    position: relative;
    display: grid;
    grid-template-columns:
      minmax(0, var(--before))
      fit-content(82%)
      minmax(0, var(--after));
    margin: calc(2rem + var(--above) * 2.75rem) 0 0;
  }

  .small-essay {
    grid-template-columns:
      minmax(0, var(--before))
      fit-content(88%)
      minmax(0, var(--after));
    margin-top: calc(3rem + var(--above) * 2rem);
  }

  .essay {
    padding-block: 5rem 1rem;
  }

  /* A link to an entry brings it a little way down the screen, with what's
     around it in view. */
  li {
    scroll-margin-top: 25vh;
  }

  /* Clear of the smoke below an essay. */
  .essay + .scattered {
    margin-top: 5rem;
  }

  .timeline {
    --color-check: var(--color-ink-strong);
  }

  /* `TimelineAura` draws the halo around it. */
  .mote {
    flex: none;
    width: 0.4375rem;
    height: 0.4375rem;
    border-radius: 50%;
    background: rgb(from var(--color-ink) r g b / 0.85);
  }

  .core,
  .small-core {
    position: relative;
    display: block;
    height: 6rem;
  }

  .small-core {
    flex: none;
    height: 2.6rem;
    margin-top: 0.15rem;
  }

  .core::before,
  .small-core::before {
    content: "";
    position: absolute;
    inset: -3.5rem -4.75rem;
    background: radial-gradient(
      closest-side,
      rgb(255 47 79 / 0.36),
      rgb(255 47 79 / 0.13) 45%,
      transparent
    );
  }

  .small-core::before {
    inset: -1.5rem -1.9rem;
  }

  /* Everything in an entry takes its color from these. */
  .opened {
    --color-ink: var(--color-ink-read);
    --color-ink-strong: var(--color-ink-read);
  }

  /* The check takes up only the dot's space, so the title stays in place. */
  .read .mote {
    display: grid;
    place-content: center;
    background: none;
  }

  /* Not faded like the rest, so it stands out from its halo. */
  .check {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: var(--color-check);
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .read .core::before,
  .read .small-core::before {
    display: none;
  }

  @media (max-width: 720px) {
    .core {
      height: 4.75rem;
    }
  }
</style>
