<script lang="ts">
  import emailIcon from "#lib/assets/email-icon.svg";
  import githubMark from "#lib/assets/github-mark.svg";
  import rssIcon from "#lib/assets/rss-icon.svg";
  import PageHead from "#lib/components/PageHead.svelte";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import ArticleCard from "#lib/components/home/ArticleCard.svelte";
  import ContactLink from "#lib/components/home/ContactLink.svelte";
  import HeroBackdrop from "#lib/components/home/HeroBackdrop.svelte";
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

<HeroBackdrop />

<div class="relative z-10">
  <SiteHeader links={navLinks(["about", "globalNotes"])} />
</div>

<section
  class="relative z-10 mt-14 mb-36 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-20 text-left max-[860px]:mt-14 max-[860px]:mb-24 max-[860px]:grid-cols-1 max-[860px]:gap-y-20"
>
  <div class="max-w-[34rem] max-[860px]:order-2">
    <h1
      class="hero-name mt-0 mb-6 text-[clamp(3rem,1.9rem+4.4vw,5.25rem)] leading-[0.98]"
    >
      Matthew Hayes
    </h1>
    <p
      class="mt-0 mb-6 animate-rise font-display text-[1.3em] leading-snug text-ink-strong italic [animation-delay:120ms]"
    >
      Writings about software, systems, and mediums.
    </p>
    <p class="mt-0 mb-4 animate-rise text-ink-muted [animation-delay:240ms]">
      See <a href="/about">about</a> for more information about me.
    </p>
    <p class="m-0 animate-rise text-ink-muted [animation-delay:340ms]">
      Writings displayed prominently on this page come infrequently. For more
      frequent and borderline insane stuff, see
      <a href="/global-notes">global notes</a>.
    </p>
  </div>
  <div class="w-[21.25rem] max-[860px]:order-1 max-[860px]:w-full">
    <HeroVisual />
  </div>
</section>

<div class="relative z-10 flex w-full flex-col gap-y-16">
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
        class="mt-3 flex flex-col gap-1 rounded-2xl border border-line bg-surface/70 px-5 py-4 shadow-[inset_0_1px_0_rgb(255_220_160/0.06)]"
      >
        <p
          class="mt-0 mb-1 font-mono text-[0.68em] font-medium tracking-[0.16em] text-ink-faint uppercase"
        >
          Recent Global Notes
        </p>
        {#each data.recentGlobalNotes as note (note.slug)}
          <a
            class="group flex items-baseline justify-between gap-4 py-1.5 text-ink hover:text-link-hover"
            href="/global-notes/{note.slug}"
          >
            <span
              class="text-[0.95em] underline decoration-accent/25 decoration-1 underline-offset-4 transition-colors group-hover:decoration-current"
              >{note.title}</span
            >
            <span
              class="shrink-0 font-mono text-[0.72em] whitespace-nowrap text-ink-faint"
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

<style>
  .hero-name {
    font-weight: 650;
    font-variation-settings:
      "SOFT" 100,
      "opsz" 144;
    letter-spacing: -0.035em;
    color: transparent;
    background-image:
      linear-gradient(
        105deg,
        transparent 40%,
        rgb(255 255 255 / 0.85) 50%,
        transparent 60%
      ),
      linear-gradient(
        180deg,
        #fffaf0 8%,
        #ffe0a0 45%,
        #ffb24f 75%,
        #ff7a2f 100%
      );
    background-size:
      250% 100%,
      100% 100%;
    background-repeat: no-repeat;
    background-clip: text;
    -webkit-background-clip: text;
    filter: drop-shadow(0 0 28px rgb(255 160 60 / 0.35));
    animation:
      name-in 1s cubic-bezier(0.2, 0.7, 0.1, 1) both,
      shimmer 7s ease-in-out 1.2s infinite;
  }

  @keyframes name-in {
    from {
      opacity: 0;
      transform: translateY(16px);
      filter: blur(10px) drop-shadow(0 0 28px rgb(255 160 60 / 0));
    }
    to {
      opacity: 1;
      transform: none;
      filter: drop-shadow(0 0 28px rgb(255 160 60 / 0.35));
    }
  }

  @keyframes shimmer {
    0%,
    35% {
      background-position:
        160% 0,
        0 0;
    }
    75%,
    100% {
      background-position:
        -60% 0,
        0 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hero-name {
      animation: none;
    }
  }
</style>
