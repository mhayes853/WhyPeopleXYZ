<!--
  @component
  The date the page was written, in muted text beside the reading time
  capsule. The date comes from the page's date line via context, so a
  page without one shows nothing.
-->
<script lang="ts">
  import { getArticleDate } from "../article-date-context";
  import { calendarDate } from "../dates";

  let { hidden = false }: { hidden?: boolean } = $props();

  const date = $derived.by(() => {
    const text = getArticleDate();
    return text ? calendarDate(text) : null;
  });
</script>

{#if date}
  <time
    class={[
      "article-date ml-3.5 align-middle font-sans text-sm text-ink-muted tabular-nums",
      hidden && "hidden-date",
    ]}
    datetime={date.iso}>{date.long}</time
  >
{/if}

<style>
  .article-date {
    display: inline-block;
    transition:
      opacity 240ms ease-out,
      transform 360ms cubic-bezier(0.2, 0.7, 0.1, 1),
      filter 240ms ease-out;
  }

  /* While the capsule is pinned, the date would float over the text. */
  .hidden-date {
    opacity: 0;
    transform: translateX(-0.5rem);
    filter: blur(4px);
  }

  @media (prefers-reduced-motion: reduce) {
    .article-date {
      transition: none;
    }
  }
</style>
