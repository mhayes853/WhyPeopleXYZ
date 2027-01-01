import { globalNotePath } from "../content/global-notes";
import { homeSections, type HomeCard } from "../content/home";
import { newestFirst, type Writing } from "../timeline";
import { getGlobalNotesNewestFirst, getPageSummary } from "./content";

type Note = ReturnType<typeof getGlobalNotesNewestFirst>[number];

const fromNote = ({ slug, title, date, words, anchor }: Note): Writing => ({
  href: globalNotePath(slug),
  title,
  date,
  words,
  // Links to a note used to point at its section of the `/global-notes`
  // page, which now redirects to the home page.
  anchor,
});

const fromCard = ({ slug, title, globalNote }: HomeCard): Writing => {
  if (globalNote) {
    const note = getGlobalNotesNewestFirst().find((note) => note.slug === slug);
    if (note) return { ...fromNote(note), title };
  }
  const page = globalNote ? undefined : getPageSummary(slug);
  if (!page?.date) {
    throw new Error(
      `The home page links to a missing or undated page or note: ${slug}`,
    );
  }
  return { href: `/${slug}`, title, date: page.date, words: page.words };
};

let cache: Writing[] | undefined;

export const getWritingsNewestFirst = (): Writing[] => {
  if (cache) return cache;
  const essays: Writing[] = homeSections.flatMap((section) =>
    section.cards.map((card) => ({
      ...fromCard(card),
      essay: {
        subtitle: card.subtitle,
        theme: section.title,
        small: card.small,
      },
    })),
  );
  const highlighted = new Set(essays.map(({ href }) => href));
  const notes = getGlobalNotesNewestFirst()
    .map(fromNote)
    .filter(({ href }) => !highlighted.has(href));
  cache = newestFirst([...essays, ...notes]);
  return cache;
};

export type WritingLink = { href: string; title: string; essay: boolean };

export type Neighbors = {
  newer: WritingLink | null;
  older: WritingLink | null;
};

export const getNeighbors = (href: string): Neighbors | null => {
  const writings = getWritingsNewestFirst();
  const index = writings.findIndex((writing) => writing.href === href);
  if (index === -1) return null;
  const link = (i: number): WritingLink | null => {
    const writing = writings[i];
    if (!writing) return null;
    const { href, title, essay } = writing;
    return { href, title, essay: essay !== undefined };
  };
  return { newer: link(index - 1), older: link(index + 1) };
};
