const WORDS_PER_MINUTE = 200;

const countWords = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

/**
 * Estimates the number of minutes it will take to read the provided text.
 * Returns 0 when the text has no readable words, otherwise rounds up to at least 1.
 */
export const estimateReadingTime = (text: string): number => {
  if (!text) {
    return 0;
  }

  const words = countWords(text);
  if (words === 0) {
    return 0;
  }

  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
};

/** Progress from the top of the page until the end of the article is visible.
 * Both bottom edges are measured relative to the viewport, in CSS pixels. */
export function readingProgress(
  scrollY: number,
  articleBottom: number,
  viewportBottom: number,
): number {
  if (scrollY <= 0) return 0;
  const remaining = articleBottom - viewportBottom;
  // A fractional scroll position can leave a subpixel difference at the end.
  if (remaining <= 1) return 1;
  return scrollY / (scrollY + remaining);
}
