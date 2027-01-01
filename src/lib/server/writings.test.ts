import { describe, expect, it } from "vitest";
import { homeSections } from "../content/home";
import { dateSortKey } from "../dates";
import { getNeighbors, getWritingsNewestFirst } from "./writings";

describe("getWritingsNewestFirst", () => {
  it("lists every essay and note once, newest first", () => {
    const writings = getWritingsNewestFirst();
    expect(new Set(writings.map(({ href }) => href)).size).toBe(writings.length);
    expect(writings.filter(({ essay }) => essay)).toHaveLength(
      homeSections.flatMap(({ cards }) => cards).length,
    );
    const keys = writings.map(({ date }) => dateSortKey(date));
    expect(keys).toEqual(keys.toSorted((a, b) => b - a));
  });
});

describe("getNeighbors", () => {
  it("leads through every writing, essays and notes alike", () => {
    const writings = getWritingsNewestFirst();
    const visited: string[] = [];
    let href: string | undefined = writings[0].href;
    while (href) {
      visited.push(href);
      href = getNeighbors(href)?.older?.href;
    }
    expect(visited).toEqual(writings.map(({ href }) => href));
  });

  it("stops at either end", () => {
    const writings = getWritingsNewestFirst();
    expect(getNeighbors(writings[0].href)?.newer).toBeNull();
    expect(getNeighbors(writings.at(-1)!.href)?.older).toBeNull();
  });

  it("tells essays from notes", () => {
    const writings = getWritingsNewestFirst();
    for (const [i, { essay }] of writings.slice(1).entries()) {
      expect(getNeighbors(writings[i].href)?.older?.essay).toBe(!!essay);
    }
  });

  it("has none for a page that isn't in the timeline", () => {
    expect(getNeighbors("/about")).toBeNull();
  });
});
