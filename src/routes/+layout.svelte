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

<div
  class="page relative isolate mx-auto box-border flex min-h-screen w-full max-w-[64rem] min-w-0 flex-col justify-start px-6 pb-28 max-[720px]:px-5 max-[720px]:pb-20"
>
  {@render children()}
</div>

<div class="toolbar-edge" aria-hidden="true"></div>
<ImageViewer />
<Radiance bind:this={radiance} />

<style>
  .toolbar-edge {
    display: none;
  }

  @supports (-webkit-touch-callout: none) {
    /* Safari clips the fixed scenes at its bottom toolbar, so this gives it a
       solid edge. */
    .toolbar-edge {
      display: block;
      position: fixed;
      inset-inline: 0;
      bottom: 0;
      z-index: 1;
      height: 12px;
      background-color: var(--color-bg);
      pointer-events: none;
    }

    .toolbar-edge::before {
      content: "";
      position: absolute;
      inset-inline: 0;
      bottom: 100%;
      height: 2.5rem;
      background: linear-gradient(transparent, var(--color-bg));
    }

    /* The expanded toolbar floats over the end of the page without making it
       any taller, and lifts the fade above with it. The last thing on the page
       still has to scroll clear of both. */
    .page {
      padding-bottom: calc(5.25rem + 2.5rem + 12px + 1.5rem);
    }

    :global(html) {
      scroll-padding-bottom: calc(2.5rem + 12px);
    }
  }
</style>
