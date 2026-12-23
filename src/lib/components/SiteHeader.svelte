<!--
  @component
  The top bar shown on every page: the crystal logo and name (linking home) on
  the left, and the page's navigation links on the right, followed by a
  switch between night and day and the daylight controls.
-->
<script lang="ts">
  import { page } from "$app/state";
  import CrystalLogo from "./CrystalLogo.svelte";
  import DaylightMenu from "./DaylightMenu.svelte";
  import ThemeSwitch from "./ThemeSwitch.svelte";
  import type { NavLink } from "./nav";

  let { links }: { links: NavLink[] } = $props();

  // The logo already links home, so a separate "Home" link is redundant.
  // On narrow phones the name is hidden too, to leave room for the links
  // and the switch between night and day.
  const visibleLinks = $derived(links.filter((link) => link.href !== "/"));
</script>

<header class="flex items-center justify-between gap-2 py-7 max-[720px]:py-5">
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
  <nav class="flex items-center gap-6 font-sans text-[0.95rem] max-[540px]:gap-3.5 max-[360px]:gap-2 max-[360px]:text-sm">
    <!-- The current page gets a solid red bar. Hovering another link grows
         a dimmer one in from the center, so the two never look alike. -->
    {#each visibleLinks as link (link.href)}
      {@const current = page.url.pathname === link.href}
      <a
        class={[
          "relative font-semibold whitespace-nowrap transition-colors after:absolute after:inset-x-0 after:-bottom-2 after:h-0.5 after:origin-center after:rounded-full after:bg-accent after:shadow-[0_0_0.5rem_rgb(from_var(--color-accent)_r_g_b/0.7)] after:transition-[opacity,scale]",
          current
            ? "text-ink-strong"
            : "text-ink-muted after:scale-x-0 after:opacity-0 hover:text-ink-strong hover:after:scale-x-100 hover:after:opacity-50",
        ]}
        aria-current={current ? "page" : undefined}
        href={link.href}>{link.label}</a
      >
    {/each}
    <div class="flex shrink-0 items-center gap-[9px] max-[340px]:gap-2">
      <ThemeSwitch />
      <DaylightMenu />
    </div>
  </nav>
</header>
