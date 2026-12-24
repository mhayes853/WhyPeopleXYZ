import { calendarDate, dateSortKey } from "./dates.ts";

/** A page or global note to place on the home page's timeline. */
export type Writing = {
  href: string;
  title: string;
  /** As written on the site, e.g. "11/16/26" or "2/26/26 (4:26 AM)". */
  date: string;
  /** Set for the essays the timeline highlights. */
  essay?: { subtitle: string; theme: string };
};

export type TimelineEntry = Omit<Writing, "date"> & {
  /** e.g. "2026-01-18", for the `datetime` attribute. */
  iso: string;
  /** e.g. "Jan 18"; the month's heading gives the year. */
  day: string;
};

export type TimelineMonth = {
  /** e.g. "2026-01". */
  iso: string;
  /** e.g. "January". */
  name: string;
  year: string;
  entries: TimelineEntry[];
};

/**
 * Sorts writings newest first and groups them by month. Months without any
 * are left out, and writings of the same date keep the order they came in.
 */
export const buildTimeline = (writings: Writing[]): TimelineMonth[] => {
  const months: TimelineMonth[] = [];
  const sorted = writings
    .map((writing) => ({ writing, key: dateSortKey(writing.date) }))
    .sort((a, b) => b.key - a.key);
  for (const { writing } of sorted) {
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
  return months;
};
