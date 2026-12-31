<script lang="ts">
  import "../app.css";
  import { onMount, tick } from "svelte";
  import { beforeNavigate } from "$app/navigation";
  import { page, updated } from "$app/state";
  import ImageViewer from "#lib/components/ImageViewer.svelte";
  import NightSky from "#lib/components/effects/NightSky.svelte";
  import Radiance from "#lib/components/effects/Radiance.svelte";
  import Vista from "#lib/components/effects/Vista.svelte";
  import { readingHistory } from "#lib/reading-history.ts";
  import { theme } from "#lib/theme.svelte.ts";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();

  let radiance: Radiance;

  const kind = $derived(page.url.pathname === "/" ? "home" : "article");
  const planet = $derived(
    page.error || page.data.metadata?.planet === false ? null : kind,
  );

  onMount(() => {
    theme.passage = {
      cover: () => radiance.coverScene(),
      // The new background has to start before it can be shown.
      reveal: () => tick().then(() => radiance.revealScene()),
    };
    theme.start();
  });

  onMount(() => readingHistory.start());

  // A tab that's still open after a deploy keeps running the old code as it moves
  // between pages. Loading the next one in full brings in the new version.
  beforeNavigate(({ willUnload, to }) => {
    if (updated.current && !willUnload && to?.url) {
      location.href = to.url.href;
    }
  });
</script>

<!-- Neither shows until the page knows which look the visitor has. -->
{#if theme.current === "light"}
  <Vista pathname={page.url.pathname} />
{:else if theme.current === "dark"}
  <NightSky page={kind} {planet} />
{/if}

<!-- On iOS, the expanded toolbar floats over the end of the page without making
     it any taller, and lifts the fade above with it. The last thing on the page
     still has to scroll clear of both. -->
<div
  class="page relative isolate mx-auto box-border flex min-h-screen w-full max-w-[64rem] min-w-0 flex-col justify-start px-6 pb-28 max-[720px]:px-5 max-[720px]:pb-20 ios:pb-40"
>
  {@render children()}
</div>

<!-- Safari clips the fixed scenes at its bottom toolbar, so this gives it a
     solid edge. -->
<div
  class="pointer-events-none fixed inset-x-0 bottom-0 z-1 hidden h-3 bg-bg before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-[linear-gradient(transparent,var(--color-bg))] ios:block"
  aria-hidden="true"
></div>
<ImageViewer />
<Radiance bind:this={radiance} />
