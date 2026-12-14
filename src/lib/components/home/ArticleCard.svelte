<!--
  @component
  A link to a piece of writing on the home page.
-->
<script lang="ts">
  let {
    href,
    title,
    subtitle,
    date,
  }: { href: string; title: string; subtitle: string; date?: string | null } =
    $props();
</script>

<a
  class="group relative -mx-4 flex flex-col gap-1 rounded-xl px-4 py-3.5 text-ink transition-[background-color,box-shadow] duration-300 hover:bg-[linear-gradient(100deg,rgb(140_160_255/0.1),rgb(157_125_255/0.05)_60%,transparent)] hover:text-ink hover:shadow-[inset_0_0_0_1px_rgb(170_190_255/0.18),0_10px_40px_-16px_rgb(120_100_255/0.45)]"
  {href}
>
  <div class="flex w-full items-baseline gap-4">
    <h3
      class="m-0 font-display text-[1.15em] leading-snug font-semibold tracking-[-0.02em] text-ink-strong transition-colors duration-200 group-hover:text-link-hover"
    >
      {title}
    </h3>
    {#if date}
      <span
        class="ml-auto shrink-0 text-[0.8em] whitespace-nowrap text-ink tabular-nums light:text-ink-muted transition-colors group-hover:text-accent-soft"
        >{date}</span
      >
    {/if}
  </div>
  <p class="m-0 text-[0.93em] leading-relaxed text-ink-muted">{subtitle}</p>
</a>
