<!--
  @component
  Shows any image in an article larger, in a dialog, when it's clicked or
  focused and activated with Enter or Space. The image's description is
  shown beneath it. Images inside links are left alone, so the links still
  work.

  It's mounted once, by the layout. Clicks are checked as they happen, so
  every article image opens it, including ones added after the page loads.
  After each navigation it also makes the page's article images focusable
  buttons, for keyboards and screen readers.
-->
<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import Modal from "./Modal.svelte";

  let open = $state(false);
  let src = $state("");
  let alt = $state("");

  /** The image `target` is, if it's one in an article that should open. */
  const viewable = (target: EventTarget | null) =>
    target instanceof HTMLImageElement &&
    target.closest("article") &&
    !target.closest("a, button") &&
    !target.closest("dialog")
      ? target
      : null;

  const enhance = () => {
    for (const candidate of document.querySelectorAll("article img")) {
      const image = viewable(candidate);
      if (!image || image.hasAttribute("role")) continue;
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

  const show = (image: HTMLImageElement) => {
    src = image.currentSrc || image.src;
    alt = image.alt;
    open = true;
  };

  const onClick = (event: MouseEvent) => {
    const image = viewable(event.target);
    if (image) show(image);
  };

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const image = viewable(event.target);
    if (!image) return;
    // Space would otherwise scroll the page.
    event.preventDefault();
    show(image);
  };
</script>

<svelte:document onclick={onClick} onkeydown={onKeydown} />

<Modal bind:open label="Enlarged image" fit>
  <!-- At least wide enough to read the description beside a small image,
       but never wider than the panel inside its 1px border. -->
  <figure class="m-0 flex min-w-[min(20rem,calc(100vw-2rem-2px))] flex-col">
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
      <!-- As wide as the image, rather than widening the dialog. Its padding
           counts toward that width, or it would overflow the panel. -->
      <figcaption
        class="box-border w-0 min-w-full px-5 py-4 text-[0.9em] leading-relaxed text-ink-muted"
      >
        {alt}
      </figcaption>
    {/if}
  </figure>
</Modal>
