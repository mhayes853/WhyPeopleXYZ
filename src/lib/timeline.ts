import { calendarDate, dateSortKey } from "./dates.ts";

export type Writing = {
  href: string;
  title: string;
  date: string;
  words: number;
  anchor?: string;
  essay?: { subtitle: string; theme: string; small?: boolean };
};

export type TimelineEntry = Omit<Writing, "date"> & {
  iso: string;
  day: string;
};

export type TimelineMonth = {
  iso: string;
  name: string;
  year: string;
  entries: TimelineEntry[];
};

export type Mark = {
  href: string;
  title: string;
  words: number;
  iso: string;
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

// Essays are too few each month for a heading of their own.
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

export const newestFirst = (writings: Writing[]): Writing[] =>
  writings
    .map((writing) => ({ writing, key: dateSortKey(writing.date) }))
    .sort((a, b) => b.key - a.key)
    .map(({ writing }) => writing);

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
