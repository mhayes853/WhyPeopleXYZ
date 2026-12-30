import { error } from "@sveltejs/kit";
import { pageSlugs } from "#lib/content/pages.ts";
import { getPageSummary } from "#lib/server/content.ts";
import { getNeighbors } from "#lib/server/writings.ts";
import type { EntryGenerator, PageServerLoad } from "./$types";

export const entries: EntryGenerator = () => pageSlugs.map((page) => ({ page }));

export const load: PageServerLoad = ({ params }) => {
  const page = getPageSummary(params.page);
  if (!page) {
    error(404);
  }
  const path = `/${page.slug}`;
  return {
    article: {
      path,
      words: page.words,
      readingMinutes: page.readingMinutes,
      date: page.date,
    },
    neighbors: getNeighbors(path),
  };
};
