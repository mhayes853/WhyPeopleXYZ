import { secondsToRead, visibleBottom } from "./reading-time";

const MIN_SHARE_OF_READING_TIME = 0.33;

// Reaching the end isn't enough by itself, since the reading bar jumps straight
// there, and neither is time, since a page can be left open at the top.
export function trackReading(
  article: Pick<Element, "getBoundingClientRect">,
  {
    words,
    spentBefore,
    onpause,
    onread,
  }: {
    words: number;
    spentBefore: number;
    onpause: (seconds: number) => void;
    onread: () => void;
  },
): () => void {
  const neededSeconds = secondsToRead(words) * MIN_SHARE_OF_READING_TIME;
  let totalSeconds = spentBefore;
  let unsavedSeconds = 0;
  let read = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  // Ticks are counted instead of reading the clock, so that a computer
  // going to sleep doesn't pass for reading.
  const tick = () => {
    totalSeconds++;
    unsavedSeconds++;
    if (totalSeconds < neededSeconds || !endInView(article)) return;
    read = true;
    pause();
    onread();
  };

  const pause = () => {
    clearInterval(timer);
    if (unsavedSeconds > 0) onpause(unsavedSeconds);
    unsavedSeconds = 0;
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
