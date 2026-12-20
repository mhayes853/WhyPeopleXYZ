<!--
  @component
  A reading progress ring that fills from 0 to 1 and draws a check once
  it's full. It's sized by the class it's given.
-->
<script lang="ts">
  import type { ClassValue } from "svelte/elements";

  let {
    fill,
    class: className,
    stroke = 2,
  }: { fill: number; class?: ClassValue; stroke?: number } = $props();
</script>

<svg
  class={["shrink-0", className]}
  viewBox="0 0 20 20"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  aria-hidden="true"
>
  <circle cx="10" cy="10" r="8" opacity="0.18" />
  {#if fill > 0}
    <!-- Leave room for the round caps and a visible gap until completion. -->
    <circle
      class="text-[#f18e9e] light:text-[#bd415c]"
      cx="10"
      cy="10"
      r="8"
      transform="rotate(-90 10 10)"
      pathLength="100"
      stroke-dasharray="100"
      stroke-dashoffset={fill === 1 ? 0 : 100 - 92 * fill}
      stroke-linecap="round"
    />
  {/if}
  {#if fill === 1}
    <path
      d="m6.5 10 2.3 2.4 4.8-5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  {/if}
</svg>
