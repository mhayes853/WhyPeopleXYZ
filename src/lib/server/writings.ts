import { globalNotePath } from "../content/global-notes";
import { homeSections, type HomeCard } from "../content/home";
import { newestFirst, type Writing } from "../timeline";
import { getGlobalNotes, getPageSummary } from "./content";

type Note = ReturnType<typeof getGlobalNotes>[number];

/** What the timeline needs to know about a global note. */
const fromNote = ({ slug, title, date, words, anchor }: Note): Writing => ({
  href: globalNotePath(slug),
  title,
  date,
  words,
  // Links to a note used to point at its section of the `/global-notes`
  // page, which now redirects to the home page.
  anchor,
});

/** The same for the page or note that a card on the home page links to. */
const fromCard = ({ slug, title, globalNote }: HomeCard): Writing => {
  if (globalNote) {
    const note = getGlobalNotes().find((note) => note.slug === slug);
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

/** Every essay and global note, newest first. */
export const getWritings = (): Writing[] => {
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
  const notes = getGlobalNotes()
    .map(fromNote)
    .filter(({ href }) => !highlighted.has(href));
  cache = newestFirst([...essays, ...notes]);
  return cache;
};

/** A link to another piece of writing. */
export type WritingLink = { href: string; title: string };

/** What was written just before and after an article. */
export type Neighbors = {
  newer: WritingLink | null;
  older: WritingLink | null;
};

/**
 * Finds an article's neighbors, given its address. There are none for pages
 * that aren't in the timeline, like the about page.
 */
export const getNeighbors = (href: string): Neighbors | null => {
  const writings = getWritings();
  const index = writings.findIndex((writing) => writing.href === href);
  if (index === -1) return null;
  const link = (i: number): WritingLink | null =>
    writings[i] ? { href: writings[i].href, title: writings[i].title } : null;
  return { newer: link(index - 1), older: link(index + 1) };
};
