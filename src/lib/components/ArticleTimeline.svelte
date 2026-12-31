<!--
  @component
  Everything written on the site, newest first, as lines along a planet's
  horizon, with the sun rising at the open article. Longer ones are taller,
  essays are red, and ones the visitor has opened are fainter.

  Pointing at a line moves the lens there and shows its title below, and
  clicking opens it. With a finger, tapping or sliding along the lines only
  looks, and tapping the title opens it, since the lines are too close
  together to trust a tap. The left and right arrow keys look at the next
  one over, and Enter opens it.

  The lines are one link, to whichever writing is being looked at, so the
  browser's own ways to open a link all work.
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
  import { focusAt, layOut, lengthOf, monthStarts } from "../horizon";
  import { readingHistory } from "../reading-history";
  import { minutesToRead } from "../reading-time";
  import { theme } from "../theme.svelte.ts";
  import {
    createAuroraHorizon,
    HEIGHT,
    OVERFLOW,
    type AuroraHorizon,
  } from "./effects/aurora-horizon.ts";
  import { onFrame } from "./effects/frame-clock.ts";
  import { clamp } from "#lib/math.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";

  let {
    highlighted = null,
  }: {
    /** The address of a writing to look at while nothing else is. */
    highlighted?: string | null;
  } = $props();

  // How long the lens and the sun take to cover most of the way to where
  // they're going, in seconds.
  const LENS_SETTLES = 0.12;
  const LENS_FOLLOWS = 0.04;
  const SUN_SETTLES = 0.32;
  // The farthest the glow reaches to either side, if the screen has room.
  const SIDE_OVERFLOW = 100;
  // How far a finger moves before a tap becomes a slide.
  const SLIDE_DISTANCE = 6;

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
    clamp((screenWidth - width) / 2, 0, SIDE_OVERFLOW),
  );

  // Many visitors never get this far down, so nothing is loaded until
  // they're close.
  onMount(() => {
    if (!root) return;
    const approaching = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        approaching.disconnect();
        load().then(
          (loaded) => (writings = loaded),
          () => (failed = true),
        );
      },
      { rootMargin: "1000px 0px" },
    );
    approaching.observe(root);
    return () => approaching.disconnect();
  });

  // Where the visitor is looking, in lines from the left, or null when they
  // aren't, and what they're looking with.
  let look = $state<number | null>(null);
  let lookingWith = $state<"mouse" | "touch" | "keys">("mouse");
  let press: { x: number; sliding: boolean } | null = null;
  let root = $state<HTMLElement>();

  // Moving to another article starts over.
  $effect(() => {
    void path;
    look = null;
    press = null;
  });

  const pointed = $derived(
    look !== null
      ? Math.floor(look)
      : highlighted === null
        ? -1
        : writings.findIndex(({ href }) => href === highlighted),
  );
  const shown = $derived(writings[pointed === -1 ? current : pointed]);
  /** Where the lens belongs. */
  const goal = $derived(look ?? (pointed === -1 ? current : pointed) + 0.5);

  type StripEvent = PointerEvent & { currentTarget: HTMLElement };

  const lookAt = (event: StripEvent) => {
    const { left } = event.currentTarget.getBoundingClientRect();
    look = focusAt(writings.length, width, event.clientX - left);
  };

  const onpointerdown = (event: StripEvent) => {
    if (!event.isPrimary) return;
    lookingWith = event.pointerType === "touch" ? "touch" : "mouse";
    // A finger may only be starting to scroll.
    if (lookingWith === "touch") press = { x: event.clientX, sliding: false };
    else lookAt(event);
  };

  const onpointermove = (event: StripEvent) => {
    if (!event.isPrimary) return;
    if (event.pointerType !== "touch") {
      lookingWith = "mouse";
      lookAt(event);
      return;
    }
    if (!press) return;
    press.sliding ||= Math.abs(event.clientX - press.x) > SLIDE_DISTANCE;
    if (press.sliding) lookAt(event);
  };

  // What a finger looked at stays, to be opened from its title.
  const onpointerup = (event: StripEvent) => {
    if (press && event.isPrimary) lookAt(event);
    press = null;
  };

  const onpointerleave = (event: PointerEvent) => {
    if (event.pointerType !== "touch") look = null;
  };

  const onclick = (event: MouseEvent) => {
    if (lookingWith === "touch" || pointed === -1 || pointed === current) {
      event.preventDefault();
    }
  };

  const onkeydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    lookingWith = "keys";
    if (event.key === "Escape") look = null;
    const from = pointed === -1 ? current : pointed;
    const last = writings.length - 1;
    const to = {
      ArrowLeft: Math.max(0, from - 1),
      ArrowRight: Math.min(last, from + 1),
      Home: 0,
      End: last,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    look = to + 0.5;
  };

  const onblur = () => {
    if (lookingWith === "keys") look = null;
  };

  /** Stops looking once a finger taps somewhere else. */
  const onpointerdownanywhere = ({ target }: PointerEvent) => {
    if (lookingWith === "touch" && !root?.contains(target as Node)) look = null;
  };

  // What's drawn follows these. It's redrawn on the next frame after one
  // changes, even while holding still for reduced motion.
  let stale = true;
  $effect(() => {
    void [lines, months, current, goal, pointed, width, overflow, theme.current];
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
    const reducedMotion = prefersReducedMotion();
    let moving = false;
    // Whether it's been far enough into view to see the sun set off.
    let seen = false;
    let last = 0;

    const render = (now: number) => {
      if (!theme.current || width === 0 || current === -1) return;
      if (reducedMotion && !stale) return;
      // Slow frames move it just as far, but setting off isn't a jump over
      // the time it was resting.
      const elapsed = moving ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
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
      if (seen || look !== null) {
        sun = approach(sun, current, SUN_SETTLES);
        sunWasOver = path;
        focus = approach(
          focus ?? goal,
          goal,
          look !== null && lookingWith !== "keys" ? LENS_FOLLOWS : LENS_SETTLES,
        );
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
        pointed,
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
        // The aurora drifts by less than a pixel in a fifth of a second.
        stop = onFrame(render, () => (stale || moving ? 0 : 4));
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

<svelte:window
  bind:innerWidth={screenWidth}
  onpointerdown={onpointerdownanywhere}
/>

{#if !failed}
  <div class="relative mx-auto mt-5 w-full max-w-[42rem]" bind:this={root}>
    <div class="relative" style:height="{HEIGHT}px" bind:clientWidth={width}>
      {#if shown}
        <canvas
          bind:this={canvas}
          class="pointer-events-none absolute max-w-none transition-opacity duration-700 ease-out motion-reduce:transition-none"
          class:opacity-0={!revealed}
          style:inset="{-OVERFLOW}px {-overflow}px"
          style:width="{width + overflow * 2}px"
          style:height="{HEIGHT + OVERFLOW * 2}px"
          aria-hidden="true"
        ></canvas>
        <a
          class="strip absolute inset-0 touch-pan-y rounded-lg select-none"
          href={shown.href}
          draggable="false"
          aria-label="Timeline of everything written: {shown.title}, {shown.date}"
          aria-describedby="article-timeline-keys"
          {onpointerdown}
          {onpointermove}
          {onpointerup}
          onpointercancel={() => (press = null)}
          {onpointerleave}
          {onclick}
          {onkeydown}
          {onblur}
        ></a>
        <span id="article-timeline-keys" class="sr-only"
          >The left and right arrow keys choose another.</span
        >
      {/if}
    </div>
    <!-- Its height is kept, so nothing moves as titles come and go. On
         phones, a title has a line to itself. -->
    <div
      class="mt-1.5 flex h-8 justify-center text-[0.95rem] leading-6 text-ink-muted tabular-nums max-[540px]:h-14"
      aria-live={lookingWith === "keys" ? "polite" : "off"}
    >
      {#if shown && pointed !== -1 && pointed !== current}
        <a
          class="flex max-w-full items-baseline gap-2.5 font-normal text-ink-muted hover:text-ink-muted max-[540px]:flex-col max-[540px]:items-center max-[540px]:gap-0"
          href={shown.href}
          tabindex="-1"
        >
          <span
            class={[
              "max-w-full min-w-0 truncate font-medium text-ink-strong underline-offset-4",
              lookingWith === "touch" && "underline decoration-1",
            ]}>{shown.title}</span
          >
          <span class="shrink-0"
            >{shown.date} · {minutesToRead(shown.words)} min{#if readingHistory.status(shown.href) === "read"}{" "}·
              Read{/if}</span
          >
        </a>
      {:else if shown}
        <span>{shown.date} · {writings.length - current} of {writings.length}</span>
      {/if}
    </div>
  </div>
{/if}

<style>
  .strip {
    -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none;
  }
</style>
