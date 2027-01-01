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

  // Just enough for the muted text to read over the planet's brightest band.
  // It stops at the gutter's edge, since anything wider lets Safari scroll the
  // page sideways. Short of the edge on xl, so a scrollbar counted in 100vw
  // can't push it past the page. Reaching past the page's bottom padding on
  // narrow screens would make it scroll into empty space, and dark ink already
  // reads on the pale daytime sky.
  const backing = [
    "[--gutter:calc(1.5rem+max(0px,(100vw-64rem)/2))] max-[720px]:[--gutter:1.25rem] [--bleed:var(--gutter)] xl:[--bleed:calc(var(--gutter)-1rem)] [--feather:6rem]",
    "[--fade-y:linear-gradient(180deg,transparent,rgb(0_0_0/0.1)_calc(var(--feather)*0.2),rgb(0_0_0/0.33)_calc(var(--feather)*0.4),rgb(0_0_0/0.67)_calc(var(--feather)*0.6),rgb(0_0_0/0.9)_calc(var(--feather)*0.8),#000_var(--feather),#000_calc(100%-var(--feather)),rgb(0_0_0/0.9)_calc(100%-var(--feather)*0.8),rgb(0_0_0/0.67)_calc(100%-var(--feather)*0.6),rgb(0_0_0/0.33)_calc(100%-var(--feather)*0.4),rgb(0_0_0/0.1)_calc(100%-var(--feather)*0.2),transparent)]",
    // Fading the sides of a narrow gutter would only leave bright strips of
    // planet down both edges.
    "xl:[--fade-x:linear-gradient(90deg,transparent,rgb(0_0_0/0.1)_calc(var(--bleed)*0.2),rgb(0_0_0/0.33)_calc(var(--bleed)*0.4),rgb(0_0_0/0.67)_calc(var(--bleed)*0.6),rgb(0_0_0/0.9)_calc(var(--bleed)*0.8),#000_var(--bleed),#000_calc(100%-var(--bleed)),rgb(0_0_0/0.9)_calc(100%-var(--bleed)*0.8),rgb(0_0_0/0.67)_calc(100%-var(--bleed)*0.6),rgb(0_0_0/0.33)_calc(100%-var(--bleed)*0.4),rgb(0_0_0/0.1)_calc(100%-var(--bleed)*0.2),transparent)]",
    "before:pointer-events-none before:absolute before:inset-x-[calc(-1*var(--bleed))] before:inset-y-[calc(-1*var(--feather))] before:-z-1 before:bg-bg/45 before:[mask-image:var(--fade-y)] xl:before:[mask-image:var(--fade-y),var(--fade-x)] xl:before:mask-intersect max-[720px]:last:before:-bottom-20 light:before:hidden",
  ];
</script>

<section class={["relative isolate w-full text-left", backing]}>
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
