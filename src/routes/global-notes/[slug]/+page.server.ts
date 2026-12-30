import { error } from "@sveltejs/kit";
import { globalNotePath, globalNoteSlugs } from "#lib/content/global-notes.ts";
import { getGlobalNotes, toNoteSummary } from "#lib/server/content.ts";
import { getNeighbors } from "#lib/server/writings.ts";
import type { EntryGenerator, PageServerLoad } from "./$types";

export const entries: EntryGenerator = () =>
  globalNoteSlugs.map((slug) => ({ slug }));

export const load: PageServerLoad = ({ params }) => {
  const note = getGlobalNotes().find((note) => note.slug === params.slug);
  if (!note) {
    error(404);
  }
  const path = globalNotePath(note.slug);
  return {
    note: toNoteSummary(note),
    article: {
      path,
      words: note.words,
      readingMinutes: note.readingMinutes,
      date: note.date,
    },
    neighbors: getNeighbors(path),
  };
};
