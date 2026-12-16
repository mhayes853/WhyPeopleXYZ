<!--
  @component
  A titled list on the home page. On wide screens the title and description sit
  in a left column beside the list. The divider shows the essay count when
  the list is a collection of essays. At night a soft, dark backing sits
  behind the whole list, so it stays readable where it passes over the
  planet.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    description,
    count,
    children,
  }: {
    title: string;
    description?: string;
    count?: number;
    children: Snippet;
  } = $props();
</script>

<section class="backing relative isolate w-full text-left">
  <div class="mb-8 flex items-center gap-3 text-sm font-[450] text-ink/95">
    <span class="crystal" aria-hidden="true"></span>
    <span
      class="h-px grow bg-linear-to-r from-ink/40 to-ink/15"
      aria-hidden="true"
    ></span>
    {#if count !== undefined}
      <span>{count} {count === 1 ? "essay" : "essays"}</span>
    {/if}
  </div>
  <div
    class="grid grid-cols-[16rem_minmax(0,1fr)] gap-x-12 gap-y-4 max-[860px]:grid-cols-1"
  >
    <div>
      <h2
        class="m-0 max-w-[16rem] text-[2.0625rem] leading-[1.09] font-[560] tracking-[-0.037em]"
      >
        {title}
      </h2>
      {#if description}
        <p class="mt-3.5 mb-0 text-[0.92em] leading-relaxed text-ink/95">
          {description}
        </p>
      {/if}
    </div>
    <div class="flex min-w-0 flex-col gap-y-1">
      {@render children()}
    </div>
  </div>
</section>

<style>
  /* Darkens whatever the scene puts behind the list (most of all the
     planet's pale bands) enough for the muted text to read, and fades out
     at the edges so the backing itself doesn't show as a box. It reaches
     past the list's sides only as far as the layout's gutter (its padding,
     plus the margin once the column is centered), since anything wider
     lets Safari scroll the page sideways. */
  .backing {
    --bleed: min(2.5rem, 1.5rem + max(0px, (100vw - 64rem) / 2));
  }

  @media (max-width: 720px) {
    .backing {
      --bleed: 1.25rem;
    }
  }

  .backing::before {
    content: "";
    position: absolute;
    inset: -2rem calc(-1 * var(--bleed));
    z-index: -1;
    pointer-events: none;
    background: rgb(from var(--color-bg) r g b / 0.62);
    mask-image:
      linear-gradient(
        180deg,
        transparent,
        #000 2rem,
        #000 calc(100% - 2rem),
        transparent
      ),
      linear-gradient(
        90deg,
        transparent,
        #000 var(--bleed),
        #000 calc(100% - var(--bleed)),
        transparent
      );
    mask-composite: intersect;
  }

  /* The daytime sky is pale, and dark ink already reads on it. */
  :global([data-theme="light"]) .backing::before {
    display: none;
  }

  /* A small, flat silhouette of the crystal in the site header. */
  .crystal {
    width: 0.6875rem;
    height: 1.0625rem;
    background: linear-gradient(155deg, #ffabb3, #e0637a 75%);
    clip-path: polygon(
      25% 0, 50% 5%, 75% 0, 75% 29%, 100% 50%, 75% 71%,
      75% 100%, 25% 100%, 25% 71%, 0 50%, 25% 29%
    );
  }
</style>
