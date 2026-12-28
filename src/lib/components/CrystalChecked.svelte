<!--
  @component
  The site's crystal emptied out around a checkmark, which marks an article
  that's been read. It takes up the same space as `CrystalLogo`, and the
  check is in the color of the text around it. The inside is shaded, so the
  check shows over bright smoke.
-->
<script lang="ts">
  import { CHECK_PATH } from "./check-path";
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
    fill="rgb(from var(--color-bg) r g b / 0.6)"
    stroke="var(--color-crystal)"
    stroke-width="1.5"
    vector-effect="non-scaling-stroke"
  />
  <path
    d={CHECK_PATH}
    transform="translate(200.6 89.9) scale(4.2) translate(-8 -8.2)"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
</svg>
