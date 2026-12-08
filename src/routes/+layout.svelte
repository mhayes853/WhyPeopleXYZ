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
  const daytime = $derived(isGlobalNotes(page.url.pathname));

  let radiance: Radiance;

  // Going between space and the daytime vista passes through a burst of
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
     city by day; the home page gets a brighter sky, more stars and drifting
     motes of light. -->
{#if daytime}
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

<!-- Over the bright vista, the page sits on a pane of dark glass so the
     writing stays easy to read. -->
<div
  class={[
    "relative isolate mx-auto box-border flex w-full max-w-[64rem] min-w-0 flex-col justify-start px-6 pb-28 max-[720px]:pb-20",
    daytime
      ? "my-8 min-h-[calc(100vh-4rem)] rounded-[28px] border border-white/10 bg-[rgb(6_9_20/0.78)] shadow-[0_24px_80px_rgb(4_8_20/0.35)] backdrop-blur-xl max-[1088px]:mx-4 max-[1088px]:w-auto max-[720px]:mx-1.5 max-[720px]:my-1.5 max-[720px]:min-h-[calc(100vh-0.75rem)] max-[720px]:rounded-[20px] max-[720px]:px-3.5"
      : "min-h-screen max-[720px]:px-5",
  ]}
>
  {@render children()}
</div>

<ImageViewer />
<Radiance bind:this={radiance} />
