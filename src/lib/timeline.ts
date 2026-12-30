import { calendarDate, dateSortKey } from "./dates.ts";

/** A page or global note to place on the home page's timeline. */
export type Writing = {
  href: string;
  title: string;
  /** As written on the site, e.g. "11/16/26" or "2/26/26 (4:26 AM)". */
  date: string;
  words: number;
  /** The entry's id on the home page, for links to it. */
  anchor?: string;
  /** Set for the essays the timeline highlights. */
  essay?: { subtitle: string; theme: string; small?: boolean };
};

export type TimelineEntry = Omit<Writing, "date"> & {
  /** e.g. "2026-01-18", for the `datetime` attribute. */
  iso: string;
  /** e.g. "Jan 18"; the month's heading gives the year. */
  day: string;
};

export type TimelineMonth = {
  /** e.g. "2026-01"; the newest, if there are several. */
  iso: string;
  /** e.g. "January", or "June – October" for several. */
  name: string;
  year: string;
  entries: TimelineEntry[];
};

/** What the timeline below an article needs to know about a writing. */
export type Mark = {
  href: string;
  title: string;
  words: number;
  /** e.g. "2026-01-18". */
  iso: string;
  /** e.g. "Jan 18, 2026". */
  date: string;
  essay: boolean;
};

export const toMark = ({ href, title, words, date, essay }: Writing): Mark => {
  const day = calendarDate(date);
  if (!day) throw new Error(`Unparseable date: "${date}"`);
  return {
    href,
    title,
    words,
    iso: day.iso,
    date: day.short,
    essay: essay !== undefined,
  };
};

/**
 * Joins neighboring months of a year that have only essays, which are too
 * few each for a heading of their own.
 */
const joinEssayMonths = (months: TimelineMonth[]): TimelineMonth[] => {
  const joined: TimelineMonth[] = [];
  const onlyEssays = ({ entries }: TimelineMonth) =>
    entries.every((entry) => entry.essay);
  for (const month of months) {
    const newer = joined.at(-1);
    if (newer?.year === month.year && onlyEssays(newer) && onlyEssays(month)) {
      newer.name = `${month.name} – ${newer.name.split(" ").at(-1)}`;
      newer.entries.push(...month.entries);
    } else {
      joined.push(month);
    }
  }
  return joined;
};

/**
 * Sorts writings newest first. Ones of the same date keep the order they
 * came in.
 */
export const newestFirst = (writings: Writing[]): Writing[] =>
  writings
    .map((writing) => ({ writing, key: dateSortKey(writing.date) }))
    .sort((a, b) => b.key - a.key)
    .map(({ writing }) => writing);

/**
 * Sorts writings newest first and groups them by month. Months without any
 * are left out, and ones with only essays are joined.
 */
export const buildTimeline = (writings: Writing[]): TimelineMonth[] => {
  const months: TimelineMonth[] = [];
  for (const writing of newestFirst(writings)) {
    const { date, ...rest } = writing;
    // `dateSortKey` has already thrown if the date can't be read.
    const { iso, long, short } = calendarDate(date)!;
    const month = iso.slice(0, 7);
    if (months.at(-1)?.iso !== month) {
      months.push({
        iso: month,
        name: long.split(" ")[0],
        year: iso.slice(0, 4),
        entries: [],
      });
    }
    months.at(-1)!.entries.push({ ...rest, iso, day: short.split(",")[0] });
  }
  return joinEssayMonths(months);
};
