<!--
  @component
  A dialog that opens over the page, dimming and blurring everything behind
  it. It is built on the native `<dialog>` element, so focus moves into it
  and stays there while it's open, Escape closes it, and the page behind it
  can't be clicked. Clicking outside the panel or the close button also
  closes it.

  Bind `open` to show and hide it, and give it a `label` naming what it
  shows for screen readers.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    open = $bindable(false),
    label,
    class: className = "",
    children,
  }: {
    open?: boolean;
    /** What the dialog shows, read out by screen readers. */
    label: string;
    /** Classes for the panel, such as its width. */
    class?: string;
    children: Snippet;
  } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  // Clicks on the dimmed area outside the panel land on the dialog itself.
  const closeFromBackdrop = (event: MouseEvent) => {
    if (event.target === dialog) open = false;
  };
</script>

<!-- Escape closes the dialog natively; this only adds clicking outside. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog}
  class="modal m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[44rem] overflow-visible border-0 bg-transparent p-0 text-ink"
  aria-label={label}
  onclose={() => (open = false)}
  onclick={closeFromBackdrop}
>
  <div
    class={[
      "panel relative max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-[1.5rem] border border-line bg-surface",
      className,
    ]}
  >
    {@render children()}
    <button
      type="button"
      class="absolute top-3 right-3 inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-black/45 p-0 text-ink-strong backdrop-blur-md transition-colors hover:border-white/30 hover:bg-black/65"
      aria-label="Close"
      onclick={() => (open = false)}
    >
      <svg
        class="size-4"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
      </svg>
    </button>
  </div>
</dialog>

<style>
  .modal::backdrop {
    background: rgb(2 3 8 / 0.72);
    backdrop-filter: blur(6px);
  }

  .modal[open] {
    animation: modal-in 320ms cubic-bezier(0.2, 0.7, 0.1, 1);
  }

  .modal[open]::backdrop {
    animation: backdrop-in 320ms ease-out;
  }

  .panel {
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 0.04),
      0 30px 80px -20px rgb(0 0 0 / 0.9),
      0 0 60px -20px rgb(255 47 79 / 0.25);
  }

  /* Keep the page behind from scrolling while the dialog is open. */
  :global(html:has(dialog.modal[open])) {
    overflow: hidden;
  }

  @keyframes modal-in {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.98);
    }
  }

  @keyframes backdrop-in {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .modal[open],
    .modal[open]::backdrop {
      animation: none;
    }
  }
</style>
