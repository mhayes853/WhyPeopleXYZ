import { expect, test } from "vitest";
import { clamp, mix, smooth, smoothstep } from "./math.ts";

test("clamp keeps a value in range, from 0 to 1 by default", () => {
  expect([-1, 0.4, 3].map((value) => clamp(value))).toEqual([0, 0.4, 1]);
  expect(clamp(-9, -4, 4)).toBe(-4);
  expect(clamp(9, -4, 4)).toBe(4);
});

test("mix goes from one value to the other", () => {
  expect(mix(10, 20, 0)).toBe(10);
  expect(mix(10, 20, 0.25)).toBe(12.5);
  expect(mix(10, 20, 1)).toBe(20);
});

test("smooth leaves the ends and the middle in place", () => {
  expect([0, 0.5, 1].map(smooth)).toEqual([0, 0.5, 1]);
  expect(smooth(0.1)).toBeLessThan(0.1);
});

test("smoothstep runs either way, and stops at its ends", () => {
  expect(smoothstep(2, 4, 1)).toBe(0);
  expect(smoothstep(2, 4, 3)).toBe(0.5);
  expect(smoothstep(2, 4, 9)).toBe(1);
  expect(smoothstep(4, 2, 1)).toBe(1);
});
