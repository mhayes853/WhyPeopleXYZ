<!--
  @component
  The portrait at the top of the home page, warmly rim-lit from the upper
  right like the planet behind it, with the crystal logo resting on its corner.
-->
<script lang="ts">
  // Resized from a 1500x2000 photo for 2x and 3x screens; it's displayed in
  // a box up to 340px wide.
  import portrait680Avif from "../../assets/portrait-680.avif";
  import portrait1020Avif from "../../assets/portrait-1020.avif";
  import portrait1020Jpg from "../../assets/portrait-1020.jpg";
  import CrystalLogo from "../CrystalLogo.svelte";
</script>

<div
  class="relative mx-auto w-[min(100%,21.25rem)] max-[720px]:w-[min(78%,18rem)]"
  data-burst-origin
>
  <div
    class="portrait relative z-2 rotate-2 overflow-hidden rounded-[1.75rem] bg-surface"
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
    <!-- Starlight spilling over the top-right corner, cooling toward the bottom. -->
    <div
      class="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(circle_at_100%_0%,rgb(255_236_200/0.32),transparent_45%),linear-gradient(180deg,transparent_60%,rgb(40_30_120/0.35))] mix-blend-screen"
    ></div>
  </div>

  <div
    class="absolute -bottom-6 -left-7 z-3 -rotate-8 max-[720px]:-bottom-5 max-[720px]:-left-5"
    aria-hidden="true"
  >
    <CrystalLogo
      class="h-auto w-[4.75rem] drop-shadow-[0_0_1.75rem_rgba(255,47,79,0.75)] max-[720px]:w-[3.75rem]"
    />
  </div>
</div>

<style>
  .portrait {
    box-shadow:
      0 0 0 1px rgb(200 210 255 / 0.28),
      14px -14px 50px -10px rgb(255 220 160 / 0.3),
      -10px 20px 70px -10px rgb(110 90 255 / 0.35),
      0 40px 90px -30px rgb(0 0 0 / 0.95);
  }
</style>
