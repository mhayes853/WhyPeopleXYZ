<!--
  @component
  Shows any image in an article larger, in a dialog, when it's clicked or
  focused and activated with Enter or Space. The image's description is
  shown beneath it.

  It's mounted once, by the layout. After each navigation it finds the
  images in the page's articles and makes them focusable buttons that open
  it. Images inside links are left alone, so the links still work.
-->
<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import Modal from "./Modal.svelte";

  let open = $state(false);
  let src = $state("");
  let alt = $state("");

  const enhance = () => {
    const images = document.querySelectorAll<HTMLImageElement>(
      "article img:not([data-viewer])",
    );
    for (const image of images) {
      if (image.closest("a, button")) continue;
      image.dataset.viewer = "";
      image.tabIndex = 0;
      image.setAttribute("role", "button");
      image.setAttribute("aria-haspopup", "dialog");
      image.setAttribute(
        "aria-label",
        image.alt ? `View larger: ${image.alt}` : "View larger",
      );
    }
  };

  // Also runs once the first page has loaded.
  afterNavigate(enhance);

  const viewable = (event: Event) =>
    event.target instanceof HTMLImageElement &&
    event.target.matches("img[data-viewer]")
      ? event.target
      : null;

  const show = (image: HTMLImageElement) => {
    src = image.currentSrc || image.src;
    alt = image.alt;
    open = true;
  };

  const onClick = (event: MouseEvent) => {
    const image = viewable(event);
    if (image) show(image);
  };

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const image = viewable(event);
    if (!image) return;
    // Space would otherwise scroll the page.
    event.preventDefault();
    show(image);
  };
</script>

<svelte:document onclick={onClick} onkeydown={onKeydown} />

<Modal bind:open label="Enlarged image" fit>
  <figure class="m-0 flex min-w-[min(20rem,calc(100vw-2rem))] flex-col">
    <img
      class={[
        "mx-auto block max-w-full object-contain",
        // Leave room for the description beneath it.
        alt ? "max-h-[calc(100dvh-10rem)]" : "max-h-[calc(100dvh-2rem)]",
      ]}
      {src}
      {alt}
    />
    {#if alt}
      <!-- As wide as the image, rather than widening the dialog. -->
      <figcaption
        class="w-0 min-w-full px-5 py-4 text-[0.9em] leading-relaxed text-ink-muted"
      >
        {alt}
      </figcaption>
    {/if}
  </figure>
</Modal>
