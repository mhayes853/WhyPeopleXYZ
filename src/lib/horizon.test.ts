import { describe, expect, it } from "vitest";
import {
  Horizon,
  focusAt,
  layOut,
  lengthOf,
  monthStarts,
} from "./horizon";

const COUNT = 137;

describe("layOut", () => {
  it("keeps every line in order and inside the width", () => {
    for (const width of [320, 672]) {
      for (const focus of [0.5, 70.5, COUNT - 0.5]) {
        const { across } = layOut(COUNT, width, focus);
        expect(across).toEqual(across.toSorted((a, b) => a - b));
        expect(across[0]).toBeGreaterThan(0);
        expect(across.at(-1)).toBeLessThan(width);
      }
    }
  });

  it("spreads out the lines under the lens", () => {
    const { across, near } = layOut(COUNT, 672, 70.5);
    expect(near[70]).toBe(1);
    expect(across[71] - across[70]).toBeGreaterThan(20);
    expect(across[11] - across[10]).toBeLessThan(5);
  });
});

describe("focusAt", () => {
  it("magnifies the line that's under the pointer", () => {
    for (const width of [335, 672]) {
      for (let x = 0; x <= width; x += 5) {
        const focus = focusAt(COUNT, width, x);
        const { across } = layOut(COUNT, width, focus);
        const pointed = Math.floor(focus);
        // Past the outermost lines, it stays on them.
        const reachable = Math.max(across[0], Math.min(across.at(-1)!, x));
        const nearest = Math.min(...across.map((a) => Math.abs(a - reachable)));
        expect(Math.abs(across[pointed] - reachable) - nearest).toBeLessThan(2);
      }
    }
  });

  it("reaches both ends, and never past them", () => {
    expect(Math.floor(focusAt(COUNT, 672, -50))).toBe(0);
    expect(Math.floor(focusAt(COUNT, 672, 0))).toBe(0);
    expect(Math.floor(focusAt(COUNT, 672, 672))).toBe(COUNT - 1);
    expect(Math.floor(focusAt(COUNT, 672, 900))).toBe(COUNT - 1);
  });
});

describe("Horizon", () => {
  it("is highest in the middle, and falls off evenly", () => {
    const horizon = new Horizon(672, 40);
    expect(horizon.heightAt(336)).toBeCloseTo(40);
    expect(horizon.heightAt(0)).toBeCloseTo(40 + 10 + 672 * 0.02);
    expect(horizon.heightAt(0)).toBeCloseTo(horizon.heightAt(672));
    expect(horizon.leanAt(336)).toBe(0);
    expect(horizon.leanAt(0)).toBeCloseTo(-horizon.leanAt(672));
  });
});

describe("lengthOf", () => {
  it("grows with the words, up to a limit", () => {
    expect(lengthOf(0)).toBe(0);
    expect(lengthOf(600)).toBeCloseTo(0.5);
    expect(lengthOf(2400)).toBe(1);
    expect(lengthOf(5000)).toBe(1);
  });
});

describe("monthStarts", () => {
  it("finds where months begin, and names the year when it changes", () => {
    expect(
      monthStarts([
        { iso: "2026-02-20", date: "Feb 20, 2026" },
        { iso: "2026-02-01", date: "Feb 1, 2026" },
        { iso: "2026-01-09", date: "Jan 9, 2026" },
        { iso: "2025-12-31", date: "Dec 31, 2025" },
        { iso: "2025-02-01", date: "Feb 1, 2025" },
      ]),
    ).toEqual([
      { index: 0, label: "Feb 2026", year: true },
      { index: 2, label: "Jan", year: false },
      { index: 3, label: "Dec 2025", year: true },
      { index: 4, label: "Feb", year: false },
    ]);
  });
});
