<script lang="ts">
  // Resized for 2x and 3x screens; it's shown up to 340px wide.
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
    class="group relative z-2 block w-full rotate-2 cursor-zoom-in overflow-hidden rounded-[1.75rem] border-0 bg-surface p-0 shadow-[0_0_0_1px_rgb(200_210_255/0.28),14px_-14px_50px_-10px_rgb(255_220_160/0.3),-10px_20px_70px_-10px_rgb(110_90_255/0.35),0_40px_90px_-30px_rgb(0_0_0/0.95)] [transition:rotate_400ms_var(--ease-settle),translate_400ms_var(--ease-settle),box-shadow_400ms_ease] hover-focus:shadow-[0_0_0_1px_rgb(220_228_255/0.4),14px_-14px_56px_-8px_rgb(255_220_160/0.38),-10px_20px_76px_-8px_rgb(110_90_255/0.42),0_46px_96px_-30px_rgb(0_0_0/0.95)] motion-safe:hover-focus:-translate-y-1 motion-safe:hover-focus:rotate-1 light:shadow-[0_0_0_1px_rgb(255_255_255/0.6),0_30px_60px_-28px_rgb(20_40_80/0.55)] light:hover-focus:shadow-[0_0_0_1px_rgb(255_255_255/0.75),0_36px_70px_-28px_rgb(20_40_80/0.6)]"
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
    <!-- Soft light warms the highlights without lifting the darks the way
         screen would. -->
    <div
      class="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(circle_at_100%_0%,rgb(255_226_180/0.55),transparent_50%)] mix-blend-soft-light"
    ></div>
    <div
      class="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(180deg,transparent_62%,rgb(14_10_44/0.42))]"
    ></div>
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
      <!-- A grid column can animate to its content's width, unlike
           `width: auto`. -->
      <span
        class="grid grid-cols-[0fr] opacity-0 [transition:grid-template-columns_400ms_var(--ease-settle),opacity_200ms_ease] group-hover:grid-cols-[1fr] group-hover:opacity-100 group-focus-visible:grid-cols-[1fr] group-focus-visible:opacity-100 motion-reduce:transition-none"
      >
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
    class="absolute -bottom-7 -left-8 z-3 -rotate-8 cursor-pointer rounded-2xl border-0 bg-transparent p-1 [transition:rotate_400ms_var(--ease-settle),scale_400ms_var(--ease-settle),filter_400ms_ease] hover-focus:brightness-112 motion-safe:hover-focus:scale-108 motion-safe:hover-focus:-rotate-4 max-[720px]:-bottom-6 max-[720px]:-left-6"
    aria-haspopup="dialog"
    aria-label="The crystal"
    onclick={() => (showCrystal = true)}
  >
    <CrystalLogo
      class="block h-auto w-[4.75rem] drop-shadow-[0_0_1.75rem_rgba(255,47,79,0.75)] max-[720px]:w-[3.75rem]"
    />
  </button>
</div>

{#snippet photoLabel(text: string)}
  <span
    class="absolute bottom-3 left-3 rounded-full bg-black/50 px-[0.6rem] py-[0.2rem] font-display text-[0.75rem] font-medium text-white backdrop-blur-sm"
    >{text}</span
  >
{/snippet}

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
    <!-- The photos grow in proportion to their aspect ratios, so both end up the
         same height. -->
    <div class="flex gap-1.5 bg-black">
      <div class="relative aspect-[3/4] min-w-0 grow-[3] basis-0">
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
        {@render photoLabel("The summit")}
      </div>
      <div class="relative aspect-[4/3] min-w-0 grow-[5.333] basis-0">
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
        {@render photoLabel("The view")}
      </div>
    </div>
    <figcaption class="px-7 pt-6 pb-8 max-[720px]:px-5 max-[720px]:pt-5">
      <!-- Glass needs something behind it to read as glass, so this is a plain
           line. -->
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
