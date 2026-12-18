<!--
  @component
  Shows how long the page takes to read, in a capsule, followed by the
  date the page was written when it has one. Both are computed at build
  time from the page's text and provided via context. Unless the page
  turns it off, the ring fills as the page is scrolled, counts down the
  minutes left, and stays pinned to the top of the screen once it's
  scrolled past. The date fades away while the capsule is pinned.
-->
<script lang="ts">
  import { readingProgress } from "../reading-time";
  import {
    getReadingMinutes,
    getReadingProgress,
  } from "../reading-time-context";
  import ArticleDate from "./ArticleDate.svelte";
  import Gauge from "./Gauge.svelte";

  const minutes = $derived(getReadingMinutes());
  const tracking = $derived(getReadingProgress());
  const total = $derived(`${minutes ?? "--"} min read`);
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

  const left = $derived(
    minutes === undefined ? undefined : Math.ceil(minutes * (1 - progress)),
  );
  const remaining = $derived.by(() => {
    if (!tracking || progress <= 0 || left === undefined) return undefined;
    return left > 0 ? `${left} min left` : "Finished";
  });
</script>

<p bind:this={row} class="article-reading-time" class:tracking class:pinned>
  <Gauge
    label={remaining ?? total}
    detail={remaining ? total : undefined}
    fill={tracking ? progress : undefined}
  />
  <ArticleDate hidden={pinned} />
</p>
