<!--
  @component
  Shows how long the page takes to read, in a small glass pill, followed
  by the date the page was written when it has one. Both are computed at
  build time from the page's text and provided via context. How much is
  left while reading is shown by `ReadingBar`.
-->
<script lang="ts">
  import { getReadingMinutes } from "../reading-time-context";
  import ArticleDate from "./ArticleDate.svelte";

  const minutes = $derived(getReadingMinutes());
</script>

<p class="article-reading-time">
  <span
    class="glass-capsule inline-flex items-center rounded-full px-2.5 py-1 align-middle font-sans text-xs leading-none font-[520] text-ink-strong tabular-nums min-[721px]:px-3.5 min-[721px]:py-1.5 min-[721px]:text-sm"
    >{minutes ?? "--"} min read</span
  >
  <ArticleDate />
</p>
