<script lang="ts">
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
</ArticlePage>
