<script lang="ts">
  import "../app.css";
  import { beforeNavigate, onNavigate } from "$app/navigation";
  import { page, updated } from "$app/state";
  import ImageViewer from "#lib/components/ImageViewer.svelte";
  import Nebula from "#lib/components/effects/Nebula.svelte";
  import Radiance from "#lib/components/effects/Radiance.svelte";
  import Starfield from "#lib/components/effects/Starfield.svelte";
  import Vista from "#lib/components/effects/Vista.svelte";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();

  const isGlobalNotes = (pathname: string) =>
    pathname === "/global-notes" || pathname.startsWith("/global-notes/");
  const dusk = $derived(isGlobalNotes(page.url.pathname));

  let radiance: Radiance;

  // Going between space and the vista at dusk passes through a burst of
  // light: the new page goes in once the screen is white, and comes out of
  // the dark after.
  onNavigate(({ from, to, willUnload, complete }) => {
    if (willUnload || !from || !to) return;
    if (isGlobalNotes(from.url.pathname) === isGlobalNotes(to.url.pathname)) {
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return radiance.cover().then(() => {
      const reveal = () => radiance.reveal();
      complete.then(reveal, reveal);
    });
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

<!-- Space behind every page but the global notes, which look out over a
     city at dusk; the home page gets a brighter sky, more stars and drifting
     motes of light. -->
{#if dusk}
  <Vista />
{:else}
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
