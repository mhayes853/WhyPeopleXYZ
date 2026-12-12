import { getContext, setContext } from "svelte";

const KEY = Symbol("reading-minutes");
const PROGRESS_KEY = Symbol("reading-progress");

/** Provides the reading time (in minutes) of the page being rendered. */
export const setReadingMinutes = (minutes: () => number | undefined) =>
  setContext(KEY, minutes);

/** Reads the reading time provided by the surrounding page, if any. */
export const getReadingMinutes = (): number | undefined =>
  getContext<(() => number | undefined) | undefined>(KEY)?.();

/**
 * Sets whether the page's reading time also shows how far through it the
 * reader is. It does unless a page turns it off.
 */
export const setReadingProgress = (shown: () => boolean) =>
  setContext(PROGRESS_KEY, shown);

/** Whether the reading time shows the reader's progress. */
export const getReadingProgress = (): boolean =>
  getContext<(() => boolean) | undefined>(PROGRESS_KEY)?.() ?? true;
