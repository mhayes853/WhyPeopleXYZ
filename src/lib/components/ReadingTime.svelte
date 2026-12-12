<!--
  @component
  Shows how long the page takes to read, in a capsule. The value is
  computed at build time from the page's text and provided via context.
  Unless the page turns it off, the capsule also fills as the page is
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
  let progress = $state(0);

  const update = () => {
    const { scrollHeight, clientHeight } = document.documentElement;
    const maxScroll = scrollHeight - clientHeight;
    progress =
      maxScroll <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / maxScroll));
  };

  $effect(update);

  const left = $derived(
    minutes === undefined ? undefined : Math.ceil(minutes * (1 - progress)),
  );
  const detail = $derived.by(() => {
    if (!tracking || progress <= 0 || left === undefined) return undefined;
    return left > 0 ? `${left} min left` : "Finished";
  });
</script>

<svelte:window
  onscroll={tracking ? update : undefined}
  onresize={tracking ? update : undefined}
/>

<p class={["article-reading-time", tracking && "tracking"]}>
  <Gauge
    label="{minutes ?? '--'} min read"
    {detail}
    fill={tracking ? progress : undefined}
    raised={tracking}
  />
</p>
