<script lang="ts">
  import ArticlePage from "#lib/components/ArticlePage.svelte";
  import ReadingTime from "#lib/components/ReadingTime.svelte";
  import { readingHistory } from "#lib/reading-history.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<ArticlePage
  article={data.article}
  title="{data.note.title} — Global Notes"
  description={data.note.excerpt}
  nav={["about"]}
>
  <article>
    <h1 class="title">{data.note.title}</h1>
    <ReadingTime />
    <data.content />
  </article>

  {#snippet footer()}
    {#if data.newer || data.older}
      <nav
        class="mx-auto mt-16 flex w-full max-w-[42rem] items-start justify-between gap-6 border-t border-line pt-8 text-left"
        aria-label="More global notes"
      >
        {#each [{ label: "Newer", note: data.newer }, { label: "Older", note: data.older }] as link (link.label)}
          {#if link.note}
            <a
              class={[
                "group flex max-w-[45%] flex-col gap-1.5 text-ink hover:text-link-hover",
                link.label === "Older" && "ml-auto text-right",
              ]}
              href={link.note.path}
            >
              <span
                class="font-sans text-[0.75em] font-semibold tracking-[0.12em] text-ink-faint uppercase"
                >{link.label}
                {#if readingHistory.status(link.note.path) === "read"}
                  <span class="font-normal tracking-normal normal-case"
                    >· Read</span
                  >
                {/if}</span
              >
              <span
                class="leading-snug underline decoration-white/20 light:decoration-ink/25 decoration-1 underline-offset-4 group-hover:decoration-current"
                >{link.note.title}</span
              >
            </a>
          {/if}
        {/each}
      </nav>
    {/if}
  {/snippet}
</ArticlePage>
