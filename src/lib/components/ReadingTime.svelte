<script lang="ts">
  import { getArticle } from "../article-context";
  import ArticleDate from "./ArticleDate.svelte";
  import ArticleRead from "./ArticleRead.svelte";

  const minutes = $derived(getArticle()?.readingMinutes);
</script>

<p class="article-reading-time mt-[1.1em] mb-[2.25em]">
  <span
    class="glass-capsule inline-flex items-center rounded-full px-2.5 py-1 align-middle font-sans text-xs leading-none font-[520] text-ink-strong tabular-nums min-[721px]:px-3.5 min-[721px]:py-1.5 min-[721px]:text-sm"
    >{minutes ?? "--"} min read</span
  >
  <ArticleDate />
  <ArticleRead />
</p>
