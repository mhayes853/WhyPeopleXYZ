<!--
  @component
  A titled list on the home page. On wide screens the title and description sit
  in a left column beside the list. `count`, how many pieces the list holds,
  sits in a bubble after the title.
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

<section
  class="relative grid w-full grid-cols-[16rem_minmax(0,1fr)] gap-x-12 gap-y-4 pt-10 text-left max-[860px]:grid-cols-1"
>
  <div
    class="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgb(255_74_99/0.55),rgb(255_74_99/0.12)_70%,transparent)]"
    aria-hidden="true"
  ></div>
  <div>
    <h2
      class="m-0 font-display text-[1.85rem] leading-[1.1] font-semibold tracking-[-0.02em] text-ink-strong"
    >
      {title}
      {#if count !== undefined}
        <span
          class="relative -top-[0.15em] ml-1 inline-grid h-[1.35rem] min-w-[1.35rem] place-items-center rounded-full border border-line bg-surface/70 px-1.5 align-middle font-sans text-[0.75rem] font-semibold tracking-normal text-accent-soft backdrop-blur-md light:bg-white/70"
          >{count}</span
        >
      {/if}
    </h2>
    {#if description}
      <p class="mt-3 mb-0 text-[0.92em] leading-normal text-ink-muted">
        {description}
      </p>
    {/if}
  </div>
  <div class="flex w-full flex-col justify-start gap-y-1">
    {@render children()}
  </div>
</section>
