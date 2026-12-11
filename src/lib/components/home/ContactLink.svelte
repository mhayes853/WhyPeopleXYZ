<!--
  @component
  An icon and label linking to a contact method. The icon is a single-color
  SVG used as a mask, so it takes on the link's text color.
-->
<script lang="ts">
  let {
    href,
    label,
    alt,
    icon,
  }: {
    href: string;
    label: string;
    alt: string;
    icon: string;
  } = $props();

  const mask = $derived(`url("${icon}") center / contain no-repeat`);
</script>

<a
  class="group -mx-4 flex flex-row items-center gap-x-4 rounded-xl px-4 py-3 text-ink transition-colors duration-200 hover:bg-[linear-gradient(100deg,rgb(140_160_255/0.1),transparent)] hover:text-link-hover"
  {href}
>
  <span
    class="inline-block size-6 shrink-0 bg-current"
    style:mask
    style:-webkit-mask={mask}
    role="img"
    aria-label={alt}
  ></span>
  <span class="font-sans font-medium">{label}</span>
</a>
