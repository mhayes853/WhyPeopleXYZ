<script lang="ts">
  import emailIcon from "#lib/assets/email-icon.svg";
  import githubMark from "#lib/assets/github-mark.svg";
  import linkedinLogo from "#lib/assets/linkedin-logo.svg";
  import rssIcon from "#lib/assets/rss-icon.svg";
  import xLogo from "#lib/assets/x-logo.svg";
  import PageHead from "#lib/components/PageHead.svelte";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import PlanetBackdrop from "#lib/components/effects/PlanetBackdrop.svelte";
  import ArticleCard from "#lib/components/home/ArticleCard.svelte";
  import ContactLink from "#lib/components/home/ContactLink.svelte";
  import HeroVisual from "#lib/components/home/HeroVisual.svelte";
  import HomeList from "#lib/components/home/HomeList.svelte";
  import { navLinks } from "#lib/components/nav.ts";
  import { theme } from "#lib/theme.svelte.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  // In order of preference.
  const contacts = [
    {
      label: "Email",
      title: "matthewha853@gmail.com",
      href: "mailto:matthewha853@gmail.com",
      icon: emailIcon,
    },
    {
      label: "X",
      title: "@whypeopledev on X (Twitter)",
      href: "https://x.com/whypeopledev",
      icon: xLogo,
    },
    {
      label: "GitHub",
      title: "mhayes853 on GitHub",
      href: "https://github.com/mhayes853",
      icon: githubMark,
    },
    {
      label: "LinkedIn",
      title: "Matthew Hayes on LinkedIn",
      href: "https://www.linkedin.com/in/matthew-hayes-785572229/",
      icon: linkedinLogo,
    },
  ];
  const mask = (icon: string) => `url("${icon}") center / contain no-repeat`;
</script>

<PageHead
  title="Matthew Hayes, circling"
  description="By trade, I build apps and developer tools for iOS and Android, but my true motives lie further. Wouldn't it be fun for you to deduce those yourself?"
  path="/"
/>

<!-- The planet is part of space, so it only rises by night. -->
{#if theme.current === "dark"}
  <PlanetBackdrop />
{/if}

<div class="relative z-10">
  <SiteHeader links={navLinks(["about", "globalNotes"])} />
</div>

<section
  class="relative z-10 mt-14 mb-36 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-20 text-left max-[860px]:mt-14 max-[860px]:mb-24 max-[860px]:grid-cols-1 max-[860px]:gap-y-20"
>
  <div class="max-w-[34rem] max-[860px]:order-2">
    <h1
      class="hero-name mt-0 text-[clamp(3rem,1.9rem+4.4vw,5.4rem)] leading-[0.95]"
    >
      Matthew Hayes
    </h1>
    <p
      class="mt-0 mb-6 animate-rise font-display text-[1.3em] leading-snug font-normal text-ink-strong [animation-delay:120ms]"
    >
      Writings about software, systems, and mediums.
    </p>
    <p class="mt-0 mb-4 animate-rise text-ink-muted [animation-delay:240ms]">
      See <a href="/about">about</a> for more information about me.
    </p>
    <p class="m-0 animate-rise text-ink-muted [animation-delay:340ms]">
      Writings displayed prominently on this page come infrequently because
      they are polished. For more frequent and less polished stuff, see
      <a href="/global-notes">global notes</a>.
    </p>
    <section
      class="mt-10 animate-rise [animation-delay:440ms]"
      aria-labelledby="contact"
    >
      <h2
        id="contact"
        class="m-0 font-label text-[0.68em] font-normal tracking-[0.2em] text-accent-soft uppercase"
      >
        Contact
      </h2>
      <p class="mt-1.5 mb-3.5 text-[0.85em] text-ink-faint">
        Email and Twitter preferred, LinkedIn only if you really insist.
      </p>
      <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
        {#each contacts as contact (contact.label)}
          <li>
            <a
              class="flex items-center gap-2 rounded-full border border-line bg-surface/50 py-1.5 pr-3.5 pl-3 text-[0.85em] font-medium text-ink backdrop-blur-md transition-colors hover:border-accent/50 hover:text-link-hover"
              href={contact.href}
              title={contact.title}
            >
              <span
                class="size-3.5 shrink-0 bg-current"
                style:mask={mask(contact.icon)}
                style:-webkit-mask={mask(contact.icon)}
                aria-hidden="true"
              ></span>
              {contact.label}
            </a>
          </li>
        {/each}
      </ul>
    </section>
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
        class="mt-3 flex flex-col gap-1 rounded-2xl border border-line bg-surface/60 px-5 py-4 shadow-[inset_0_1px_0_rgb(200_210_255/0.06)] backdrop-blur-md"
      >
        <p
          class="mt-0 mb-1 font-label text-[0.68em] tracking-[0.18em] text-ink-faint uppercase"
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
              class="shrink-0 font-label text-[0.7em] whitespace-nowrap text-ink-faint"
              >{note.date}</span
            >
          </a>
        {/each}
      </div>
    {/if}
  </HomeList>

  <HomeList title="Subscribe">
    <ContactLink href="/rss.xml" label="RSS Feed" alt="RSS" icon={rssIcon} />
  </HomeList>
</div>

<style>
  .hero-name {
    /* The gradient fill only covers the element's box, and the tight leading
       would clip the tail of the "y", so pad the bottom to make room. */
    padding-bottom: 0.14em;
    margin-bottom: calc(1.5rem - 0.14em);
    font-weight: 700;
    letter-spacing: -0.045em;
    color: transparent;
    background-image:
      linear-gradient(
        105deg,
        transparent 40%,
        rgb(255 255 255 / 0.85) 50%,
        transparent 60%
      ),
      linear-gradient(
        100deg,
        #ffffff 20%,
        #dfe4ff 50%,
        #e0c8ff 68%,
        #ff8c9c 100%
      );
    background-size:
      250% 100%,
      100% 100%;
    background-repeat: no-repeat;
    background-clip: text;
    -webkit-background-clip: text;
    filter: drop-shadow(0 0 30px rgb(140 130 255 / 0.35));
    animation:
      name-in 1s cubic-bezier(0.2, 0.7, 0.1, 1) both,
      shimmer 7s ease-in-out 1.2s infinite;
  }

  @keyframes name-in {
    from {
      opacity: 0;
      transform: translateY(16px);
      filter: blur(10px) drop-shadow(0 0 30px rgb(140 130 255 / 0));
    }
    to {
      opacity: 1;
      transform: none;
      filter: drop-shadow(0 0 30px rgb(140 130 255 / 0.35));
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

  /* By day, the name is deep ink running into the logo's red, and the
     sweep of light is a pale shine. */
  :global([data-theme="light"]) .hero-name {
    background-image:
      linear-gradient(
        105deg,
        transparent 40%,
        rgb(255 255 255 / 0.7) 50%,
        transparent 60%
      ),
      linear-gradient(
        100deg,
        #0b0f1d 20%,
        #26305a 50%,
        #5b3fd0 72%,
        #c8102e 100%
      );
    filter: none;
    animation:
      name-in-light 1s cubic-bezier(0.2, 0.7, 0.1, 1) both,
      shimmer 7s ease-in-out 1.2s infinite;
  }

  @keyframes name-in-light {
    from {
      opacity: 0;
      transform: translateY(16px);
      filter: blur(10px);
    }
    to {
      opacity: 1;
      transform: none;
      filter: none;
    }
  }

  /* Stacked under the photo, the name sits on one line, where the gradient
     reads as uneven. It's plain ink there, without the sweep of light. */
  @media (max-width: 860px) {
    .hero-name {
      color: var(--color-ink-strong);
      background: none;
      animation: name-in 1s cubic-bezier(0.2, 0.7, 0.1, 1) both;
    }

    :global([data-theme="light"]) .hero-name {
      background: none;
      animation: name-in-light 1s cubic-bezier(0.2, 0.7, 0.1, 1) both;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hero-name,
    :global([data-theme="light"]) .hero-name {
      animation: none;
    }
  }
</style>
