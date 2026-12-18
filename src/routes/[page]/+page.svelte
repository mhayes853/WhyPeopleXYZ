<script lang="ts">
  import PageHead from "#lib/components/PageHead.svelte";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import PlanetBackdrop from "#lib/components/effects/PlanetBackdrop.svelte";
  import { navLinks } from "#lib/components/nav.ts";
  import { setArticleDate } from "#lib/article-date-context.ts";
  import {
    setReadingMinutes,
    setReadingProgress,
  } from "#lib/reading-time-context.ts";
  import { theme } from "#lib/theme.svelte.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  setReadingMinutes(() => data.readingMinutes);
  setArticleDate(() => data.date);
  setReadingProgress(() => data.metadata.progressBar !== false);
</script>

<PageHead
  title={data.metadata.title}
  description={data.metadata.description}
  path="/{data.slug}"
/>

{#if theme.current === "dark" && data.metadata.planet !== false}
  <PlanetBackdrop layout="article" />
{/if}

<SiteHeader links={navLinks(data.metadata.nav)} />

<data.content />
