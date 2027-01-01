<script lang="ts">
  import {
    minutesLeft,
    readingProgress,
    readingSections,
    shareRead,
    visibleBottom,
    type ReadingSection,
  } from "../reading-time";
  import { clamp } from "#lib/math.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";

  let { minutes }: { minutes: number } = $props();

  const HEADING_GAP = 24;
  const SLIDE_CANCEL_DISTANCE = 120;
  const SLIDE_DISTANCE = 6;
  const LINGER_MS = 1500;

  let progress = $state(0);
  let scrollAtEnd = $state(0);
  let sections = $state.raw<ReadingSection[]>([]);

  let previewedPoint = $state<number | null>(null);
  let touching = $state(false);
  let press: { x: number; sliding: boolean } | null = null;
  let lingering: ReturnType<typeof setTimeout> | undefined;

  let width = $state(0);
  let labelWidth = $state(0);

  const sectionAt = (point: number) =>
    sections.findLast((section) => point >= section.start) ?? sections[0];
  const shown = $derived(previewedPoint ?? progress);
  const section = $derived(sectionAt(shown));
  const left = $derived(minutesLeft(minutes, shown));

  const labelXInsideScreen = $derived.by(() => {
    const inset = labelWidth / 2 + 8;
    return clamp(shown * width, inset, width - inset);
  });

  $effect(() => {
    const article = document.querySelector("article");
    if (!article) return;
    const viewport = window.visualViewport;

    const update = () => {
      const articleBottom = article.getBoundingClientRect().bottom;
      const viewportBottom = visibleBottom();
      progress = readingProgress(window.scrollY, articleBottom, viewportBottom);
      scrollAtEnd = window.scrollY + articleBottom - viewportBottom;
    };

    const measure = () => {
      update();
      const headings = [...article.querySelectorAll("h2")].map((heading) => ({
        name: heading.textContent.trim().replace(/\s+/g, " "),
        // A heading right under the title covers the page from its start.
        top: heading.previousElementSibling?.matches(".article-reading-time")
          ? 0
          : window.scrollY + heading.getBoundingClientRect().top - HEADING_GAP,
      }));
      sections = readingSections(headings, scrollAtEnd);
    };

    // Images and fonts can move the text without a scroll event.
    const observer = new ResizeObserver(measure);
    observer.observe(article);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", measure);
    viewport?.addEventListener("resize", measure);
    measure();
    return () => {
      clearTimeout(lingering);
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", measure);
      viewport?.removeEventListener("resize", measure);
    };
  });

  const lookAt = (point: number | null) => {
    clearTimeout(lingering);
    previewedPoint = point;
  };

  const linger = () => {
    clearTimeout(lingering);
    lingering = setTimeout(() => (previewedPoint = null), LINGER_MS);
  };

  const goTo = (point: number) =>
    window.scrollTo({
      top: point * scrollAtEnd,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });

  const pointAt = (event: PointerEvent) =>
    clamp(event.clientX / width);

  const onpointerdown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) return;
    touching = event.pointerType === "touch";
    press = { x: event.clientX, sliding: false };
    lookAt(touching ? progress : pointAt(event));
  };

  const onpointermove = (event: PointerEvent) => {
    if (!event.isPrimary) return;
    if (event.pointerType !== "touch") {
      touching = false;
      lookAt(pointAt(event));
      return;
    }
    if (!press) return;
    press.sliding ||= Math.abs(event.clientX - press.x) > SLIDE_DISTANCE;
    if (press.sliding) {
      lookAt(event.clientY > SLIDE_CANCEL_DISTANCE ? null : pointAt(event));
    }
  };

  const onpointerup = (event: PointerEvent) => {
    if (!press || !event.isPrimary) return;
    const { sliding } = press;
    press = null;
    if (previewedPoint !== null && (sliding || !touching)) goTo(previewedPoint);
    if (touching) linger();
  };

  // The browser takes over the touch once it turns into a scroll.
  const onpointercancel = () => {
    press = null;
    lookAt(null);
  };

  const onpointerleave = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    press = null;
    lookAt(null);
  };

  // Up and down are left to scroll the page as usual.
  const onkeydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const minute = 1 / Math.max(1, minutes);
    const point = {
      ArrowLeft: shown - minute,
      ArrowRight: shown + minute,
      Home: 0,
      End: 1,
    }[event.key];
    if (point === undefined) return;
    event.preventDefault();
    touching = false;
    lookAt(clamp(point));
    goTo(shown);
    linger();
  };
</script>

<div
  class="reading-bar fixed inset-x-0 top-0 z-20 h-5 cursor-pointer touch-pan-y select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] focus-visible:-outline-offset-2 pointer-coarse:h-7"
  hidden={scrollAtEnd < 1}
  bind:clientWidth={width}
  role="slider"
  tabindex="0"
  aria-label="Reading progress"
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(shown * 100)}
  aria-valuetext={section?.name ? `${left}, ${section.name}` : left}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  {onpointercancel}
  {onpointerleave}
  {onkeydown}
>
  <div
    class={[
      "absolute inset-x-0 top-0 transition-[height] duration-160 ease-out [--fill:#f18e9e] motion-reduce:transition-none light:[--fill:#bd415c]",
      previewedPoint === null ? "h-[3px]" : "h-1.5",
    ]}
    aria-hidden="true"
  >
    {#each sections as part}
      <!-- With only one part, there's no section to single out. -->
      <span
        class={[
          "absolute top-0 h-full min-w-0.5 overflow-hidden bg-ink/15 transition-[height] duration-160 ease-out not-last:mr-[3px] motion-reduce:transition-none",
          previewedPoint !== null &&
            part === section &&
            "not-only:h-2.5 not-only:rounded-b-[3px]",
        ]}
        style:left="{part.start * 100}%"
        style:right="{(1 - part.end) * 100}%"
      >
        {#if previewedPoint !== null}
          <span
            class="absolute inset-y-0 left-0 bg-(--fill) opacity-40"
            style:width="{shareRead(part, previewedPoint) * 100}%"
          ></span>
        {/if}
        <span
          class="absolute inset-y-0 left-0 bg-(--fill)"
          style:width="{shareRead(part, progress) * 100}%"
        ></span>
      </span>
    {/each}
  </div>
  <!-- Dense enough to read over the text it covers, and clear of the finger. -->
  <div
    class={[
      "glass-capsule pointer-events-none absolute left-0 w-max max-w-52 rounded-xl px-3 py-1.5 text-center font-sans text-sm leading-snug font-[550] text-ink-strong tabular-nums transition-opacity duration-140 ease-out [--glass-tint:rgb(22_27_48/0.82)] motion-reduce:transition-none light:[--glass-tint:rgb(240_244_251/0.82)]",
      touching ? "top-14" : "top-8",
      previewedPoint === null && "opacity-0",
    ]}
    style:translate="calc({labelXInsideScreen}px - 50%)"
    bind:offsetWidth={labelWidth}
    aria-hidden="true"
  >
    {left}
    {#if section?.name}
      <span class="block text-xs font-normal text-balance text-ink-muted"
        >{section.name}</span
      >
    {/if}
  </div>
</div>
