<script module lang="ts">
  import type { Mark } from "../timeline";

  let loading: Promise<Mark[]> | undefined;

  const loadWritings = () => {
    loading ??= fetch("/writings.json", { priority: "low" }).then((response) => {
      if (!response.ok) throw new Error(`writings.json: ${response.status}`);
      return response.json();
    });
    // So that the next article can try again.
    loading.catch(() => (loading = undefined));
    return loading;
  };

  let pathUnderSun: string | undefined;
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { getArticle } from "../article-context";
  import { shortDate } from "../dates";
  import { focusAt, layOut, lengthOf, monthStarts } from "../horizon";
  import { readingHistory } from "../reading-history";
  import { minutesToRead } from "../reading-time";
  import { theme } from "../theme.svelte.ts";
  import { AuroraHorizon, HEIGHT, OVERFLOW } from "./effects/aurora-horizon.ts";
  import { EVERY_FRAME, onFrame } from "./effects/frame-clock.ts";
  import { clamp } from "#lib/math.ts";
  import { whileOnScreen } from "#lib/on-screen.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import ReadingMark from "./ReadingMark.svelte";

  let {
    highlighted = null,
  }: {
    highlighted?: string | null;
  } = $props();

  const LENS_SETTLE_SECONDS = 0.12;
  const LENS_FOLLOW_SECONDS = 0.04;
  const SUN_SETTLE_SECONDS = 0.32;
  const MAX_SIDE_OVERFLOW = 100;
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
    clamp((screenWidth - width) / 2, 0, MAX_SIDE_OVERFLOW),
  );

  // Many visitors never get this far down, so nothing is loaded until
  // they're close.
  onMount(() => {
    if (!root) return;
    const stop = whileOnScreen(
      root,
      () => {
        stop();
        loadWritings().then(
          (loaded) => (writings = loaded),
          () => (failed = true),
        );
      },
      { rootMargin: "1000px 0px" },
    );
    return stop;
  });

  let lookingAt = $state<number | null>(null);
  let lookingWith = $state<"mouse" | "touch" | "keys">("mouse");
  let press: { x: number; sliding: boolean } | null = null;
  let root = $state<HTMLElement>();

  $effect(() => {
    void path;
    lookingAt = null;
    press = null;
  });

  const pointed = $derived(
    lookingAt !== null
      ? Math.floor(lookingAt)
      : highlighted === null
        ? -1
        : writings.findIndex(({ href }) => href === highlighted),
  );
  const shown = $derived(writings[pointed === -1 ? current : pointed]);
  const shownStatus = $derived(
    shown ? readingHistory.status(shown.href) : "unread",
  );
  const shownStatusText = $derived.by(() => {
    if (shownStatus === "unread") return "Unread";
    if (shownStatus === "viewed") return "Opened";
    return `Read ${shortDate(readingHistory.readAt(shown.href)!)}`;
  });
  const lensGoal = $derived(lookingAt ?? (pointed === -1 ? current : pointed) + 0.5);

  type StripEvent = PointerEvent & { currentTarget: HTMLElement };

  const lookAt = (event: StripEvent) => {
    const { left } = event.currentTarget.getBoundingClientRect();
    lookingAt = focusAt(writings.length, width, event.clientX - left);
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

  // The lines are too close together to trust a tap, so what a finger looked at
  // stays, to be opened from its title.
  const onpointerup = (event: StripEvent) => {
    if (press && event.isPrimary) lookAt(event);
    press = null;
  };

  const onpointerleave = (event: PointerEvent) => {
    if (event.pointerType !== "touch") lookingAt = null;
  };

  const onclick = (event: MouseEvent) => {
    if (lookingWith === "touch" || pointed === -1 || pointed === current) {
      event.preventDefault();
    }
  };

  const onkeydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    lookingWith = "keys";
    if (event.key === "Escape") lookingAt = null;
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
    lookingAt = to + 0.5;
  };

  const onblur = () => {
    if (lookingWith === "keys") lookingAt = null;
  };

  const onpointerdownanywhere = ({ target }: PointerEvent) => {
    if (lookingWith === "touch" && !root?.contains(target as Node)) {
      lookingAt = null;
    }
  };

  let needsRedraw = true;
  $effect(() => {
    void [lines, months, current, lensGoal, pointed, width, overflow, theme.current];
    needsRedraw = true;
  });

  let lensAt: number | undefined;
  let sunAt: number | undefined;

  $effect(() => {
    if (!canvas) return;
    const horizon = AuroraHorizon.open(canvas);
    if (!horizon) return;
    const reducedMotion = prefersReducedMotion();
    let moving = false;
    let wellInView = false;
    let last = 0;

    const render = (now: number) => {
      if (!theme.current || width === 0 || current === -1) return;
      if (reducedMotion && !needsRedraw) return;
      // Setting off isn't a jump over the time it was resting.
      const elapsed = moving ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
      last = now;
      needsRedraw = false;

      if (sunAt === undefined) {
        const from = writings.findIndex(({ href }) => href === pathUnderSun);
        sunAt = from === -1 ? current : from;
        lensAt = sunAt + 0.5;
      }
      const approach = (at: number, goal: number, settleSeconds: number) => {
        if (reducedMotion || Math.abs(goal - at) < 0.004) return goal;
        return goal + (at - goal) * Math.exp(-elapsed / settleSeconds);
      };
      if (wellInView || lookingAt !== null) {
        sunAt = approach(sunAt, current, SUN_SETTLE_SECONDS);
        pathUnderSun = path;
        lensAt = approach(
          lensAt ?? lensGoal,
          lensGoal,
          lookingAt !== null && lookingWith !== "keys"
            ? LENS_FOLLOW_SECONDS
            : LENS_SETTLE_SECONDS,
        );
      }
      moving = wellInView && (sunAt !== current || lensAt !== lensGoal);

      const lens = layOut(writings.length, width, lensAt ?? lensGoal);
      const left = Math.floor(sunAt);
      const right = Math.min(left + 1, writings.length - 1);
      horizon.draw({
        width,
        overflow,
        day: theme.current === "light",
        seconds: reducedMotion ? 0 : now / 1000,
        lines,
        months,
        lens,
        sunX:
          lens.across[left] +
          (lens.across[right] - lens.across[left]) * (sunAt - left),
        currentIndex: current,
        pointedIndex: pointed,
      });
      revealed = true;
    };

    const stop = whileOnScreen(
      canvas,
      ({ intersectionRatio }) => {
        if (intersectionRatio >= 0.5) wellInView = true;
        // The aurora drifts by less than a pixel in a fifth of a second.
        return onFrame(render, () => (needsRedraw || moving ? EVERY_FRAME : 4));
      },
      { threshold: [0, 0.5] },
    );
    // The labels are drawn, so they don't change by themselves once their
    // font arrives.
    const relabel = () => (needsRedraw = true);
    document.fonts.addEventListener("loadingdone", relabel);

    return () => {
      stop();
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
          aria-label="Timeline of everything written: {shown.title}, {shown.date}, {shownStatusText}"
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
    <!-- Its height is kept, so nothing moves as titles come and go. -->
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
          <span class="flex max-w-full min-w-0 items-baseline gap-2.5">
            <ReadingMark status={shownStatus} essay={shown.essay} />
            <span
              class={[
                "min-w-0 truncate font-medium text-ink-strong underline-offset-4",
                lookingWith === "touch" && "underline decoration-1",
              ]}>{shown.title}</span
            >
          </span>
          <span class="shrink-0"
            >{shown.date} · {minutesToRead(shown.words)} min · {shownStatusText}</span
          >
        </a>
      {:else if shown}
        <span
          >{shown.date} · {writings.length - current} of {writings.length}{#if shownStatus === "read"}{" "}·
            {shownStatusText}{/if}</span
        >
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
