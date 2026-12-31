import { clamp } from "#lib/math.ts";

const WORDS_PER_MINUTE = 200;

export const countWords = (text: string) =>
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

  return minutesToRead(countWords(text));
};

/** The whole minutes it takes to read a number of words, rounded up. */
export const minutesToRead = (words: number): number =>
  Math.ceil(words / WORDS_PER_MINUTE);

/** The seconds it takes to read a number of words. */
export const secondsToRead = (words: number): number =>
  (words / WORDS_PER_MINUTE) * 60;

/** The bottom edge of what's on screen, above any on-screen keyboard. */
export const visibleBottom = (): number => {
  const viewport = window.visualViewport;
  return viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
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

/** The reading time left at a point in the article, from 0 to 1. */
export function minutesLeft(minutes: number, progress: number): string {
  const left = Math.ceil(minutes * (1 - progress));
  return left > 0 ? `${left} min left` : "Finished";
}

/** A stretch of the article between two points, from 0 to 1. */
export type ReadingSection = {
  /** The section's heading, or null for what comes before the first one. */
  name: string | null;
  start: number;
  end: number;
};

/**
 * Splits an article at its headings. `top` is the scroll position that
 * brings a heading to the top of the screen, and `end` the one that brings
 * the article's last line into view. Headings that can't reach the top
 * before then, or only just do, don't get a section of their own, since
 * it would be too small to see or point at.
 */
export function readingSections(
  headings: { name: string; top: number }[],
  end: number,
): ReadingSection[] {
  if (end <= 0) return [];
  const starts: { name: string | null; start: number }[] = headings
    .map(({ name, top }) => ({ name, start: Math.max(0, top / end) }))
    .filter(({ start }) => start < 0.99);
  if (starts[0]?.start !== 0) starts.unshift({ name: null, start: 0 });
  return starts.map((section, i) => ({
    ...section,
    end: starts[i + 1]?.start ?? 1,
  }));
}

/** How much of a section, from 0 to 1, comes before a point in the article. */
export const shareRead = (
  { start, end }: ReadingSection,
  progress: number,
): number =>
  clamp((progress - start) / (end - start || 1));
