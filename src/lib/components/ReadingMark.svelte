<script lang="ts">
  import type { ReadingStatus } from "../reading-history";
  import { CHECK_PATH } from "./check-path";
  import CrystalChecked from "./CrystalChecked.svelte";
  import CrystalLogo from "./CrystalLogo.svelte";

  let { status, essay }: { status: ReadingStatus; essay: boolean } = $props();

  const halo =
    "before:pointer-events-none before:absolute before:top-1/2 before:left-1/2 before:-translate-1/2 before:bg-[radial-gradient(closest-side,var(--halo)_15%,rgb(from_var(--halo)_r_g_b/calc(alpha*0.54))_40%,rgb(from_var(--halo)_r_g_b/calc(alpha*0.24))_60%,rgb(from_var(--halo)_r_g_b/calc(alpha*0.06))_80%,transparent)]";

  // Paler on light for read marks, so that the dark check shows against it.
  const haloStyle = $derived(
    status === "viewed"
      ? null
      : status === "read"
        ? "before:size-[42px] [--halo:rgb(128_51_255)] light:[--halo:rgb(178_122_255/0.75)]"
        : essay
          ? "before:size-10 [--halo:rgb(255_47_79/0.5)] light:[--halo:rgb(255_47_79/0.4)]"
          : "before:size-[26px] [--halo:rgb(214_178_255/0.55)] light:[--halo:rgb(125_69_235/0.4)]",
  );
</script>

<!-- The home page's marks, except that a note that was only opened gets a ring,
     since a faded dot can't be told apart by itself. -->
<!-- Centered by itself, so that the line keeps the title's baseline. -->
<span
  class={[
    "relative inline-grid flex-none place-content-center self-center text-ink-strong",
    essay ? "h-6" : "size-[15px]",
    haloStyle && [halo, haloStyle],
  ]}
  aria-hidden="true"
>
  {#if essay && status === "read"}
    <CrystalChecked class="relative h-full w-auto" />
  {:else if essay}
    <CrystalLogo class="relative h-full w-auto" />
  {:else if status === "read"}
    <svg
      class="relative size-[15px]"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={CHECK_PATH} />
    </svg>
  {:else}
    <span
      class={[
        "relative rounded-full",
        status === "viewed"
          ? "size-[9px] shadow-[inset_0_0_0_1.5px_currentColor]"
          : "size-[7px] bg-current",
      ]}
    ></span>
  {/if}
</span>
