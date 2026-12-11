<!--
  @component
  The top bar shown on every page: the crystal logo and name (linking home) on
  the left, and the page's navigation links on the right, followed by a
  switch between night and day.
-->
<script lang="ts">
  import { page } from "$app/state";
  import { theme, toggleTheme } from "#lib/theme.svelte.ts";
  import CrystalLogo from "./CrystalLogo.svelte";
  import type { NavLink } from "./nav";

  let { links }: { links: NavLink[] } = $props();

  // The logo already links home, so a separate "Home" link is redundant.
  // On narrow phones the name is hidden too, to leave room for the links
  // and the switch between night and day.
  const visibleLinks = $derived(links.filter((link) => link.href !== "/"));
</script>

<header class="flex items-center justify-between gap-6 py-7 max-[720px]:py-5">
  <a
    class="group flex items-center gap-3 font-semibold text-ink-strong hover:text-ink-strong"
    href="/"
    aria-label="Matthew Hayes, home"
  >
    <CrystalLogo
      class="h-9 w-auto drop-shadow-[0_0_0.85rem_rgba(255,47,79,0.55)] transition-[filter] duration-300 group-hover:drop-shadow-[0_0_1.25rem_rgba(255,47,79,0.85)]"
    />
    <span
      class="font-display text-[1.1rem] font-semibold tracking-[-0.02em] whitespace-nowrap max-[500px]:hidden"
      >Matthew Hayes</span
    >
  </a>
  <nav class="flex items-center gap-6 font-sans text-[0.95rem] max-[420px]:gap-4">
    {#each visibleLinks as link (link.href)}
      {@const current = page.url.pathname === link.href}
      <a
        class={[
          "relative font-semibold whitespace-nowrap transition-colors after:absolute after:inset-x-0 after:-bottom-1.5 after:h-px after:bg-[linear-gradient(90deg,transparent,var(--color-accent),transparent)] after:transition-opacity",
          current
            ? "text-ink-strong after:opacity-100"
            : "text-ink-muted after:opacity-0 hover:text-ink-strong hover:after:opacity-100",
        ]}
        aria-current={current ? "page" : undefined}
        href={link.href}>{link.label}</a
      >
    {/each}
    <!-- The icon shows the look you'd switch to. It's chosen in CSS, so it's
         right before the page has started. -->
    <button
      type="button"
      class="-my-1 inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface/40 p-0 text-ink-muted backdrop-blur-md transition-colors hover:border-accent/50 hover:text-ink-strong"
      aria-label="Daytime"
      aria-pressed={theme.current === undefined
        ? undefined
        : theme.current === "light"}
      title="Night or day"
      onclick={toggleTheme}
    >
      <svg
        class="size-[1.15rem] light:hidden"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4.2" />
        <path
          d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"
        />
      </svg>
      <svg
        class="hidden size-[1.1rem] light:block"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1Z" />
      </svg>
    </button>
  </nav>
</header>
