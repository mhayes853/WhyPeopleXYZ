<!--
  @component
  Everything written on the site, newest first, as lines along a planet's
  horizon, with the sun rising at the open article. Longer ones are taller,
  essays are red, and ones the visitor has opened are fainter.
-->
<script module lang="ts">
  import type { Mark } from "../timeline";

  let list: Promise<Mark[]> | undefined;

  /** Loads what's been written, once for all of the articles visited. */
  const load = () => {
    list ??= fetch("/writings.json", { priority: "low" }).then((response) => {
      if (!response.ok) throw new Error(`writings.json: ${response.status}`);
      return response.json();
    });
    // So that the next article can try again.
    list.catch(() => (list = undefined));
    return list;
  };

  // The article the sun was last over. It travels from there to the next.
  let sunWasOver: string | undefined;
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { getArticle } from "../article-context";
  import { layOut, lengthOf, monthStarts } from "../horizon";
  import { readingHistory } from "../reading-history";
  import { theme } from "../theme.svelte.ts";
  import {
    createAuroraHorizon,
    HEIGHT,
    OVERFLOW,
    type AuroraHorizon,
  } from "./effects/aurora-horizon.ts";
  import { onFrame } from "./effects/frame-clock.ts";

  // How long the lens and the sun take to cover most of the way to where
  // they're going, in seconds.
  const LENS_SETTLES = 0.12;
  const SUN_SETTLES = 0.32;
  // The farthest the glow reaches to either side, if the screen has room.
  const SIDE_OVERFLOW = 100;

  const path = $derived(getArticle()?.path);

  let writings = $state.raw<Mark[]>([]);
  let failed = $state(false);
  let width = $state(0);
  let screenWidth = $state(0);
  let canvas = $state<HTMLCanvasElement>();
  let revealed = $state(false);

  const current = $derived(writings.findIndex(({ href }) => href === path));
  const months = $derived(monthStarts(writings));
  const lines = $derived(
    writings.map(({ href, words, essay }) => ({
      length: lengthOf(words),
      essay,
      opened: readingHistory.status(href) !== "unread",
    })),
  );
  const overflow = $derived(
    Math.max(0, Math.min(SIDE_OVERFLOW, (screenWidth - width) / 2)),
  );

  onMount(() => {
    load().then(
      (loaded) => (writings = loaded),
      () => (failed = true),
    );
  });

  // What's drawn follows these. It's redrawn on the next frame after one
  // changes, even while holding still for reduced motion.
  let stale = true;
  $effect(() => {
    void [lines, months, current, width, overflow, theme.current];
    stale = true;
  });

  // Where the lens and the sun are, on their way to where they belong. The
  // lens counts lines from the left, and the sun is over one or between two.
  let focus: number | undefined;
  let sun: number | undefined;

  $effect(() => {
    if (!canvas) return;
    const horizon: AuroraHorizon | null = createAuroraHorizon(canvas);
    if (!horizon) return;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let moving = false;
    // Whether it's been far enough into view to see the sun set off.
    let seen = false;
    let last = 0;

    const render = (now: number) => {
      if (!theme.current || width === 0 || current === -1) return;
      if (reducedMotion && !stale) return;
      const elapsed = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      stale = false;

      if (sun === undefined) {
        const from = writings.findIndex(({ href }) => href === sunWasOver);
        sun = from === -1 ? current : from;
        focus = sun + 0.5;
      }
      const approach = (at: number, goal: number, settles: number) => {
        if (reducedMotion || Math.abs(goal - at) < 0.004) return goal;
        return goal + (at - goal) * Math.exp(-elapsed / settles);
      };
      const goal = current + 0.5;
      if (seen) {
        sun = approach(sun, current, SUN_SETTLES);
        sunWasOver = path;
        focus = approach(focus ?? goal, goal, LENS_SETTLES);
      }
      moving = seen && (sun !== current || focus !== goal);

      const lens = layOut(writings.length, width, focus ?? goal);
      const left = Math.floor(sun);
      const right = Math.min(left + 1, writings.length - 1);
      horizon.draw({
        width,
        overflow,
        day: theme.current === "light",
        time: reducedMotion ? 0 : now / 1000,
        lines,
        months,
        lens,
        sun:
          lens.across[left] +
          (lens.across[right] - lens.across[left]) * (sun - left),
        current,
        pointed: -1,
      });
      revealed = true;
    };

    let stop = () => {};
    const visibility = new IntersectionObserver(
      ([entry]) => {
        stop();
        stop = () => {};
        if (!entry.isIntersecting) return;
        if (entry.intersectionRatio >= 0.5) seen = true;
        // The aurora drifts slowly, so 10 times a second is plenty.
        stop = onFrame(render, () => (stale || moving ? 0 : 2));
      },
      { threshold: [0, 0.5] },
    );
    visibility.observe(canvas);
    // The labels are drawn, so they don't change by themselves once their
    // font arrives.
    const relabel = () => (stale = true);
    document.fonts.addEventListener("loadingdone", relabel);

    return () => {
      stop();
      visibility.disconnect();
      document.fonts.removeEventListener("loadingdone", relabel);
    };
  });
</script>

<svelte:window bind:innerWidth={screenWidth} />

{#if !failed}
  <div class="relative mx-auto mt-5 w-full max-w-[42rem]">
    <div class="relative" style:height="{HEIGHT}px" bind:clientWidth={width}>
      {#if current !== -1}
        <canvas
          bind:this={canvas}
          class="pointer-events-none absolute max-w-none transition-opacity duration-700 ease-out motion-reduce:transition-none"
          class:opacity-0={!revealed}
          style:inset="{-OVERFLOW}px {-overflow}px"
          style:width="{width + overflow * 2}px"
          style:height="{HEIGHT + OVERFLOW * 2}px"
          aria-hidden="true"
        ></canvas>
      {/if}
    </div>
  </div>
{/if}
