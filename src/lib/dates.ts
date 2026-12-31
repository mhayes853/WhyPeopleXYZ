const DATE_PREFIX = /^[-—–]{1,2}\s*/;

const DATE_PATTERN =
  /^(?<month>\d{1,2})\/(?<day>\d{1,2})\/(?<year>\d{2,4})(?:\s+\(?(?<hour>\d{1,2})(?::(?<minute>\d{2}))?\s*(?<meridiem>am|pm)?\)?)?$/i;

export const isDateText = (text: string) =>
  text.startsWith("—") || text.startsWith("--") || text.startsWith("–");

export const stripDatePrefix = (dateText: string) =>
  dateText.replace(DATE_PREFIX, "").trim();

export const parseDateText = (dateText: string): number | null => {
  const parts = stripDatePrefix(dateText).match(DATE_PATTERN)?.groups;
  if (!parts) {
    return null;
  }
  const month = Number.parseInt(parts.month, 10) - 1;
  const day = Number.parseInt(parts.day, 10);
  let year = Number.parseInt(parts.year, 10);
  if (year < 100) {
    year += 2000;
  }
  let hour = parts.hour ? Number.parseInt(parts.hour, 10) : 0;
  const minute = parts.minute ? Number.parseInt(parts.minute, 10) : 0;
  const meridiem = parts.meridiem?.toLowerCase();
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

export const hasTimeOfDay = (dateText: string) => {
  const parts = stripDatePrefix(dateText).match(DATE_PATTERN)?.groups;
  return Boolean(parts?.hour);
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Dates without a time of day sort as if they were written at the end of that
// day, matching the order global notes were originally listed in.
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

export type CalendarDate = {
  iso: string;
  long: string;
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

export const shortDate = (date: Date, now = new Date()): string => {
  const day = `${MONTHS[date.getMonth()].slice(0, 3)} ${date.getDate()}`;
  return date.getFullYear() === now.getFullYear()
    ? day
    : `${day}, ${date.getFullYear()}`;
};

// The date is read and written in the same time zone, so it never shifts a day
// between the build and the reader's browser.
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
