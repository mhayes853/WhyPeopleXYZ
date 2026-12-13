import { describe, expect, it } from "vitest";
import { estimateReadingTime, readingProgress } from "./reading-time";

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
