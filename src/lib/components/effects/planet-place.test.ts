import { expect, test } from "vitest";
import { behindPortrait, besideArticle } from "./planet-place.ts";

const portrait = { top: 200, right: 1200, width: 340, height: 450 };

test("the planet stays clear of an article's column", () => {
  const { x, radius, across } = besideArticle({ width: 1440, height: 900 }, 1056);
  expect(x - radius * 0.75).toBeGreaterThanOrEqual(1056);
  // By the right of the column, some of the shade still covers it.
  expect(across[0]).toBeLessThan(1056);
  expect(across[1]).toBeGreaterThan(1056);
});

test("on a phone, all of the planet is dim behind an article", () => {
  const { across } = besideArticle({ width: 390, height: 844 }, 370);
  expect(across[0]).toBe(390);
  expect(across[2]).toBeLessThan(0.5);
});

test("the planet rises behind the portrait", () => {
  for (const width of [1440, 390]) {
    const { x, y, radius } = behindPortrait({ width, height: 900 }, portrait);
    expect(y - radius).toBeLessThan(portrait.top);
    expect(Math.abs(x - portrait.right)).toBeLessThan(radius);
  }
});

test("the shade below the portrait reaches the bottom of a tall screen", () => {
  const { down } = behindPortrait({ width: 1440, height: 2000 }, portrait);
  expect(down[1]).toBe(2000);
});
