import { secondsToRead, visibleBottom } from "./reading-time";

/** How much of an article's reading time has to pass for it to be read. */
const SHARE = 0.33;

/**
 * Calls `onread` once an article has been read: its end is on screen, after
 * it's been open for a good part of the time it takes to read. Either alone
 * isn't enough, since the reading bar jumps straight to the end, and a page
 * can be left open at the top.
 *
 * Only time with the page in front of the reader counts. `spent` is how many
 * seconds came before this visit, and `onpause` is given the ones since it
 * was last called, when the reader looks away or the returned function stops
 * it all.
 */
export function trackReading(
  article: Pick<Element, "getBoundingClientRect">,
  {
    words,
    spent,
    onpause,
    onread,
  }: {
    words: number;
    spent: number;
    onpause: (seconds: number) => void;
    onread: () => void;
  },
): () => void {
  const needed = secondsToRead(words) * SHARE;
  let total = spent;
  let unsaved = 0;
  let read = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  // Ticks are counted instead of reading the clock, so that a computer
  // going to sleep doesn't pass for reading.
  const tick = () => {
    total++;
    unsaved++;
    if (total < needed || !endInView(article)) return;
    read = true;
    pause();
    onread();
  };

  const pause = () => {
    clearInterval(timer);
    if (unsaved > 0) onpause(unsaved);
    unsaved = 0;
  };

  const update = () => {
    pause();
    if (!document.hidden && !read) timer = setInterval(tick, 1000);
  };

  update();
  document.addEventListener("visibilitychange", update);
  return () => {
    document.removeEventListener("visibilitychange", update);
    pause();
  };
}

// A fractional scroll position can leave a subpixel difference at the end.
const endInView = (article: Pick<Element, "getBoundingClientRect">) =>
  article.getBoundingClientRect().bottom - visibleBottom() <= 1;
