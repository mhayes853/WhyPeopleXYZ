<script lang="ts">
  import "../app.css";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();
</script>

<div
  class="mx-auto box-border flex min-h-screen w-full max-w-[64rem] min-w-0 flex-col justify-start overflow-x-clip px-6 pb-28 max-[720px]:px-5 max-[720px]:pb-20"
>
  {@render children()}
</div>
