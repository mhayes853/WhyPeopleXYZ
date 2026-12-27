<!--
  @component
  The portrait at the top of the home page, warmly rim-lit from the upper
  right like the planet behind it, with the crystal logo resting on its corner.
  Clicking the photo opens a dialog about where it was taken, with the view
  from there. Clicking the crystal opens it glowing in space, with a quote.
-->
<script lang="ts">
  // Resized from a 1086x1448 photo for 2x and 3x screens; it's displayed in
  // a box up to 340px wide.
  import portrait680Avif from "../../assets/portrait-680.avif";
  import portrait1020Avif from "../../assets/portrait-1020.avif";
  import portrait1020Jpg from "../../assets/portrait-1020.jpg";
  import missionPeak680Avif from "../../assets/mission-peak-680.avif";
  import missionPeak1024Avif from "../../assets/mission-peak-1024.avif";
  import missionPeak1024Jpg from "../../assets/mission-peak-1024.jpg";
  import CrystalLogo from "../CrystalLogo.svelte";
  import CrystalScene from "../CrystalScene.svelte";
  import Modal from "../Modal.svelte";

  let showDetails = $state(false);
  let showCrystal = $state(false);
</script>

<div
  class="relative mx-auto w-[min(100%,21.25rem)] max-[720px]:w-[min(78%,18rem)]"
  data-burst-origin
>
  <button
    type="button"
    class="portrait group relative z-2 block w-full rotate-2 cursor-zoom-in overflow-hidden rounded-[1.75rem] border-0 bg-surface p-0"
    aria-haspopup="dialog"
    aria-label="About this photo"
    onclick={() => (showDetails = true)}
  >
    <picture class="block aspect-[3/4] w-full">
      <source
        type="image/avif"
        srcset="{portrait680Avif} 680w, {portrait1020Avif} 1020w"
        sizes="(max-width: 720px) 78vw, 340px"
      />
      <img
        class="block size-full object-cover"
        src={portrait1020Jpg}
        width="1020"
        height="1360"
        alt="Matthew Hayes in a black cloak, standing beside a weathered summit marker on a mountaintop under a blue sky"
        fetchpriority="high"
      />
    </picture>
    <!-- Starlight catching the top-right corner. Soft light warms the
         highlights there without lifting the darks the way screen would. -->
    <div
      class="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(circle_at_100%_0%,rgb(255_226_180/0.55),transparent_50%)] mix-blend-soft-light"
    ></div>
    <!-- Shade gathering toward the bottom, with a cool cast from the void. -->
    <div
      class="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(180deg,transparent_62%,rgb(14_10_44/0.42))]"
    ></div>
    <!-- A hint that the photo opens; it spells itself out on hover. -->
    <span
      class="absolute right-3.5 bottom-3.5 flex h-8 items-center rounded-full border border-white/20 bg-black/45 px-2.5 font-sans text-[0.8rem] font-semibold text-white backdrop-blur-md transition-colors group-hover:border-white/35 group-hover:bg-black/60"
      aria-hidden="true"
    >
      <svg
        class="size-3.5 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      >
        <circle cx="8" cy="8" r="6.5" />
        <path d="M8 7.25v4M8 4.75v.01" />
      </svg>
      <span class="hint-label grid">
        <span class="min-w-0 overflow-hidden">
          <span class="block pr-0.5 pl-2 whitespace-nowrap"
            >About this photo</span
          >
        </span>
      </span>
    </span>
  </button>

  <button
    type="button"
    class="crystal-button absolute -bottom-7 -left-8 z-3 -rotate-8 cursor-pointer rounded-2xl border-0 bg-transparent p-1 max-[720px]:-bottom-6 max-[720px]:-left-6"
    aria-haspopup="dialog"
    aria-label="The crystal"
    onclick={() => (showCrystal = true)}
  >
    <CrystalLogo
      class="block h-auto w-[4.75rem] drop-shadow-[0_0_1.75rem_rgba(255,47,79,0.75)] max-[720px]:w-[3.75rem]"
    />
  </button>
</div>

<Modal bind:open={showCrystal} label="The crystal" maxWidth="30rem">
  <figure class="m-0">
    <CrystalScene class="aspect-square w-full" />
    <blockquote
      class="m-0 border-0 px-8 pt-6 pb-8 text-center text-[1.1em] leading-snug text-ink-strong italic max-[720px]:px-6"
    >
      Let us away, towards a new world. Out with the old, and in once more
      with the new.
    </blockquote>
  </figure>
</Modal>

<Modal
  bind:open={showDetails}
  label="About this photo"
  maxWidth="52rem"
>
  <figure class="m-0">
    <!-- The portrait and the view, side by side at the same height. -->
    <div class="flex gap-1.5 bg-black">
      <div class="photo relative aspect-[3/4] grow-[3]">
        <picture class="block size-full">
          <source
            type="image/avif"
            srcset="{portrait680Avif} 680w, {portrait1020Avif} 1020w"
            sizes="(max-width: 720px) 36vw, 19rem"
          />
          <img
            class="block size-full object-cover"
            src={portrait1020Jpg}
            width="1020"
            height="1360"
            alt="Matthew Hayes in a black cloak beside the summit marker on Mission Peak"
            loading="lazy"
          />
        </picture>
        <span class="photo-label">The summit</span>
      </div>
      <div class="photo relative aspect-[4/3] grow-[5.333]">
        <picture class="block size-full">
          <source
            type="image/avif"
            srcset="{missionPeak680Avif} 680w, {missionPeak1024Avif} 1024w"
            sizes="(max-width: 720px) 64vw, 33rem"
          />
          <img
            class="block size-full object-cover"
            src={missionPeak1024Jpg}
            width="1024"
            height="768"
            alt="Looking down from Mission Peak: green hills fall away to the sprawl of Fremont, with the salt ponds of the bay and distant hills beyond under thin, streaky clouds"
            loading="lazy"
          />
        </picture>
        <span class="photo-label">The view</span>
      </div>
    </div>
    <figcaption class="px-7 pt-6 pb-8 max-[720px]:px-5 max-[720px]:pt-5">
      <!-- A plain line rather than a glass label: glass needs something
           behind it to read as glass, and on the bare panel it just floats. -->
      <p
        class="mt-0 mb-2 flex items-center gap-1.5 font-sans text-sm font-[520] text-ink-muted"
      >
        <svg
          class="size-4 shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M8 14.5s4.75-4.1 4.75-8a4.75 4.75 0 0 0-9.5 0c0 3.9 4.75 8 4.75 8Z"
          />
          <circle cx="8" cy="6.5" r="1.75" />
        </svg>
        Mission Peak · Fremont, California
      </p>
      <h2 class="mt-0 mb-3 text-[1.6rem] leading-tight">About this photo</h2>
      <p class="mt-0 mb-4 text-ink-muted">
        Taken in March 2026 at the top of Mission Peak in Fremont, about
        2,800&nbsp;ft above sea level. Beside it is the view from the summit.
      </p>
      <p class="m-0 text-ink-muted">
        Ali, Founder and CEO of <a href="https://circleback.ai/">Circleback</a>,
        called it “sick”.
      </p>
    </figcaption>
  </figure>
</Modal>

<style>
  .photo {
    /* Each photo grows in proportion to its aspect ratio, so both end up
       the same height. */
    flex-basis: 0;
    min-width: 0;
  }

  .photo-label {
    position: absolute;
    left: 0.75rem;
    bottom: 0.75rem;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    background: rgb(0 0 0 / 0.5);
    backdrop-filter: blur(8px);
    font-family: var(--font-display);
    font-size: 0.75rem;
    font-weight: 500;
    color: #fff;
  }

  .portrait {
    transition:
      rotate 400ms cubic-bezier(0.2, 0.7, 0.1, 1),
      translate 400ms cubic-bezier(0.2, 0.7, 0.1, 1),
      box-shadow 400ms ease;
    box-shadow:
      0 0 0 1px rgb(200 210 255 / 0.28),
      14px -14px 50px -10px rgb(255 220 160 / 0.3),
      -10px 20px 70px -10px rgb(110 90 255 / 0.35),
      0 40px 90px -30px rgb(0 0 0 / 0.95);
  }

  .portrait:hover,
  .portrait:focus-visible {
    rotate: 1deg;
    translate: 0 -4px;
    box-shadow:
      0 0 0 1px rgb(220 228 255 / 0.4),
      14px -14px 56px -8px rgb(255 220 160 / 0.38),
      -10px 20px 76px -8px rgb(110 90 255 / 0.42),
      0 46px 96px -30px rgb(0 0 0 / 0.95);
  }

  /* The hint's label slides out from nothing, in step with the photo's tilt.
     A grid column can animate to its content's width, unlike `width: auto`. */
  .hint-label {
    grid-template-columns: 0fr;
    opacity: 0;
    transition:
      grid-template-columns 400ms cubic-bezier(0.2, 0.7, 0.1, 1),
      opacity 200ms ease;
  }

  .portrait:hover .hint-label,
  .portrait:focus-visible .hint-label {
    grid-template-columns: 1fr;
    opacity: 1;
  }

  /* A tap leaves the photo hovered on touch screens, so the label stays in. */
  @media (hover: none) {
    .portrait:hover:not(:focus-visible) .hint-label {
      grid-template-columns: 0fr;
      opacity: 0;
    }
  }

  /* By day, a softer shadow under the photo, without the colored glows. */
  :global([data-theme="light"]) .portrait {
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 0.6),
      0 30px 60px -28px rgb(20 40 80 / 0.55);
  }

  :global([data-theme="light"]) .portrait:hover,
  :global([data-theme="light"]) .portrait:focus-visible {
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 0.75),
      0 36px 70px -28px rgb(20 40 80 / 0.6);
  }

  .crystal-button {
    transition:
      rotate 400ms cubic-bezier(0.2, 0.7, 0.1, 1),
      scale 400ms cubic-bezier(0.2, 0.7, 0.1, 1),
      filter 400ms ease;
  }

  .crystal-button:hover,
  .crystal-button:focus-visible {
    rotate: -4deg;
    scale: 1.08;
    filter: brightness(1.12);
  }

  @media (prefers-reduced-motion: reduce) {
    .hint-label {
      transition: none;
    }

    .crystal-button:hover,
    .crystal-button:focus-visible {
      rotate: none;
      scale: none;
    }

    .portrait:hover,
    .portrait:focus-visible {
      rotate: 2deg;
      translate: none;
    }
  }
</style>
