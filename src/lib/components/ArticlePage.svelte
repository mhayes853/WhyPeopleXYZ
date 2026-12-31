<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import { setArticle, type Article } from "../article-context";
  import { readingHistory } from "../reading-history";
  import { trackReading } from "../track-reading";
  import { navLinks, type NavLinkName } from "./nav";
  import PageHead from "./PageHead.svelte";
  import ReadingBar from "./ReadingBar.svelte";
  import SiteHeader from "./SiteHeader.svelte";

  let {
    article,
    title,
    description,
    nav,
    progressBar = true,
    tracksReading = true,
    children,
    footer,
  }: {
    article: Article;
    title: string;
    description: string;
    nav: NavLinkName[];
    progressBar?: boolean;
    tracksReading?: boolean;
    children: Snippet;
    footer?: Snippet;
  } = $props();

  setArticle(() => article);

  $effect(() => {
    const { path, words } = article;
    const element = document.querySelector("article");
    if (!tracksReading || !element) return;
    return untrack(() => {
      readingHistory.view(path);
      if (readingHistory.status(path) === "read") return;
      return trackReading(element, {
        words,
        spentBefore: readingHistory.secondsSpent(path),
        onpause: (seconds) => readingHistory.addTime(path, seconds),
        onread: () => readingHistory.finish(path),
      });
    });
  });
</script>

<PageHead {title} {description} path={article.path} />

{#if progressBar}
  <!-- So that it follows the new article when moving between pages. -->
  {#key article.path}
    <ReadingBar minutes={article.readingMinutes} />
  {/key}
{/if}

<SiteHeader links={navLinks(nav)} />

{@render children()}

{@render footer?.()}
