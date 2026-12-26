<script lang="ts">
  import PageHead from "#lib/components/PageHead.svelte";
  import ReadingBar from "#lib/components/ReadingBar.svelte";
  import ReadingTime from "#lib/components/ReadingTime.svelte";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import PlanetBackdrop from "#lib/components/effects/PlanetBackdrop.svelte";
  import { navLinks } from "#lib/components/nav.ts";
  import { setArticleDate } from "#lib/article-date-context.ts";
  import { setReadingMinutes } from "#lib/reading-time-context.ts";
  import { theme } from "#lib/theme.svelte.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  setReadingMinutes(() => data.note.readingMinutes);
  setArticleDate(() => data.note.date);
</script>

<PageHead
  title="{data.note.title} — Global Notes"
  description={data.note.excerpt}
  path="/global-notes/{data.note.slug}"
/>

{#if theme.current === "dark"}
  <PlanetBackdrop layout="article" />
{/if}

<!-- Keyed so that it follows the new article when moving between notes. -->
{#key data.note.slug}
  <ReadingBar minutes={data.note.readingMinutes} />
{/key}

<SiteHeader links={navLinks(["about", "globalNotes"])} />

<article>
  <h1 class="title">{data.note.title}</h1>
  <ReadingTime />
  <data.content />
</article>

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
          href="/global-notes/{link.note.slug}"
        >
          <span
            class="font-sans text-[0.75em] font-semibold tracking-[0.12em] text-ink-faint uppercase"
            >{link.label}</span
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
