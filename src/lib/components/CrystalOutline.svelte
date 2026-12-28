<!--
  @component
  The site's crystal emptied out, which marks an article that's been read.
  It takes up the same space as `CrystalLogo`.
-->
<script lang="ts">
  import { CRYSTAL_PATH } from "./crystal-path";

  let { class: className = "" }: { class?: string } = $props();
</script>

<svg
  class={className}
  viewBox="142.5 5.839188863210153 116.25000000000001 168.08522227669226"
  xmlns="http://www.w3.org/2000/svg"
  width="116.25000000000001"
  height="168.08522227669226"
  aria-hidden="true"
>
  <path
    d={CRYSTAL_PATH}
    fill="rgb(255 47 79 / 0.08)"
    stroke="var(--color-crystal)"
    stroke-width="1.5"
    vector-effect="non-scaling-stroke"
  />
</svg>
