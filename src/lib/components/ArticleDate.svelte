<!--
  @component
  The date the page was written, in muted text beside the reading time
  capsule. The date comes from the page's date line via context, so a
  page without one shows nothing.
-->
<script lang="ts">
  import { getArticleDate } from "../article-date-context";
  import { calendarDate } from "../dates";

  const date = $derived.by(() => {
    const text = getArticleDate();
    return text ? calendarDate(text) : null;
  });
</script>

{#if date}
  <time
    class="ml-3.5 align-middle font-sans text-sm text-ink-muted tabular-nums"
    datetime={date.iso}>{date.long}</time
  >
{/if}
