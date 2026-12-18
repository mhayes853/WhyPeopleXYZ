import { getContext, setContext } from "svelte";

const KEY = Symbol("article-date");

/**
 * Provides the date the page being rendered was written, as written on the
 * site (e.g. "1/18/26"), or `null` if it has none.
 */
export const setArticleDate = (date: () => string | null | undefined) =>
  setContext(KEY, date);

/** Reads the date provided by the surrounding page, if any. */
export const getArticleDate = (): string | null | undefined =>
  getContext<(() => string | null | undefined) | undefined>(KEY)?.();
