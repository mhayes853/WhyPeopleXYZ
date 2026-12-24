import { homeSections } from "#lib/content/home.ts";
import { getGlobalNotes, getPageSummary } from "#lib/server/content.ts";
import { buildTimeline, type Writing } from "#lib/timeline.ts";
import type { PageServerLoad } from "./$types";

/** The date of a page the home page links to. */
const pageDate = (slug: string) => {
  const date = getPageSummary(slug)?.date;
  if (!date) {
    throw new Error(`The home page links to a missing or undated page: ${slug}`);
  }
  return date;
};

export const load: PageServerLoad = () => {
  const essays: Writing[] = homeSections.flatMap((section) =>
    section.cards.map(({ slug, title, subtitle, small }) => ({
      href: `/${slug}`,
      title,
      date: pageDate(slug),
      essay: { subtitle, theme: section.title, small },
    })),
  );
  const notes: Writing[] = getGlobalNotes().map(({ slug, title, date }) => ({
    href: `/global-notes/${slug}`,
    title,
    date,
  }));
  return { timeline: buildTimeline([...essays, ...notes]) };
};
