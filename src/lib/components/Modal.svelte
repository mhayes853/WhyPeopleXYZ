<!--
  @component
  A dialog that opens over the page, dimming and blurring everything behind
  it. It is built on the native `<dialog>` element, so focus moves into it
  and stays there while it's open, Escape closes it, and the page behind it
  can't be clicked. Clicking outside the panel or the close button also
  closes it. It fades in when it opens and fades out before it closes.

  Bind `open` to show and hide it, and give it a `label` naming what it
  shows for screen readers. Pass `fit` to have it shrink to its content,
  such as an image, instead of filling the width up to `maxWidth`.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    open = $bindable(false),
    label,
    maxWidth = "44rem",
    fit = false,
    children,
  }: {
    open?: boolean;
    /** What the dialog shows, read out by screen readers. */
    label: string;
    /** How wide the dialog can grow on large screens. */
    maxWidth?: string;
    /** Shrink to fit the content instead of filling the width. */
    fit?: boolean;
    children: Snippet;
  } = $props();

  // Matches the length of the closing animation below.
  const CLOSE_DURATION = 200;

  let dialog: HTMLDialogElement;
  let closing = $state(false);
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  // Whatever had focus before the dialog opened, to hand focus back to.
  let opener: HTMLElement | null = null;

  $effect(() => {
    if (open) {
      clearTimeout(closeTimer);
      closing = false;
      if (!dialog.open) {
        opener =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        dialog.showModal();
      }
    } else if (dialog.open) {
      // Play the closing animation, then close for real.
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        dialog.close();
        return;
      }
      closing = true;
      closeTimer = setTimeout(() => dialog.close(), CLOSE_DURATION);
    }
  });

  // Escape would close the dialog at once; animate it out instead.
  const onCancel = (event: Event) => {
    event.preventDefault();
    open = false;
  };

  // The browser can still close it directly (a second Escape, for example).
  const onClose = () => {
    clearTimeout(closeTimer);
    closing = false;
    open = false;
    // The browser only restores focus if it was still inside the dialog,
    // and pressing on the backdrop while it fades out moves it away.
    const focused = document.activeElement;
    if (opener?.isConnected && (!focused || focused === document.body)) {
      opener.focus();
    }
    opener = null;
  };

  // Clicks on the dimmed area outside the panel land on the dialog itself.
  const closeFromBackdrop = (event: MouseEvent) => {
    if (event.target === dialog) open = false;
  };
</script>

<!-- Escape and the close button are handled above; this adds clicking
     outside the panel. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog}
  class={[
    "modal m-auto max-h-[calc(100dvh-2rem)] overflow-visible border-0 bg-transparent p-0 text-ink",
    fit ? "w-fit max-w-[calc(100%-2rem)]" : "w-[calc(100%-2rem)]",
  ]}
  class:closing
  style:max-width={fit ? undefined : maxWidth}
  aria-label={label}
  oncancel={onCancel}
  onclose={onClose}
  onclick={closeFromBackdrop}
>
  <div
    class="panel relative max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-[1.5rem] border border-line bg-surface"
  >
    <!-- First, so it takes focus when the dialog opens. -->
    <button
      type="button"
      class="absolute top-3 right-3 z-10 inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-black/45 p-0 text-ink-strong backdrop-blur-md transition-colors hover:border-white/30 hover:bg-black/65"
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
    {@render children()}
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

  .modal.closing {
    animation: modal-out 200ms cubic-bezier(0.4, 0, 1, 1) forwards;
  }

  .modal.closing::backdrop {
    animation: backdrop-out 200ms ease-in forwards;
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

  @keyframes modal-out {
    to {
      opacity: 0;
      transform: translateY(8px) scale(0.98);
    }
  }

  @keyframes backdrop-out {
    to {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .modal[open],
    .modal[open]::backdrop,
    .modal.closing,
    .modal.closing::backdrop {
      animation: none;
    }
  }
</style>
