<script lang="ts">
  import type { Snippet } from "svelte";

  let { n, children }: { n: number; children: Snippet } = $props();
</script>

<p>
  <span
    class="mt-[0.75em] box-border block w-full border-l-2 border-line py-[0.5em] pl-[1.1em] text-[0.88em] leading-[1.65] text-ink-muted"
    id="footnote-def-{n}"
    ><a
      href="#footnote-ref-{n}"
      class="footnote-num mr-1 font-semibold text-accent hover:underline"
      >{n}.</a>
    {@render children()}</span
  >
</p>
