<!--
  @component
  A titled list on the home page. On wide screens the title and description sit
  in a left column beside the list. The divider shows the essay count when
  the list is a collection of essays.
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

<section class="w-full text-left">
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
