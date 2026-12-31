<script lang="ts">
  import type { ReadingStatus } from "../reading-history";
  import { CHECK_PATH } from "./check-path";
  import CrystalChecked from "./CrystalChecked.svelte";
  import CrystalLogo from "./CrystalLogo.svelte";

  let { status, essay }: { status: ReadingStatus; essay: boolean } = $props();
</script>

<!-- The home page's marks, except that a note that was only opened gets a ring,
     since a faded dot can't be told apart by itself. -->
<!-- Centered by itself, so that the line keeps the title's baseline. -->
<span
  class={[
    "relative inline-grid flex-none place-content-center self-center text-ink-strong",
    essay ? "h-6" : "size-[15px]",
    status !== "viewed" && ["halo", essay && "essay", status],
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

<style>
  .halo {
    --halo-reach: 13px;
    --halo: rgb(214 178 255 / 0.55);
  }

  .essay {
    --halo-reach: 20px;
    --halo: rgb(255 47 79 / 0.5);
  }

  .read {
    --halo-reach: 21px;
    --halo: rgb(128 51 255);
  }

  :global([data-theme="light"]) .halo {
    --halo: rgb(125 69 235 / 0.4);
  }

  :global([data-theme="light"]) .essay {
    --halo: rgb(255 47 79 / 0.4);
  }

  /* Paler, so that the dark check shows against it. */
  :global([data-theme="light"]) .read {
    --halo: rgb(178 122 255 / 0.75);
  }

  .halo::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    width: calc(var(--halo-reach) * 2);
    height: calc(var(--halo-reach) * 2);
    translate: -50% -50%;
    background: radial-gradient(
      closest-side,
      var(--halo) 15%,
      rgb(from var(--halo) r g b / calc(alpha * 0.54)) 40%,
      rgb(from var(--halo) r g b / calc(alpha * 0.24)) 60%,
      rgb(from var(--halo) r g b / calc(alpha * 0.06)) 80%,
      transparent
    );
    pointer-events: none;
  }
</style>
