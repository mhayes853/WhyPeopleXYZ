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
     planet's pale bands) enough for the muted text to read: even at this
     light a wash, the brightest band behind a subtitle stays at about 5:1.
     It fades in and out on a long eased curve that overlaps the next
     list's, so the lists sit in one soft wash rather than in separate dark
     bands.

     Sideways it reaches across the layout's gutter (its padding, plus the
     margin once the column is centered) and no further, since anything
     wider lets Safari scroll the page sideways. Where the gutter is narrow
     that's the screen's edge, and it runs edge to edge there, since fading
     its sides would only leave bright strips of planet down both edges.
     Where it's wide, it eases off across the gutter, so the planet beside
     the column shows bright. */
  .backing {
    --gutter: calc(1.5rem + max(0px, (100vw - 64rem) / 2));
    --bleed: var(--gutter);
    --feather: 6rem;
  }

  @media (max-width: 720px) {
    .backing {
      --gutter: 1.25rem;
    }
  }

  @media (min-width: 1280px) {
    .backing {
      /* Short of the edge, so a scrollbar counted in 100vw can't push it
         past the page. It's clear there anyway. */
      --bleed: calc(var(--gutter) - 1rem);
    }
  }

  .backing::before {
    content: "";
    position: absolute;
    inset: calc(-1 * var(--feather)) calc(-1 * var(--bleed));
    z-index: -1;
    pointer-events: none;
    background: rgb(from var(--color-bg) r g b / 0.45);
    mask-image: linear-gradient(
      180deg,
      transparent,
      rgb(0 0 0 / 0.1) calc(var(--feather) * 0.2),
      rgb(0 0 0 / 0.33) calc(var(--feather) * 0.4),
      rgb(0 0 0 / 0.67) calc(var(--feather) * 0.6),
      rgb(0 0 0 / 0.9) calc(var(--feather) * 0.8),
      #000 var(--feather),
      #000 calc(100% - var(--feather)),
      rgb(0 0 0 / 0.9) calc(100% - var(--feather) * 0.8),
      rgb(0 0 0 / 0.67) calc(100% - var(--feather) * 0.6),
      rgb(0 0 0 / 0.33) calc(100% - var(--feather) * 0.4),
      rgb(0 0 0 / 0.1) calc(100% - var(--feather) * 0.2),
      transparent
    );
  }

  @media (min-width: 1280px) {
    .backing::before {
      mask-image:
        linear-gradient(
          180deg,
          transparent,
          rgb(0 0 0 / 0.1) calc(var(--feather) * 0.2),
          rgb(0 0 0 / 0.33) calc(var(--feather) * 0.4),
          rgb(0 0 0 / 0.67) calc(var(--feather) * 0.6),
          rgb(0 0 0 / 0.9) calc(var(--feather) * 0.8),
          #000 var(--feather),
          #000 calc(100% - var(--feather)),
          rgb(0 0 0 / 0.9) calc(100% - var(--feather) * 0.8),
          rgb(0 0 0 / 0.67) calc(100% - var(--feather) * 0.6),
          rgb(0 0 0 / 0.33) calc(100% - var(--feather) * 0.4),
          rgb(0 0 0 / 0.1) calc(100% - var(--feather) * 0.2),
          transparent
        ),
        linear-gradient(
          90deg,
          transparent,
          rgb(0 0 0 / 0.1) calc(var(--bleed) * 0.2),
          rgb(0 0 0 / 0.33) calc(var(--bleed) * 0.4),
          rgb(0 0 0 / 0.67) calc(var(--bleed) * 0.6),
          rgb(0 0 0 / 0.9) calc(var(--bleed) * 0.8),
          #000 var(--bleed),
          #000 calc(100% - var(--bleed)),
          rgb(0 0 0 / 0.9) calc(100% - var(--bleed) * 0.8),
          rgb(0 0 0 / 0.67) calc(100% - var(--bleed) * 0.6),
          rgb(0 0 0 / 0.33) calc(100% - var(--bleed) * 0.4),
          rgb(0 0 0 / 0.1) calc(100% - var(--bleed) * 0.2),
          transparent
        );
      mask-composite: intersect;
    }
  }

  /* On phones the last list's fade stops at the page's bottom padding,
     since reaching past it would make the page scroll on into empty
     space. */
  @media (max-width: 720px) {
    .backing:last-child::before {
      bottom: -5rem;
    }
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
