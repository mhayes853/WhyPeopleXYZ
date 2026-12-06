<!--
  @component
  A titled list on the home page. On wide screens the title and description sit
  in a left column beside the list.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    description,
    children,
  }: { title: string; description?: string; children: Snippet } = $props();
</script>

<section
  class="relative grid w-full grid-cols-[14rem_minmax(0,1fr)] gap-x-12 gap-y-4 pt-10 text-left max-[860px]:grid-cols-1"
>
  <div
    class="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgb(124_216_255/0.5),rgb(157_125_255/0.35)_40%,rgb(170_185_255/0.08)_75%,transparent)]"
    aria-hidden="true"
  ></div>
  <div>
    <h2
      class="m-0 flex items-center gap-2.5 font-label text-[0.7em] font-normal tracking-[0.2em] text-accent-soft uppercase"
    >
      <!-- A small four-pointed star. -->
      <svg
        class="size-3.5 shrink-0 text-accent drop-shadow-[0_0_6px_rgb(255_47_79/0.9)]"
        viewBox="0 0 16 16"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M8 0 C8.6 5.2 10.8 7.4 16 8 C10.8 8.6 8.6 10.8 8 16 C7.4 10.8 5.2 8.6 0 8 C5.2 7.4 7.4 5.2 8 0 Z"
        />
      </svg>
      {title}
    </h2>
    {#if description}
      <p class="mt-2 mb-0 text-[0.92em] leading-normal text-ink-muted">
        {description}
      </p>
    {/if}
  </div>
  <div class="flex w-full flex-col justify-start gap-y-1">
    {@render children()}
  </div>
</section>
