<script lang="ts">
  import emailIcon from "#lib/assets/email-icon.svg";
  import githubMark from "#lib/assets/github-mark.svg";
  import linkedinLogo from "#lib/assets/linkedin-logo.svg";
  import rssIcon from "#lib/assets/rss-icon.svg";
  import xLogo from "#lib/assets/x-logo.svg";
  import CrystalLogo from "#lib/components/CrystalLogo.svelte";
  import PageHead from "#lib/components/PageHead.svelte";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import ContactLink from "#lib/components/home/ContactLink.svelte";
  import HeroVisual from "#lib/components/home/HeroVisual.svelte";
  import HomeList from "#lib/components/home/HomeList.svelte";
  import Timeline from "#lib/components/home/Timeline.svelte";
  import { navLinks } from "#lib/components/nav.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const contactsByPreference = [
    {
      label: "Email",
      title: "matthewha853@gmail.com",
      href: "mailto:matthewha853@gmail.com",
      icon: emailIcon,
    },
    {
      label: "Twitter",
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

<div class="relative z-10">
  <SiteHeader links={navLinks(["about"])} />
</div>

<section
  class="relative z-10 mt-14 mb-36 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-20 text-left max-[860px]:mt-14 max-[860px]:mb-20 max-[860px]:grid-cols-1 max-[860px]:gap-y-20"
>
  <div class="max-w-[34rem] max-[860px]:order-2" data-intro>
    <!-- The gradient reads as uneven once the name sits on one line. It also
         only covers the element's box, and the tight leading would clip the
         tail of the "y" without the padding. -->
    <h1
      class="mt-0 mb-[calc(1.5rem-0.14em)] bg-clip-text pb-[0.14em] text-[clamp(3rem,1.9rem+4.4vw,5.4rem)] leading-[0.95] font-bold tracking-[-0.045em] drop-shadow-[0_0_30px_rgb(140_130_255/0.35)] min-[860px]:bg-[linear-gradient(100deg,#fff_20%,#dfe4ff_50%,#e0c8ff_68%,#ff8c9c)] min-[860px]:text-transparent light:filter-none min-[860px]:light:bg-[linear-gradient(100deg,#0b0f1d_20%,#26305a_50%,#5b3fd0_72%,#c8102e)]"
    >
      Matthew Hayes
    </h1>
    <p
      class="mt-0 mb-6 font-display text-[1.3em] leading-snug font-normal text-ink-strong"
    >
      Writings about software, systems, and mediums.
    </p>
    <p class="mt-0 mb-4 text-ink-muted">
      See <a href="/about">about</a> for more information about me.
    </p>
    <p class="m-0 text-ink-muted">
      <!-- Plain words in a sentence, so they don't look like filters. -->
      Essays
      <CrystalLogo
        class="mx-0.5 inline-block h-[1.15em] w-auto align-[-0.2em] drop-shadow-[0_0_0.5rem_rgba(255,47,79,0.6)]"
      />
      come infrequently because they are polished. Global notes
      <span
        class="mx-1 inline-block size-2 rounded-full bg-ink/95 align-[0.12em] shadow-[0_0_0.6rem_0.2rem_rgb(157_125_255/0.65)]"
        aria-hidden="true"
      ></span>
      are more frequent and less polished.
    </p>
    <section class="@container mt-10" aria-labelledby="contact">
      <h2
        id="contact"
        class="m-0 text-[1.3125rem] leading-[1.43] font-[560] tracking-[-0.025em]"
      >
        Contact
      </h2>
      <p class="my-2 text-[0.85em] leading-relaxed text-balance text-ink/95">
        Email and Twitter preferred, LinkedIn only if you really insist.
      </p>
      <ul
        class="m-0 -ml-3 grid max-w-[19.375rem] list-none grid-cols-2 gap-x-1 p-0 @min-[29rem]:flex @min-[29rem]:max-w-none @min-[29rem]:gap-x-1.75"
      >
        {#each contactsByPreference as contact (contact.label)}
          <li class="mb-0">
            <a
              class="glass-highlight flex min-h-11 items-center gap-2 rounded-[0.875rem] px-3 text-base leading-tight text-ink transition-colors duration-200 hover:text-link-hover focus-visible:text-link-hover"
              href={contact.href}
              title={contact.title}
            >
              <span
                class="size-[1.0625rem] shrink-0 bg-current"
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
  <Timeline months={data.timeline} />

  <HomeList title="Subscribe">
    <ContactLink href="/rss.xml" label="RSS Feed" alt="RSS" icon={rssIcon} />
  </HomeList>
</div>
