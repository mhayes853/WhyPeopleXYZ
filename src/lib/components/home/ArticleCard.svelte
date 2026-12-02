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
  class="group -mx-4 flex flex-col gap-1 rounded-xl px-4 py-3.5 text-ink transition-colors duration-200 hover:bg-white/[0.045] hover:text-ink"
  {href}
>
  <div class="flex w-full items-baseline gap-4">
    <h3
      class="m-0 text-[1.08em] leading-snug font-semibold tracking-[-0.01em] text-ink-strong transition-colors duration-200 group-hover:text-link-hover"
    >
      {title}
    </h3>
    {#if date}
      <span
        class="ml-auto shrink-0 text-[0.8em] whitespace-nowrap text-ink-faint tabular-nums"
        >{date}</span
      >
    {/if}
  </div>
  <p class="m-0 text-[0.93em] leading-relaxed text-ink-muted">{subtitle}</p>
</a>
