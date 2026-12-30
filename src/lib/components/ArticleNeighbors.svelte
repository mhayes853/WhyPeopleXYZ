<!--
  @component
  Links to what was written just before and after an article, essays and
  global notes alike, shown below it, over a timeline of everything written.
-->
<script lang="ts">
  import { readingHistory } from "../reading-history";
  import type { Neighbors } from "../server/writings";
  import ArticleTimeline from "./ArticleTimeline.svelte";

  let { newer, older }: Neighbors = $props();

  // The link being pointed at, which the timeline shows too.
  let hovered = $state<string | null>(null);

  // A link that's followed is replaced without the pointer leaving it.
  $effect(() => {
    void [newer, older];
    hovered = null;
  });
</script>

<nav
  class="relative z-10 mx-auto mt-16 flex w-full max-w-[42rem] items-start justify-between gap-6 border-t border-line pt-8 text-left"
  aria-label="More writings"
>
  {#each [{ label: "Newer", writing: newer }, { label: "Older", writing: older }] as link (link.label)}
    {#if link.writing}
      <a
        class={[
          "group flex max-w-[45%] flex-col gap-1.5 text-ink hover:text-link-hover",
          link.label === "Older" && "ml-auto text-right",
        ]}
        href={link.writing.href}
        onpointerenter={({ pointerType }) => {
          if (pointerType !== "touch") hovered = link.writing!.href;
        }}
        onpointerleave={() => (hovered = null)}
      >
        <span
          class="font-sans text-[0.75em] font-semibold tracking-[0.12em] text-ink-faint uppercase"
          >{link.label}
          {#if readingHistory.status(link.writing.href) === "read"}
            <span class="font-normal tracking-normal normal-case">· Read</span>
          {/if}</span
        >
        <span
          class="leading-snug underline decoration-white/20 light:decoration-ink/25 decoration-1 underline-offset-4 group-hover:decoration-current"
          >{link.writing.title}</span
        >
      </a>
    {/if}
  {/each}
</nav>

<ArticleTimeline highlighted={hovered} />
