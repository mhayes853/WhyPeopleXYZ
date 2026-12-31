/** Lets a `<dialog>` fade out before it closes, rather than vanish. */
import { prefersReducedMotion } from "#lib/motion.ts";

// How long the dialogs' closing animations take, in milliseconds. They're
// in their styles, on the class they have while `closing`.
const DURATION = 200;

export const createClosing = (dialog: () => HTMLDialogElement) => {
  let closing = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    /** Whether the dialog is on its way out. */
    get closing() {
      return closing;
    },
    start: () => {
      if (closing || !dialog().open) return;
      closing = !prefersReducedMotion();
      // Even at once, it's after the click that closed it, which would
      // otherwise land on the page behind.
      timer = setTimeout(() => dialog().close(), closing ? DURATION : 0);
    },
    /** Stays open after all, or starts over once it has closed. */
    reset: () => {
      clearTimeout(timer);
      closing = false;
    },
  };
};
