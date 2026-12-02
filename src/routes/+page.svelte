<script lang="ts">
  import emailIcon from "#lib/assets/email-icon.svg";
  import githubMark from "#lib/assets/github-mark.svg";
  import rssIcon from "#lib/assets/rss-icon.svg";
  import PageHead from "#lib/components/PageHead.svelte";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import ArticleCard from "#lib/components/home/ArticleCard.svelte";
  import ContactLink from "#lib/components/home/ContactLink.svelte";
  import HeroVisual from "#lib/components/home/HeroVisual.svelte";
  import HomeList from "#lib/components/home/HomeList.svelte";
  import { navLinks } from "#lib/components/nav.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<PageHead
  title="Matthew Hayes, unverified human"
  description="By trade, I build apps and developer tools for iOS and Android, but my true motives lie further. Wouldn't it be fun for you to deduce those yourself?"
  path="/"
/>

<SiteHeader links={navLinks(["about", "globalNotes"])} />

<section
  class="mt-10 mb-24 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-20 text-left max-[860px]:mt-6 max-[860px]:mb-16 max-[860px]:grid-cols-1 max-[860px]:gap-y-14"
>
  <div class="max-w-[34rem] max-[860px]:order-2">
    <h1 class="mt-0 mb-5 text-[clamp(2.6rem,1.8rem+3.6vw,4.25rem)]">
      Matthew Hayes
    </h1>
    <p class="mt-0 mb-5 text-[1.12em] leading-relaxed text-ink">
      Writings about software, systems, and mediums.
    </p>
    <p class="mt-0 mb-4 text-ink-muted">
      See <a href="/about">about</a> for more information about me.
    </p>
    <p class="m-0 text-ink-muted">
      Writings displayed prominently on this page come infrequently. For more
      frequent and borderline insane stuff, see
      <a href="/global-notes">global notes</a>.
    </p>
  </div>
  <div class="w-[21.25rem] max-[860px]:order-1 max-[860px]:w-full">
    <HeroVisual />
  </div>
</section>

<div class="flex w-full flex-col gap-y-16">
  {#each data.sections as section (section.title)}
    <HomeList title={section.title} description={section.description}>
      {#each section.cards as card (card.slug)}
        <ArticleCard
          href="/{card.slug}"
          title={card.title}
          subtitle={card.subtitle}
          date={card.date}
        />
      {/each}
    </HomeList>
  {/each}

  <HomeList
    title="Informal Stuffs"
    description="Loose things and thoughts I haven't formalized elsewhere."
  >
    <ArticleCard
      href="/global-notes"
      title="Global Notes"
      subtitle="Ideas in my head that I don't have time to formally write about, and that are not easily expressible on social media."
    />
    {#if data.recentGlobalNotes.length > 0}
      <div
        class="mt-3 flex flex-col gap-1 rounded-2xl border border-line bg-surface/60 px-5 py-4"
      >
        <p
          class="mt-0 mb-1 text-[0.75em] font-semibold tracking-[0.12em] text-ink-faint uppercase"
        >
          Recent Global Notes
        </p>
        {#each data.recentGlobalNotes as note (note.slug)}
          <a
            class="group flex items-baseline justify-between gap-4 py-1.5 text-ink hover:text-link-hover"
            href="/global-notes/{note.slug}"
          >
            <span
              class="text-[0.95em] underline decoration-white/20 decoration-1 underline-offset-4 transition-colors group-hover:decoration-current"
              >{note.title}</span
            >
            <span
              class="shrink-0 text-[0.8em] whitespace-nowrap text-ink-faint tabular-nums"
              >{note.date}</span
            >
          </a>
        {/each}
      </div>
    {/if}
  </HomeList>

  <HomeList
    title="Contact Info"
    description="Important links if you want to contact me."
  >
    <ContactLink
      href="https://github.com/mhayes853"
      label="mhayes853"
      alt="GitHub"
      icon={githubMark}
    />
    <ContactLink
      href="mailto:matthewha853@gmail.com"
      label="matthewha853@gmail.com"
      alt="Email"
      icon={emailIcon}
    />
  </HomeList>

  <HomeList title="Subscribe">
    <ContactLink href="/rss.xml" label="RSS Feed" alt="RSS" icon={rssIcon} />
  </HomeList>
</div>
