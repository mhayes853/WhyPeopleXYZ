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
    class="absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,rgb(255_181_71/0.55),rgb(167_139_250/0.3)_40%,rgb(255_214_160/0.08)_75%,transparent)]"
    aria-hidden="true"
  ></div>
  <div>
    <h2
      class="m-0 flex items-center gap-2.5 font-mono text-[0.7em] font-medium tracking-[0.18em] text-accent uppercase"
    >
      <span
        class="inline-block size-1.5 rotate-45 bg-accent shadow-[0_0_10px_rgb(255_181_71/0.9)]"
        aria-hidden="true"
      ></span>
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
