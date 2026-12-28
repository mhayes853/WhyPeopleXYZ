<!--
  @component
  The red "core crystal" mark used as the site logo.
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
>
  <defs>
    <!-- Bright liquid body (tuned for white background) -->
    <radialGradient id="liquidBody" cx="35%" cy="22%" r="72%">
      <stop offset="0%" stop-color="#ff7a8c" />
      <stop offset="45%" stop-color="#ff2f4f" />
      <stop offset="100%" stop-color="#ff1f3f" />
    </radialGradient>

    <!-- Gentle inner depth (NO dark reds) -->
    <radialGradient id="liquidDepth" cx="70%" cy="78%" r="80%">
      <stop offset="0%" stop-color="#ff4a66" stop-opacity="0.35" />
      <stop offset="100%" stop-color="#ff1f3f" stop-opacity="0.55" />
    </radialGradient>

    <!-- Clean specular highlight -->
    <linearGradient
      id="liquidHighlight"
      x1="10%"
      y1="5%"
      x2="90%"
      y2="95%"
    >
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.35" />
      <stop offset="20%" stop-color="#ffffff" stop-opacity="0.14" />
      <stop offset="38%" stop-color="#ffffff" stop-opacity="0.06" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
    </linearGradient>

    <!-- Very subtle inner rim (glass thickness) -->
    <filter id="innerGlow">
      <feGaussianBlur stdDeviation="1.4" result="g" />
      <feColorMatrix
        in="g"
        type="matrix"
        values="
          1 0 0 0 0
          0 0.3 0 0 0
          0 0 0.3 0 0
          0 0 0 0.18 0"
      />
    </filter>

    <clipPath id="shapeClip">
      <path
        d={CRYSTAL_PATH}
      />
    </clipPath>
  </defs>

  <!-- Base shape -->
  <path
    d={CRYSTAL_PATH}
    fill="url(#liquidBody)"
    fill-rule="evenodd"
  />

  <!-- Depth + highlight -->
  <g clip-path="url(#shapeClip)">
    <rect
      x="142.5"
      y="5.839188863210153"
      width="116.25"
      height="168.08522227669226"
      fill="url(#liquidDepth)"
    />
    <rect
      x="142.5"
      y="5.839188863210153"
      width="116.25"
      height="168.08522227669226"
      fill="url(#liquidHighlight)"
    />
  </g>
</svg>
