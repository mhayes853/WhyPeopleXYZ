<script lang="ts">
  import type { Snippet } from "svelte";
  import { Closing } from "#lib/closing.svelte.ts";

  let {
    open = $bindable(false),
    label,
    maxWidth = "44rem",
    children,
  }: {
    open?: boolean;
    label: string;
    maxWidth?: string;
    children: Snippet;
  } = $props();

  let dialog: HTMLDialogElement;
  const closing = new Closing(() => dialog);
  let focusedBeforeOpening: HTMLElement | null = null;

  $effect(() => {
    if (open) {
      closing.reset();
      if (!dialog.open) {
        focusedBeforeOpening =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        dialog.showModal();
      }
    } else {
      closing.start();
    }
  });

  // Escape would close the dialog at once; animate it out instead.
  const onCancel = (event: Event) => {
    event.preventDefault();
    open = false;
  };

  // The browser can still close it directly (a second Escape, for example).
  const onClose = () => {
    closing.reset();
    open = false;
    // The browser only restores focus if it was still inside the dialog,
    // and pressing on the backdrop while it fades out moves it away.
    const focused = document.activeElement;
    if (focusedBeforeOpening?.isConnected && (!focused || focused === document.body)) {
      focusedBeforeOpening.focus();
    }
    focusedBeforeOpening = null;
  };

  // Clicks on the dimmed area outside the panel land on the dialog itself.
  const closeFromBackdrop = (event: MouseEvent) => {
    if (event.target === dialog) open = false;
  };
</script>

<!-- Escape and the close button already work from the keyboard. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog}
  class="modal m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-visible border-0 bg-transparent p-0 text-ink"
  class:closing={closing.closing}
  style:max-width={maxWidth}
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
      class="theme-dark absolute top-3 right-3 z-10 inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-black/45 p-0 text-ink-strong backdrop-blur-md transition-colors hover:border-white/30 hover:bg-black/65"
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
