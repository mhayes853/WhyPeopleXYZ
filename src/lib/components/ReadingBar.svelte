<!--
  @component
  A thin line across the top of the screen that fills as the page's
  article is read, split where its sections begin. Pointing at the line
  shows how much reading is left from that point, and clicking goes there.
  With a finger, a tap shows what's left from here, and sliding along the
  top looks ahead: lifting goes there, and pulling away from the line
  cancels. The left and right arrow keys move by a minute.
-->
<script lang="ts">
  import {
    minutesLeft,
    readingProgress,
    readingSections,
    shareRead,
    type ReadingSection,
  } from "../reading-time";

  let { minutes }: { minutes: number } = $props();

  /** Where a section's heading ends up below the top of the screen. */
  const HEADING_GAP = 24;
  /** How far a finger can stray below the line before it's let go. */
  const CANCEL_DISTANCE = 120;
  /** How far a finger moves before a tap becomes a slide. */
  const SLIDE_DISTANCE = 6;
  const LINGER_MS = 1500;

  let progress = $state(0);
  // The scroll position at which the article's last line is in view.
  let end = $state(0);
  let sections = $state.raw<ReadingSection[]>([]);

  // The point being looked at, from 0 to 1, or null when none is.
  let target = $state<number | null>(null);
  let touching = $state(false);
  let press: { x: number; sliding: boolean } | null = null;
  let lingering: ReturnType<typeof setTimeout> | undefined;

  let width = $state(0);
  let labelWidth = $state(0);

  const sectionAt = (point: number) =>
    sections.findLast((section) => point >= section.start) ?? sections[0];
  const shown = $derived(target ?? progress);
  const section = $derived(sectionAt(shown));
  const left = $derived(minutesLeft(minutes, shown));

  // The label stays over the point it describes, but inside the screen.
  const labelX = $derived.by(() => {
    const inset = labelWidth / 2 + 8;
    return Math.max(inset, Math.min(width - inset, shown * width));
  });

  $effect(() => {
    const article = document.querySelector("article");
    if (!article) return;
    const viewport = window.visualViewport;

    const update = () => {
      const articleBottom = article.getBoundingClientRect().bottom;
      const viewportBottom = viewport
        ? viewport.offsetTop + viewport.height
        : window.innerHeight;
      progress = readingProgress(window.scrollY, articleBottom, viewportBottom);
      end = window.scrollY + articleBottom - viewportBottom;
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
      sections = readingSections(headings, end);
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
    target = point;
  };

  const linger = () => {
    clearTimeout(lingering);
    lingering = setTimeout(() => (target = null), LINGER_MS);
  };

  const goTo = (point: number) =>
    window.scrollTo({
      top: point * end,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });

  const pointAt = (event: PointerEvent) =>
    Math.max(0, Math.min(1, event.clientX / width));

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
      lookAt(event.clientY > CANCEL_DISTANCE ? null : pointAt(event));
    }
  };

  const onpointerup = (event: PointerEvent) => {
    if (!press || !event.isPrimary) return;
    const { sliding } = press;
    press = null;
    if (target !== null && (sliding || !touching)) goTo(target);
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
    lookAt(Math.max(0, Math.min(1, point)));
    goTo(shown);
    linger();
  };
</script>

<div
  class="reading-bar fixed inset-x-0 top-0 z-20 h-5 cursor-pointer touch-pan-y select-none pointer-coarse:h-7"
  class:active={target !== null}
  hidden={end < 1}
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
  <div class="line" aria-hidden="true">
    {#each sections as part}
      <span
        class="part"
        class:looked-at={target !== null && part === section}
        style:left="{part.start * 100}%"
        style:right="{(1 - part.end) * 100}%"
      >
        {#if target !== null}
          <span class="ahead" style:width="{shareRead(part, target) * 100}%"
          ></span>
        {/if}
        <span class="read" style:width="{shareRead(part, progress) * 100}%"
        ></span>
      </span>
    {/each}
  </div>
  <div
    class="label glass-capsule absolute left-0 w-max max-w-52 rounded-xl px-3 py-1.5 text-center font-sans text-sm leading-snug font-[550] text-ink-strong tabular-nums"
    class:touching
    style:translate="calc({labelX}px - 50%)"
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

<style>
  .reading-bar {
    -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none;
  }

  .reading-bar:focus-visible {
    outline-offset: -2px;
  }

  .line {
    --fill: #f18e9e;
    position: absolute;
    inset: 0 0 auto;
    height: 3px;
    transition: height 160ms ease-out;
  }

  :global([data-theme="light"]) .line {
    --fill: #bd415c;
  }

  .active .line {
    height: 6px;
  }

  .part {
    position: absolute;
    top: 0;
    height: 100%;
    min-width: 2px;
    overflow: hidden;
    background-color: rgb(from var(--color-ink) r g b / 0.15);
    transition: height 160ms ease-out;
  }

  /* The gap between sections. */
  .part:not(:last-child) {
    margin-right: 3px;
  }

  /* With only one part, there's no section to single out. */
  .looked-at:not(:only-child) {
    height: 10px;
    border-radius: 0 0 3px 3px;
  }

  .read,
  .ahead {
    position: absolute;
    inset: 0 auto 0 0;
    background-color: var(--fill);
  }

  .ahead {
    opacity: 0.4;
  }

  /* Dense enough to read over the text it covers. */
  .label {
    --glass-tint: rgb(22 27 48 / 0.82);
    top: 2rem;
    opacity: 0;
    pointer-events: none;
    transition: opacity 140ms ease-out;
  }

  :global([data-theme="light"]) .label {
    --glass-tint: rgb(240 244 251 / 0.82);
  }

  /* Clear of the finger. */
  .label.touching {
    top: 3.5rem;
  }

  .active .label {
    opacity: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    .line,
    .part,
    .label {
      transition: none;
    }
  }
</style>
