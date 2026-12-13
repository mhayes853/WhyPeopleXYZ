<!--
  @component
  Shows how long the page takes to read, in a capsule. The value is
  computed at build time from the page's text and provided via context.
  Unless the page turns it off, the ring fills as the page is
  scrolled, counts down the minutes left, and stays pinned to the top of
  the screen once it's scrolled past.
-->
<script lang="ts">
  import {
    getReadingMinutes,
    getReadingProgress,
  } from "../reading-time-context";
  import Gauge from "./Gauge.svelte";

  const minutes = $derived(getReadingMinutes());
  const tracking = $derived(getReadingProgress());
  const total = $derived(`${minutes ?? "--"} min read`);
  let progress = $state(0);
  let row: HTMLParagraphElement;
  let pinned = $state(false);

  const update = () => {
    if (!tracking) return;
    pinned = row.getBoundingClientRect().top <= 0;
    const { scrollHeight, clientHeight } = document.documentElement;
    const maxScroll = scrollHeight - clientHeight;
    progress =
      maxScroll <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / maxScroll));
  };

  $effect(update);

  const left = $derived(
    minutes === undefined ? undefined : Math.ceil(minutes * (1 - progress)),
  );
  const remaining = $derived.by(() => {
    if (!tracking || progress <= 0 || left === undefined) return undefined;
    return left > 0 ? `${left} min left` : "Finished";
  });
</script>

<svelte:window
  onscroll={tracking ? update : undefined}
  onresize={tracking ? update : undefined}
/>

<p bind:this={row} class="article-reading-time" class:tracking class:pinned>
  <Gauge
    label={remaining ?? total}
    detail={remaining ? total : undefined}
    fill={tracking ? progress : undefined}
  />
</p>
