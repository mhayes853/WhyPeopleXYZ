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
  class="grid w-full grid-cols-[14rem_minmax(0,1fr)] gap-x-12 gap-y-4 border-t border-line pt-9 text-left max-[860px]:grid-cols-1"
>
  <div>
    <h2
      class="m-0 text-[0.78em] font-semibold tracking-[0.12em] text-accent uppercase"
    >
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
