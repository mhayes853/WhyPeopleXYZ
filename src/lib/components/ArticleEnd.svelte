<!--
  @component
  The line that ends an article. A hollow crystal appears in the middle of
  it once the article has been read. Its space is kept from the start, so
  that nothing moves under the reader when it does.
-->
<script lang="ts">
  import { getArticle } from "../article-context";
  import { shortDate } from "../dates";
  import { readingHistory } from "../reading-history";
  import CrystalOutline from "./CrystalOutline.svelte";

  let {
    line,
  }: {
    /** Whether to show the line even before the article has been read. */
    line: boolean;
  } = $props();

  const path = $derived(getArticle()?.path ?? "");
  const readAt = $derived(readingHistory.readAt(path));

  // The article was read on this visit if that's when it became read.
  let opened = $state<{ path: string; at: number }>();
  $effect(() => {
    opened = { path, at: Date.now() };
  });
  const justRead = $derived(
    readAt && opened?.path === path && readAt.getTime() >= opened.at,
  );
</script>

<div
  class={[
    "mx-auto mt-16 flex h-8 w-full max-w-[42rem] items-center font-sans text-base transition-opacity duration-700 motion-reduce:transition-none",
    !line && !readAt && "opacity-0",
  ]}
>
  <span class="h-px grow bg-line"></span>
  {#if readAt}
    <span
      class="mark mx-4 inline-flex items-center gap-2.5 whitespace-nowrap text-ink-strong"
    >
      <CrystalOutline class="h-7 w-auto" />
      {justRead ? "Read just now" : `Read ${shortDate(readAt)}`}
    </span>
    <span class="h-px grow bg-line"></span>
  {/if}
</div>

<style>
  .mark {
    animation: appear 700ms ease-out;
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }
</style>
