import type { Component } from "svelte";
import { render } from "svelte/server";
import { allGlobalNotes } from "../content/all-global-notes";
import type { GlobalNoteSummary } from "../content/global-notes";
import type { PageModule } from "../content/pages";
import { dateSortKey, findDateLineInHtml, parseDateText } from "../dates";
import { countWords, minutesToRead } from "../reading-time";
import { excerpt, htmlToText } from "./html";

const pageModules = Object.fromEntries(
  Object.entries(
    import.meta.glob<PageModule>("../content/pages/*.svelte", { eager: true }),
  ).map(([path, module]) => [
    path.slice(path.lastIndexOf("/") + 1, -".svelte".length),
    module,
  ]),
);

const HYDRATION_MARKERS = /<!--[\s\S]*?-->/g;

export const renderToHtml = (component: Component) =>
  render(component).body.replace(HYDRATION_MARKERS, "");

export type PageSummary = {
  slug: string;
  module: PageModule;
  html: string;
  words: number;
  readingMinutes: number;
  date: string | null;
  timestamp: number | null;
};

const pageCache = new Map<string, PageSummary>();

export const getPageSummary = (slug: string): PageSummary | undefined => {
  const module = pageModules[slug];
  if (!module) {
    return undefined;
  }
  const cached = pageCache.get(slug);
  if (cached) {
    return cached;
  }
  const html = renderToHtml(module.default);
  const dateLine = findDateLineInHtml(html);
  const words = countWords(htmlToText(html));
  const summary: PageSummary = {
    slug,
    module,
    html,
    words,
    readingMinutes: minutesToRead(words),
    date: dateLine?.replace(/^[-—–]{1,2}\s*/, "") ?? null,
    timestamp: dateLine ? parseDateText(dateLine) : null,
  };
  pageCache.set(slug, summary);
  return summary;
};

export const getAllPageSummaries = () =>
  Object.keys(pageModules)
    .sort()
    .map((slug) => getPageSummary(slug)!);

type NoteWithBuildDetails = GlobalNoteSummary & { html: string; words: number };

let notesCache: NoteWithBuildDetails[] | undefined;

export const getGlobalNotesNewestFirst = () => {
  notesCache ??= Object.entries(allGlobalNotes)
    .map(([slug, module]) => {
      const html = renderToHtml(module.default);
      const text = htmlToText(html);
      return {
        ...module.metadata,
        slug,
        anchor: module.metadata.anchor ?? slug,
        timestamp: parseDateText(module.metadata.date)!,
        sortTimestamp: dateSortKey(module.metadata.date),
        words: countWords(text),
        readingMinutes: minutesToRead(countWords(text)),
        excerpt: excerpt(text),
        html,
      };
    })
    .sort(
      (a, b) => b.sortTimestamp - a.sortTimestamp || a.slug.localeCompare(b.slug),
    )
    .map(({ sortTimestamp: _, ...note }) => note);
  return notesCache;
};

export const withoutBuildDetails = ({
  html: _,
  words: __,
  ...summary
}: NoteWithBuildDetails): GlobalNoteSummary => summary;
