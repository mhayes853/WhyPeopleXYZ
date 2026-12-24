import { describe, expect, it } from "vitest";
import { buildTimeline } from "./timeline";

const note = (title: string, date: string) => ({ href: `/${title}`, title, date });

describe("buildTimeline", () => {
  it("groups writings by month, newest first", () => {
    const months = buildTimeline([
      note("a", "6/7/2025"),
      note("b", "1/18/26"),
      note("c", "1/2/26"),
      note("d", "1/31/25"),
    ]);
    expect(
      months.map(({ iso, name, year, entries }) => [
        iso,
        name,
        year,
        entries.map(({ title, day }) => `${title} ${day}`),
      ]),
    ).toEqual([
      ["2026-01", "January", "2026", ["b Jan 18", "c Jan 2"]],
      ["2025-06", "June", "2025", ["a Jun 7"]],
      ["2025-01", "January", "2025", ["d Jan 31"]],
    ]);
  });

  it("orders a day's writings by time, and keeps their order without one", () => {
    const [month] = buildTimeline([
      note("morning", "2/26/26 (4:26 AM)"),
      note("first", "2/26/26"),
      note("second", "2/26/26"),
      note("evening", "2/26/26 (9 PM)"),
    ]);
    expect(month.entries.map(({ title }) => title)).toEqual([
      "first",
      "second",
      "evening",
      "morning",
    ]);
  });

  it("carries an essay's details through", () => {
    const essay = { subtitle: "Why", theme: "Swift Bits" };
    const [month] = buildTimeline([{ ...note("a", "6/7/2025"), essay }]);
    expect(month.entries[0]).toEqual({
      href: "/a",
      title: "a",
      essay,
      iso: "2025-06-07",
      day: "Jun 7",
    });
  });

  it("throws for a date it can't read", () => {
    expect(() => buildTimeline([note("a", "soon")])).toThrow();
  });
});
