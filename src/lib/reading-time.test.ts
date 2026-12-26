import { describe, expect, it } from "vitest";
import {
  estimateReadingTime,
  minutesLeft,
  readingProgress,
  readingSections,
  shareRead,
} from "./reading-time";

describe("readingProgress", () => {
  it("keeps the initial reading time at the top, even for short articles", () => {
    expect(readingProgress(0, 600, 800)).toBe(0);
    expect(readingProgress(-10, 610, 800)).toBe(0);
  });

  it("counts only the article and finishes before the navigation below it", () => {
    expect(readingProgress(500, 1300, 800)).toBe(0.5);
    expect(readingProgress(999.5, 800.5, 800)).toBe(1);
    expect(readingProgress(1200, 600, 800)).toBe(1);
  });

  it("resumes counting if the last line moves out of view", () => {
    expect(readingProgress(1000, 800, 800)).toBe(1);
    expect(readingProgress(1000, 800, 700)).toBeLessThan(1);
    expect(readingProgress(970, 830, 800)).toBeLessThan(1);
  });
});

describe("minutesLeft", () => {
  it("counts down from the full reading time and rounds up", () => {
    expect(minutesLeft(7, 0)).toBe("7 min left");
    expect(minutesLeft(7, 0.5)).toBe("4 min left");
    expect(minutesLeft(7, 0.99)).toBe("1 min left");
    expect(minutesLeft(7, 1)).toBe("Finished");
  });
});

describe("readingSections", () => {
  it("treats an article without headings as one unnamed section", () => {
    expect(readingSections([], 1000)).toEqual([
      { name: null, start: 0, end: 1 },
    ]);
  });

  it("splits at the headings, with the introduction on its own", () => {
    const headings = [
      { name: "One", top: 200 },
      { name: "Two", top: 700 },
    ];
    expect(readingSections(headings, 1000)).toEqual([
      { name: null, start: 0, end: 0.2 },
      { name: "One", start: 0.2, end: 0.7 },
      { name: "Two", start: 0.7, end: 1 },
    ]);
  });

  it("has no introduction when a heading comes first", () => {
    expect(readingSections([{ name: "One", top: 0 }], 1000)).toEqual([
      { name: "One", start: 0, end: 1 },
    ]);
  });

  it("leaves out headings that can't reach the top of the screen", () => {
    const headings = [
      { name: "One", top: 500 },
      { name: "Two", top: 1100 },
    ];
    expect(readingSections(headings, 1000).map(({ name }) => name)).toEqual([
      null,
      "One",
    ]);
  });

  it("leaves out a sliver of a section at the very end", () => {
    const headings = [
      { name: "One", top: 500 },
      { name: "Two", top: 998 },
    ];
    expect(readingSections(headings, 1000).at(-1)).toEqual({
      name: "One",
      start: 0.5,
      end: 1,
    });
  });

  it("has no sections when there is nothing to scroll", () => {
    expect(readingSections([{ name: "One", top: 0 }], -50)).toEqual([]);
  });
});

describe("shareRead", () => {
  it("fills each section in turn", () => {
    const section = { name: null, start: 0.2, end: 0.6 };
    expect(shareRead(section, 0.1)).toBe(0);
    expect(shareRead(section, 0.4)).toBeCloseTo(0.5);
    expect(shareRead(section, 0.9)).toBe(1);
  });
});

describe("estimateReadingTime", () => {
  it("returns 0 when the text has no readable words", () => {
    expect(estimateReadingTime("")).toBe(0);
    expect(estimateReadingTime("   \n   ")).toBe(0);
  });

  it("returns 1 minute for short text fragments", () => {
    const shortText = "word ".repeat(50).trim();
    expect(estimateReadingTime(shortText)).toBe(1);
  });

  it("rounds up fractional minute estimates", () => {
    const threeHundredWords = "word ".repeat(300).trim();
    expect(estimateReadingTime(threeHundredWords)).toBe(2);
  });
});
