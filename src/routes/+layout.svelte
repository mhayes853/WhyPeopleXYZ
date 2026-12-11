<script lang="ts">
  import "../app.css";
  import { onMount, tick } from "svelte";
  import { beforeNavigate } from "$app/navigation";
  import { page, updated } from "$app/state";
  import ImageViewer from "#lib/components/ImageViewer.svelte";
  import Nebula from "#lib/components/effects/Nebula.svelte";
  import Radiance from "#lib/components/effects/Radiance.svelte";
  import Starfield from "#lib/components/effects/Starfield.svelte";
  import Vista from "#lib/components/effects/Vista.svelte";
  import { theme } from "#lib/theme.svelte.ts";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();

  let radiance: Radiance;

  // Switching between night and day passes through a burst of light: the
  // look changes once the screen is white, and the page comes out of the
  // dark after, once the new background has had a chance to start.
  onMount(() => {
    theme.passage = {
      cover: () => radiance.cover(),
      reveal: () => tick().then(() => radiance.reveal()),
    };
    theme.start();
  });

  // After a new deploy, a tab that's been open a while still runs the old
  // code, and moving between pages it already loaded keeps it, so new
  // features never show up. Load the next page in full instead, which
  // brings in the new version. SvelteKit checks for one whenever the tab
  // regains focus.
  beforeNavigate(({ willUnload, to }) => {
    if (updated.current && !willUnload && to?.url) {
      location.href = to.url.href;
    }
  });
</script>

<!-- By night, space behind every page, with a brighter sky, more stars and
     drifting motes of light on the home page; by day, a view over a city.
     Both wait until the page knows which look the visitor has. -->
{#if theme.current === "light"}
  <Vista />
{:else if theme.current === "dark"}
  {#key page.url.pathname === "/"}
    <Nebula intensity={page.url.pathname === "/" ? 1 : 0.6} />
    <Starfield
      density={page.url.pathname === "/" ? 1 : 0.7}
      motes={page.url.pathname === "/" ? 18 : 0}
    />
  {/key}
{/if}

<div
  class="relative isolate mx-auto box-border flex min-h-screen w-full max-w-[64rem] min-w-0 flex-col justify-start px-6 pb-28 max-[720px]:px-5 max-[720px]:pb-20"
>
  {@render children()}
</div>

<ImageViewer />
<Radiance bind:this={radiance} />
