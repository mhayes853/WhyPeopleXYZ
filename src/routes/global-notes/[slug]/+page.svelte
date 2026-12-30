<script lang="ts">
  import ArticleNeighbors from "#lib/components/ArticleNeighbors.svelte";
  import ArticlePage from "#lib/components/ArticlePage.svelte";
  import ReadingTime from "#lib/components/ReadingTime.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<ArticlePage
  article={data.article}
  title="{data.note.title} — Global Notes"
  description={data.note.excerpt}
  nav={["about"]}
>
  <article>
    <h1 class="title">{data.note.title}</h1>
    <ReadingTime />
    <data.content />
  </article>

  {#snippet footer()}
    {#if data.neighbors}
      <ArticleNeighbors {...data.neighbors} />
    {/if}
  {/snippet}
</ArticlePage>
