<!--
  @component
  Shows how long the page takes to read, in a small glass pill, followed
  by the date the page was written when it has one. Both are computed at
  build time from the page's text and provided via context. Unless the
  page turns it off, a ring in the pill fills as the page is scrolled,
  the minutes count down, and the pill stays pinned to the top of the
  screen once it's scrolled past. The date fades away while it's pinned.
-->
<script lang="ts">
  import { readingProgress } from "../reading-time";
  import {
    getReadingMinutes,
    getReadingProgress,
  } from "../reading-time-context";
  import ArticleDate from "./ArticleDate.svelte";
  import ProgressRing from "./ProgressRing.svelte";

  const minutes = $derived(getReadingMinutes());
  const tracking = $derived(getReadingProgress());
  let progress = $state(0);
  let row: HTMLParagraphElement;
  let pinned = $state(false);

  $effect(() => {
    if (!tracking) return;
    const article = row.closest("article");
    if (!article) return;
    const viewport = window.visualViewport;
    const update = () => {
      pinned = row.getBoundingClientRect().top <= 0;
      progress = readingProgress(
        window.scrollY,
        article.getBoundingClientRect().bottom,
        viewport ? viewport.offsetTop + viewport.height : window.innerHeight,
      );
    };

    // Images and fonts can move the last line without a scroll event.
    const observer = new ResizeObserver(update);
    observer.observe(article);
    window.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    viewport?.addEventListener("resize", update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      viewport?.removeEventListener("resize", update);
    };
  });

  const label = $derived.by(() => {
    if (minutes === undefined) return "-- min read";
    if (!tracking || progress <= 0) return `${minutes} min read`;
    const left = Math.ceil(minutes * (1 - progress));
    return left > 0 ? `${left} min left` : "Finished";
  });
</script>

<p bind:this={row} class="article-reading-time" class:tracking class:pinned>
  <span
    class={[
      "pill glass-capsule inline-flex items-center gap-1.5 rounded-full py-1 pr-2.5 align-middle font-sans text-xs leading-none font-[520] text-ink-strong tabular-nums min-[721px]:gap-2 min-[721px]:py-1.5 min-[721px]:pr-3.5 min-[721px]:text-sm",
      // The ring sits closer to the edge than text alone would.
      tracking ? "pl-1.5 min-[721px]:pl-2" : "pl-2.5 min-[721px]:pl-3.5",
    ]}
  >
    {#if tracking}
      <ProgressRing
        class="size-3.5 min-[721px]:size-[1.125rem]"
        fill={progress}
        stroke={2.25}
      />
    {/if}
    {label}
  </span>
  <ArticleDate hidden={pinned} />
</p>

<style>
  /* Pinned, the pill takes a denser tint and a soft halo of the sky that
     fades the words right around it, so they don't run into it. */
  .pill {
    transition:
      box-shadow 260ms ease-out,
      background-color 260ms ease-out;
  }

  .pinned .pill {
    --glass-tint: rgb(22 27 48 / 0.72);
    box-shadow:
      0 0 1rem 0.625rem rgb(from var(--sky-edge, var(--color-bg)) r g b / 0.92),
      0 8px 24px -10px var(--glass-shadow),
      inset 0 1px 0 var(--glass-edge),
      inset 0 -1px 0 rgb(255 255 255 / 0.03);
  }

  :global([data-theme="light"]) .pinned .pill {
    --glass-tint: rgb(240 244 251 / 0.8);
  }

  @media (prefers-reduced-motion: reduce) {
    .pill {
      transition: none;
    }
  }
</style>
