<script lang="ts">
  import { getArticle } from "../article-context";
  import { calendarDate } from "../dates";

  const date = $derived.by(() => {
    const text = getArticle()?.date;
    return text ? calendarDate(text) : null;
  });
</script>

{#if date}
  <time
    class="ml-3.5 align-middle font-sans text-sm text-ink-muted tabular-nums"
    datetime={date.iso}>{date.long}</time
  >
{/if}
