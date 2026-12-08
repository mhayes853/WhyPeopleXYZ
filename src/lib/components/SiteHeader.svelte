<!--
  @component
  The top bar shown on every page: the crystal logo and name (linking home) on
  the left, and the page's navigation links on the right.
-->
<script lang="ts">
  import { page } from "$app/state";
  import CrystalLogo from "./CrystalLogo.svelte";
  import type { NavLink } from "./nav";

  let { links }: { links: NavLink[] } = $props();

  // The logo already links home, so a separate "Home" link is redundant.
  const visibleLinks = $derived(links.filter((link) => link.href !== "/"));
</script>

<header
  class="flex items-center justify-between gap-6 py-7 max-[720px]:py-5 max-[420px]:gap-4"
>
  <a
    class="group flex items-center gap-3 font-semibold text-ink-strong hover:text-ink-strong"
    href="/"
    aria-label="Matthew Hayes, home"
  >
    <CrystalLogo
      class="h-9 w-auto drop-shadow-[0_0_0.85rem_rgba(255,47,79,0.55)] transition-[filter] duration-300 group-hover:drop-shadow-[0_0_1.25rem_rgba(255,47,79,0.85)]"
    />
    <span
      class="font-display text-[1.1rem] font-semibold tracking-[-0.02em] max-[380px]:hidden"
      >Matthew Hayes</span
    >
  </a>
  <nav class="flex items-center gap-6 font-sans text-[0.95rem] max-[420px]:gap-4">
    {#each visibleLinks as link (link.href)}
      {@const current = page.url.pathname === link.href}
      <a
        class={[
          "relative font-semibold transition-colors after:absolute after:inset-x-0 after:-bottom-1.5 after:h-px after:bg-[linear-gradient(90deg,transparent,var(--color-accent),transparent)] after:transition-opacity",
          current
            ? "text-ink-strong after:opacity-100"
            : "text-ink-muted after:opacity-0 hover:text-ink-strong hover:after:opacity-100",
        ]}
        aria-current={current ? "page" : undefined}
        href={link.href}>{link.label}</a
      >
    {/each}
  </nav>
</header>
