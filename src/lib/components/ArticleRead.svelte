<!--
  @component
  When the visitor read the article, in muted text after its date. Shows
  nothing until they have.
-->
<script lang="ts">
  import { getArticle } from "../article-context";
  import { shortDate } from "../dates";
  import { readingHistory } from "../reading-history";
  import CrystalChecked from "./CrystalChecked.svelte";

  const readAt = $derived.by(() => {
    const article = getArticle();
    return article && readingHistory.readAt(article.path);
  });
</script>

{#if readAt}
  <span
    class="ml-3.5 inline-flex items-center gap-1.5 align-middle font-sans text-sm whitespace-nowrap text-ink-muted tabular-nums"
  >
    <CrystalChecked class="h-[1.5em] w-auto" />
    Read {shortDate(readAt)}
  </span>
{/if}
