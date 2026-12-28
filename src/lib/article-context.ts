import { getContext, setContext } from "svelte";

const KEY = Symbol("article");

/** What's known about the article being shown, besides its writing. */
export type Article = {
  /** Its address on the site, e.g. "/monads". */
  path: string;
  words: number;
  readingMinutes: number;
  /** As written on the site (e.g. "1/18/26"), or `null` if it has none. */
  date: string | null;
};

/** Provides the article to what's rendered inside of it. */
export const setArticle = (article: () => Article) => setContext(KEY, article);

/**
 * Reads the surrounding article. There's none when only its writing is
 * rendered, like for the RSS feed.
 */
export const getArticle = (): Article | undefined =>
  getContext<(() => Article) | undefined>(KEY)?.();
