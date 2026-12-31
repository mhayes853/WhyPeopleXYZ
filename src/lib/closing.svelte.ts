import { prefersReducedMotion } from "#lib/motion.ts";

// How long the dialogs' closing animations take, in milliseconds. They're
// in their styles, on the class they have while `closing`.
const DURATION = 200;

/** Lets a `<dialog>` fade out before it closes, rather than vanish. */
export class Closing {
  #dialog: () => HTMLDialogElement;
  #closing = $state(false);
  #timer: ReturnType<typeof setTimeout> | undefined;

  /** The dialog is only read once it's needed, after it's on the page. */
  constructor(dialog: () => HTMLDialogElement) {
    this.#dialog = dialog;
  }

  /** Whether the dialog is on its way out. */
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
      this.#closing ? DURATION : 0,
    );
  }

  /** Stays open after all, or starts over once it has closed. */
  reset() {
    clearTimeout(this.#timer);
    this.#closing = false;
  }
}
