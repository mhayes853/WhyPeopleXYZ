import { getContext, setContext } from "svelte";

const KEY = Symbol("article");

export type Article = {
  path: string;
  words: number;
  readingMinutes: number;
  date: string | null;
};

export const setArticle = (article: () => Article) => setContext(KEY, article);

// There's none when only the article's writing is rendered, like for the RSS
// feed.
export const getArticle = (): Article | undefined =>
  getContext<(() => Article) | undefined>(KEY)?.();
