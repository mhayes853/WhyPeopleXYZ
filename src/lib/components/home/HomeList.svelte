<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    description,
    children,
  }: {
    title: string;
    description?: string;
    children: Snippet;
  } = $props();
</script>

<section class="backing relative isolate w-full text-left">
  <div class="mb-8 flex items-center gap-3">
    <span
      class="h-[1.0625rem] w-[0.6875rem] bg-[linear-gradient(155deg,#ffabb3,#e0637a_75%)] [clip-path:polygon(25%_0,50%_5%,75%_0,75%_29%,100%_50%,75%_71%,75%_100%,25%_100%,25%_71%,0_50%,25%_29%)]"
      aria-hidden="true"
    ></span>
    <span
      class="h-px grow bg-linear-to-r from-ink/40 to-ink/15"
      aria-hidden="true"
    ></span>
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
  /* Just enough for the muted text to read over the planet's brightest band.
     It stops at the gutter's edge, since anything wider lets Safari scroll the
     page sideways. */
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
         past the page. */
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

  /* Fading the sides of a narrow gutter would only leave bright strips of
     planet down both edges. */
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

  /* Reaching past the page's bottom padding would make the page scroll on
     into empty space. */
  @media (max-width: 720px) {
    .backing:last-child::before {
      bottom: -5rem;
    }
  }

  /* Dark ink already reads on the pale daytime sky. */
  :global([data-theme="light"]) .backing::before {
    display: none;
  }
</style>
