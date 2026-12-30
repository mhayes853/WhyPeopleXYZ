<script lang="ts">
  import ArticleNeighbors from "#lib/components/ArticleNeighbors.svelte";
  import ArticlePage from "#lib/components/ArticlePage.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<ArticlePage
  article={data.article}
  title={data.metadata.title}
  description={data.metadata.description}
  nav={data.metadata.nav}
  progressBar={data.metadata.progressBar}
  planet={data.metadata.planet}
  tracked={data.metadata.tracked}
>
  <data.content />

  {#snippet footer()}
    {#if data.neighbors}
      <ArticleNeighbors {...data.neighbors} />
    {/if}
  {/snippet}
</ArticlePage>
