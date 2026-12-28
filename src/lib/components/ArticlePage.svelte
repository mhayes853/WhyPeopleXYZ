<!--
  @component
  The page around an article, shared by the standalone pages and the global
  notes: its head tags, header and planet, and the reading bar. It also
  provides the article's details to the components within it. The article
  itself is an `<article>` element among the children, and `footer` goes
  after it.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { setArticle, type Article } from "../article-context";
  import { theme } from "../theme.svelte.ts";
  import PlanetBackdrop from "./effects/PlanetBackdrop.svelte";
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
    planet = true,
    children,
    footer,
  }: {
    article: Article;
    /** Used for the `<title>` and social cards. */
    title: string;
    description: string;
    /** Links shown at the top of the page. */
    nav: NavLinkName[];
    /** Whether to show the reading bar. */
    progressBar?: boolean;
    /** Whether the planet rises beside the page by night. */
    planet?: boolean;
    children: Snippet;
    footer?: Snippet;
  } = $props();

  setArticle(() => article);
</script>

<PageHead {title} {description} path={article.path} />

{#if theme.current === "dark" && planet}
  <PlanetBackdrop layout="article" />
{/if}

{#if progressBar}
  <!-- Keyed so that it follows the new article when moving between pages. -->
  {#key article.path}
    <ReadingBar minutes={article.readingMinutes} />
  {/key}
{/if}

<SiteHeader links={navLinks(nav)} />

{@render children()}

{@render footer?.()}
