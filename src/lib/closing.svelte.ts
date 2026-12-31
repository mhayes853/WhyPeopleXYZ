import { prefersReducedMotion } from "#lib/motion.ts";

// Matches `modal-out` and `fade-out`, which the dialogs close with.
const DURATION_MS = 200;

export class Closing {
  #dialog: () => HTMLDialogElement;
  #closing = $state(false);
  #timer: ReturnType<typeof setTimeout> | undefined;

  // The dialog is read lazily, since it isn't on the page yet.
  constructor(dialog: () => HTMLDialogElement) {
    this.#dialog = dialog;
  }

  get closing(): boolean {
    return this.#closing;
  }

  start() {
    if (this.#closing || !this.#dialog().open) return;
    this.#closing = !prefersReducedMotion();
    // Even at once, it's after the click that closed it, which would
    // otherwise land on the page behind.
    this.#timer = setTimeout(
      () => this.#dialog().close(),
      this.#closing ? DURATION_MS : 0,
    );
  }

  reset() {
    clearTimeout(this.#timer);
    this.#closing = false;
  }
}
