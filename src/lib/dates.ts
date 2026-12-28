const DATE_PREFIX = /^[-—–]{1,2}\s*/;

const DATE_PATTERN =
  /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+\(?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\)?)?$/i;

/** Whether a line of text looks like a date line (e.g. "— 1/2/26"). */
export const isDateText = (text: string) =>
  text.startsWith("—") || text.startsWith("--") || text.startsWith("–");

/** Removes the leading dash from a date line, e.g. "— 1/2/26" -> "1/2/26". */
export const stripDatePrefix = (dateText: string) =>
  dateText.replace(DATE_PREFIX, "").trim();

/**
 * Parses a date as written on the site into a timestamp.
 *
 * Accepts an optional dash prefix, 2 or 4 digit years, and an optional time
 * that may be wrapped in parentheses, e.g. "— 2/26/26 (4:26 AM)".
 */
export const parseDateText = (dateText: string): number | null => {
  const match = stripDatePrefix(dateText).match(DATE_PATTERN);
  if (!match) {
    return null;
  }
  const month = Number.parseInt(match[1], 10) - 1;
  const day = Number.parseInt(match[2], 10);
  let year = Number.parseInt(match[3], 10);
  if (year < 100) {
    year += 2000;
  }
  let hour = match[4] ? Number.parseInt(match[4], 10) : 0;
  const minute = match[5] ? Number.parseInt(match[5], 10) : 0;
  const meridiem = match[6]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) {
    hour += 12;
  }
  if (meridiem === "am" && hour === 12) {
    hour = 0;
  }
  const date = new Date(year, month, day, hour, minute);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.getTime();
};

/** Whether a date string includes an explicit time of day. */
export const hasTimeOfDay = (dateText: string) => {
  const match = stripDatePrefix(dateText).match(DATE_PATTERN);
  return Boolean(match?.[4]);
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The timestamp to sort a piece of writing by. Dates without a time of day
 * sort as if they were written at the end of that day, matching the order
 * global notes were originally listed in. Throws if the date can't be read.
 */
export const dateSortKey = (dateText: string) => {
  const timestamp = parseDateText(dateText);
  if (timestamp === null) {
    throw new Error(`Unparseable date: "${dateText}"`);
  }
  return hasTimeOfDay(dateText) ? timestamp : timestamp + DAY_MS - 1;
};

const decodeBasicEntities = (text: string) =>
  text
    .replace(/&nbsp;/g, " ")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&amp;/g, "&");

/**
 * Finds the last date line (a paragraph such as `<p>— 1/2/26</p>`) in a chunk
 * of rendered HTML. Returns the raw text of the line, including its dash.
 */
export const findDateLineInHtml = (html: string): string | null => {
  let result: string | null = null;
  for (const match of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    const text = decodeBasicEntities(
      match[1].replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(),
    );
    if (isDateText(text) && parseDateText(text) !== null) {
      result = text;
    }
  }
  return result;
};

/** A date line's calendar date, ready to show and to put in a `<time>`. */
export type CalendarDate = {
  /** e.g. "2026-01-18", for the `datetime` attribute. */
  iso: string;
  /** e.g. "January 18, 2026". */
  long: string;
  /** e.g. "Jan 18, 2026". */
  short: string;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * A day in the reader's time zone, e.g. "Dec 12", with the year when it
 * isn't the current one.
 */
export const shortDate = (date: Date, now = new Date()): string => {
  const day = `${MONTHS[date.getMonth()].slice(0, 3)} ${date.getDate()}`;
  return date.getFullYear() === now.getFullYear()
    ? day
    : `${day}, ${date.getFullYear()}`;
};

/**
 * Spells out a date as written on the site, e.g. "— 1/18/26" -> "January 18,
 * 2026". The date is read and written in the same time zone, so it never
 * shifts a day between the build and the reader's browser.
 */
export const calendarDate = (dateText: string): CalendarDate | null => {
  const timestamp = parseDateText(dateText);
  if (timestamp === null) {
    return null;
  }
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    iso: `${year}-${pad(month + 1)}-${pad(day)}`,
    long: `${MONTHS[month]} ${day}, ${year}`,
    short: `${MONTHS[month].slice(0, 3)} ${day}, ${year}`,
  };
};
