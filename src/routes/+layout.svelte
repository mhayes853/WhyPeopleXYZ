<script lang="ts">
  import "../app.css";
  import { page } from "$app/state";
  import EmberField from "#lib/components/effects/EmberField.svelte";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();
</script>

{#if page.url.pathname !== "/"}
  <!-- A faint drift of sparks behind the header of every other page. -->
  <div
    class="pointer-events-none absolute inset-x-0 top-0 z-0 h-[26rem] [mask-image:linear-gradient(180deg,#000_30%,transparent)]"
    aria-hidden="true"
  >
    <EmberField mode="ambient" density={0.6} class="size-full" />
  </div>
{/if}

<div
  class="relative isolate mx-auto box-border flex min-h-screen w-full max-w-[64rem] min-w-0 flex-col justify-start px-6 pb-28 max-[720px]:px-5 max-[720px]:pb-20"
>
  {@render children()}
</div>
