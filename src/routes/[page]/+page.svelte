<script lang="ts">
  import PageHead from "#lib/components/PageHead.svelte";
  import ReadingBar from "#lib/components/ReadingBar.svelte";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import PlanetBackdrop from "#lib/components/effects/PlanetBackdrop.svelte";
  import { navLinks } from "#lib/components/nav.ts";
  import { setArticleDate } from "#lib/article-date-context.ts";
  import { setReadingMinutes } from "#lib/reading-time-context.ts";
  import { theme } from "#lib/theme.svelte.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  setReadingMinutes(() => data.readingMinutes);
  setArticleDate(() => data.date);
</script>

<PageHead
  title={data.metadata.title}
  description={data.metadata.description}
  path="/{data.slug}"
/>

{#if theme.current === "dark" && data.metadata.planet !== false}
  <PlanetBackdrop layout="article" />
{/if}

{#if data.metadata.progressBar !== false}
  <!-- Keyed so that it follows the new article when moving between pages. -->
  {#key data.slug}
    <ReadingBar minutes={data.readingMinutes} />
  {/key}
{/if}

<SiteHeader links={navLinks(data.metadata.nav)} />

<data.content />
