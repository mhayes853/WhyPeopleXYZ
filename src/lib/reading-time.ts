import { clamp } from "#lib/math.ts";

const WORDS_PER_MINUTE = 200;

export const countWords = (text: string) =>
  text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

export const estimateReadingTime = (text: string): number => {
  if (!text) {
    return 0;
  }

  return minutesToRead(countWords(text));
};

export const minutesToRead = (words: number): number =>
  Math.ceil(words / WORDS_PER_MINUTE);

export const secondsToRead = (words: number): number =>
  (words / WORDS_PER_MINUTE) * 60;

export const visibleBottom = (): number => {
  const viewport = window.visualViewport;
  return viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
};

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

export function minutesLeft(minutes: number, progress: number): string {
  const left = Math.ceil(minutes * (1 - progress));
  return left > 0 ? `${left} min left` : "Finished";
}

export type ReadingSection = {
  name: string | null;
  start: number;
  end: number;
};

export function readingSections(
  headings: { name: string; top: number }[],
  scrollAtEnd: number,
): ReadingSection[] {
  if (scrollAtEnd <= 0) return [];
  const starts: { name: string | null; start: number }[] = headings
    .map(({ name, top }) => ({ name, start: Math.max(0, top / scrollAtEnd) }))
    // A section that starts later would be too small to see or point at.
    .filter(({ start }) => start < 0.99);
  if (starts[0]?.start !== 0) starts.unshift({ name: null, start: 0 });
  return starts.map((section, i) => ({
    ...section,
    end: starts[i + 1]?.start ?? 1,
  }));
}

export const shareRead = (
  { start, end }: ReadingSection,
  progress: number,
): number =>
  clamp((progress - start) / (end - start || 1));
