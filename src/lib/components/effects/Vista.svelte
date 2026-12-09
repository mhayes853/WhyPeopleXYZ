<!--
  @component
  The view behind every page by day: a photograph looking out from a
  wooded hilltop over a city on a clear summer morning (Sendai, from Atago
  Shrine, by Enirac Sum, in the public domain on Wikimedia Commons).

  The leaves that hung over the top of the original are taken out, and
  the sky is carried up above it, so the header sits on open sky. Wide
  screens get a wide crop and tall screens a tall one, centred on the
  tallest towers. A soft haze, like sun glare, lifts the photo behind the
  column of writing, most of all low down where the city is busiest, so
  the writing reads straight over it without a backing, while the photo
  stays clear toward the sides and in the sky.

  The light between night and day waits for the photo to decode, so it
  fades out over the finished view.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { holdUntil } from "./settle.ts";

  const BASE = "/images/daytime";

  let photo: HTMLImageElement;
  let loaded = $state(false);

  onMount(() => {
    const decoded = photo.decode().catch(() => {});
    holdUntil(decoded);
    decoded.then(() => (loaded = true));
  });
</script>

<div
  class="pointer-events-none fixed inset-x-0 top-0 z-0 h-lvh transition-opacity duration-700"
  class:opacity-0={!loaded}
  aria-hidden="true"
>
  <picture>
    <source
      type="image/avif"
      media="(max-aspect-ratio: 4/5)"
      srcset="{BASE}/day-tall-760.avif 760w, {BASE}/day-tall-1300.avif 1300w"
      sizes="max(100vw, 40lvh)"
    />
    <source
      media="(max-aspect-ratio: 4/5)"
      srcset="{BASE}/day-tall-760.jpg 760w"
      sizes="max(100vw, 40lvh)"
    />
    <source
      type="image/avif"
      srcset="{BASE}/day-wide-1600.avif 1600w, {BASE}/day-wide-2560.avif 2560w, {BASE}/day-wide-3840.avif 3840w"
      sizes="max(100vw, 204lvh)"
    />
    <img
      bind:this={photo}
      src="{BASE}/day-wide-2560.jpg"
      alt=""
      decoding="async"
      fetchpriority="high"
      class="absolute inset-0 size-full object-cover"
    />
  </picture>
  <div class="haze absolute inset-0"></div>
</div>

<style>
  /* The haze behind the writing: strongest across the page's column and
     low on the screen, where the city is busiest, and thinning gradually
     toward the sides and the sky, so it has no edge. */
  .haze {
    background-color: rgb(240 245 250);
    --across: linear-gradient(
      90deg,
      rgb(0 0 0 / 0.35),
      rgb(0 0 0 / 0.7) calc(50% - 38rem),
      #000 calc(50% - 26rem),
      #000 calc(50% + 26rem),
      rgb(0 0 0 / 0.7) calc(50% + 38rem),
      rgb(0 0 0 / 0.35)
    );
    --down: linear-gradient(
      180deg,
      rgb(0 0 0 / 0.12),
      rgb(0 0 0 / 0.22) 36%,
      rgb(0 0 0 / 0.78) 54%,
      rgb(0 0 0 / 0.84)
    );
    mask-image: var(--across), var(--down);
    mask-composite: intersect;
    -webkit-mask-image: var(--across), var(--down);
    -webkit-mask-composite: source-in;
  }
</style>
