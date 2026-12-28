import { error } from "@sveltejs/kit";
import { globalNotePath, globalNoteSlugs } from "#lib/content/global-notes.ts";
import { getGlobalNotes, toNoteSummary } from "#lib/server/content.ts";
import type { EntryGenerator, PageServerLoad } from "./$types";

export const entries: EntryGenerator = () =>
  globalNoteSlugs.map((slug) => ({ slug }));

export const load: PageServerLoad = ({ params }) => {
  const notes = getGlobalNotes();
  const index = notes.findIndex((note) => note.slug === params.slug);
  if (index === -1) {
    error(404);
  }
  const link = (i: number) =>
    notes[i] ? { path: globalNotePath(notes[i].slug), title: notes[i].title } : null;
  const note = notes[index];
  return {
    note: toNoteSummary(note),
    article: {
      path: globalNotePath(note.slug),
      words: note.words,
      readingMinutes: note.readingMinutes,
      date: note.date,
    },
    newer: link(index - 1),
    older: link(index + 1),
  };
};
