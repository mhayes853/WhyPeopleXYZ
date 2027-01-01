<script lang="ts">
  import { readingHistory } from "../reading-history";
  import type { Neighbors } from "../server/writings";
  import ArticleTimeline from "./ArticleTimeline.svelte";
  import ReadingMark from "./ReadingMark.svelte";

  let { newer, older }: Neighbors = $props();

  let pointedHref = $state<string | null>(null);

  // A link that's followed is replaced without the pointer leaving it.
  $effect(() => {
    void [newer, older];
    pointedHref = null;
  });
</script>

<nav
  class="relative z-10 mx-auto mt-16 flex w-full max-w-2xl items-start justify-between gap-6 border-t border-line pt-8 text-left"
  aria-label="More writings"
>
  {#each [{ label: "Newer", writing: newer }, { label: "Older", writing: older }] as link (link.label)}
    {#if link.writing}
      {@const status = readingHistory.status(link.writing.href)}
      <a
        class={[
          "group flex max-w-[45%] flex-col gap-1.5 text-ink hover:text-link-hover",
          link.label === "Older" && "ml-auto text-right",
        ]}
        href={link.writing.href}
        onpointerenter={({ pointerType }) => {
          if (pointerType !== "touch") pointedHref = link.writing!.href;
        }}
        onpointerleave={() => (pointedHref = null)}
      >
        <span
          class="font-sans text-[0.75em] font-semibold tracking-[0.12em] text-ink-faint uppercase"
          >{link.label}
          {#if status !== "unread"}
            <span class="sr-only">· {status === "read" ? "Read" : "Opened"}</span>
          {/if}</span
        >
        <span class="leading-snug">
          <!-- Pulled in, so that a crystal doesn't make its line any taller. -->
          <span class="relative -top-px -my-1.5 mr-2.5 inline-flex align-middle"
            ><ReadingMark {status} essay={link.writing.essay} /></span
          ><span
            class="relative underline decoration-white/20 light:decoration-ink/25 decoration-1 underline-offset-4 group-hover:decoration-current"
            >{link.writing.title}</span
          >
        </span>
      </a>
    {/if}
  {/each}
</nav>

<ArticleTimeline highlighted={pointedHref} />
