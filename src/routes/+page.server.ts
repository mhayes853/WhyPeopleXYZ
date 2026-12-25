import { homeSections, type HomeCard } from "#lib/content/home.ts";
import { getGlobalNotes, getPageSummary } from "#lib/server/content.ts";
import { buildTimeline, type Writing } from "#lib/timeline.ts";
import type { PageServerLoad } from "./$types";

const noteHref = (slug: string) => `/global-notes/${slug}`;

/** Where a card on the home page links to, and the date of what's there. */
const cardLink = ({ slug, globalNote }: HomeCard) => {
  const date = globalNote
    ? getGlobalNotes().find((note) => note.slug === slug)?.date
    : getPageSummary(slug)?.date;
  if (!date) {
    throw new Error(
      `The home page links to a missing or undated page or note: ${slug}`,
    );
  }
  return { href: globalNote ? noteHref(slug) : `/${slug}`, date };
};

export const load: PageServerLoad = () => {
  const essays: Writing[] = homeSections.flatMap((section) =>
    section.cards.map((card) => ({
      ...cardLink(card),
      title: card.title,
      essay: {
        subtitle: card.subtitle,
        theme: section.title,
        small: card.small,
      },
    })),
  );
  const highlighted = new Set(essays.map(({ href }) => href));
  const notes: Writing[] = getGlobalNotes()
    .map(({ slug, title, date }) => ({ href: noteHref(slug), title, date }))
    .filter(({ href }) => !highlighted.has(href));
  return { timeline: buildTimeline([...essays, ...notes]) };
};
