import { globalNotePath } from "#lib/content/global-notes.ts";
import { homeSections, type HomeCard } from "#lib/content/home.ts";
import { minutesToRead } from "#lib/reading-time.ts";
import { getGlobalNotes, getPageSummary } from "#lib/server/content.ts";
import { buildTimeline, type Writing } from "#lib/timeline.ts";
import type { PageServerLoad } from "./$types";

type Note = ReturnType<typeof getGlobalNotes>[number];
/** A writing, and how many words it has. */
type Counted = Writing & { words: number };

/** What the timeline needs to know about a global note. */
const fromNote = ({ slug, title, date, words, anchor }: Note): Counted => ({
  href: globalNotePath(slug),
  title,
  date,
  words,
  // Links to a note used to point at its section of the `/global-notes`
  // page, which now redirects here.
  anchor,
});

/** The same for the page or note that a card on the home page links to. */
const fromCard = ({ slug, title, globalNote }: HomeCard): Counted => {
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

export const load: PageServerLoad = () => {
  const essays: Counted[] = homeSections.flatMap((section) =>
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
  const writings = [...essays, ...notes];
  return {
    timeline: buildTimeline(writings.map(({ words: _, ...writing }) => writing)),
    /** How long everything in the timeline takes to read together. */
    readingMinutes: minutesToRead(
      writings.reduce((sum, { words }) => sum + words, 0),
    ),
  };
};
