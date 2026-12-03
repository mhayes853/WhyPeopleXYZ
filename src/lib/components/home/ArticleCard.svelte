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
  class="group relative -mx-4 flex flex-col gap-1 rounded-xl px-4 py-3.5 text-ink transition-[background-color,box-shadow] duration-300 hover:bg-[linear-gradient(100deg,rgb(255_181_71/0.09),rgb(167_139_250/0.05)_60%,transparent)] hover:text-ink hover:shadow-[inset_0_0_0_1px_rgb(255_200_120/0.16),0_10px_40px_-16px_rgb(255_150_50/0.35)]"
  {href}
>
  <div class="flex w-full items-baseline gap-4">
    <h3
      class="m-0 font-display text-[1.22em] leading-snug font-semibold tracking-[-0.01em] text-ink-strong transition-colors duration-200 group-hover:text-link-hover"
    >
      {title}
    </h3>
    {#if date}
      <span
        class="ml-auto shrink-0 font-mono text-[0.7em] whitespace-nowrap text-ink-faint transition-colors group-hover:text-accent"
        >{date}</span
      >
    {/if}
  </div>
  <p class="m-0 text-[0.93em] leading-relaxed text-ink-muted">{subtitle}</p>
</a>
