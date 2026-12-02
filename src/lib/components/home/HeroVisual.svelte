<!--
  @component
  The portrait at the top of the home page, set against slowly rotating red
  and purple glows with the crystal logo resting on its corner.
-->
<script lang="ts">
  // Resized from a 1500x2000 photo for 2x and 3x screens; it's displayed in
  // a box up to 340px wide.
  import portrait680Avif from "../../assets/portrait-680.avif";
  import portrait1020Avif from "../../assets/portrait-1020.avif";
  import portrait1020Jpg from "../../assets/portrait-1020.jpg";
  import CrystalLogo from "../CrystalLogo.svelte";
</script>

<div class="relative mx-auto w-[min(100%,21.25rem)] max-[720px]:w-[min(78%,18rem)]">
  <div class="blob purple-blob animate-rotate-blob-slow" aria-hidden="true"></div>
  <div class="blob red-blob animate-rotate-blob" aria-hidden="true"></div>

  <div
    class="relative z-2 rotate-3 overflow-hidden rounded-[1.75rem] bg-surface shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.08)]"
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
  .blob {
    position: absolute;
    left: 50%;
    transform: translate(-50%, 0);
    pointer-events: none;
  }

  .red-blob {
    bottom: 4%;
    width: 130%;
    height: 70%;
    background:
      radial-gradient(
        circle at 40% 30%,
        rgba(214, 65, 75, 0.95),
        rgba(214, 65, 75, 0.7),
        rgba(214, 65, 75, 0.35)
      ),
      radial-gradient(circle at 60% 60%, rgba(255, 95, 115, 0.85), transparent 70%);
    border-radius: 50% 45% 70% 65%;
    filter: blur(60px) saturate(1.3);
    opacity: 0.4;
    z-index: 1;
  }

  .purple-blob {
    top: 2%;
    width: 120%;
    height: 65%;
    background:
      radial-gradient(
        circle at 60% 40%,
        rgba(132, 76, 252, 0.65),
        rgba(122, 54, 226, 0.35),
        rgba(122, 54, 226, 0)
      ),
      radial-gradient(circle at 35% 60%, rgba(96, 18, 160, 0.6), transparent 55%);
    border-radius: 55% 45% 65% 60%;
    filter: blur(60px) saturate(1.25);
    opacity: 0.45;
    z-index: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    .blob {
      animation: none;
    }
  }
</style>
