/**
 * Where everything goes in the timeline below an article: one line for each
 * piece of writing, standing side by side along a planet's horizon. There
 * are far too many to tell apart, so a lens spreads out the few around one
 * spot. All distances are in CSS pixels.
 */

import { clamp } from "#lib/math.ts";

// How much wider the space around a line gets in the middle of the lens,
// and how many lines the lens reaches to either side.
const STRENGTH = 6;
const REACH = 2.8;

/** How magnified the lens over `focus` makes line `i`, from 0 to 1. */
const nearness = (i: number, focus: number) =>
  Math.exp(-(((i + 0.5 - focus) / REACH) ** 2));
const spaceFor = (near: number) => 1 + STRENGTH * near;

/** The space left at either end, so the sun has room there. */
const inset = (width: number) => (width < 480 ? 8 : 14);

export type Lens = {
  /** How far across each line stands. */
  across: number[];
  /** How magnified each one is, from 0 to 1. */
  near: number[];
};

/**
 * Lays out the lines with the lens over `focus`, which counts lines from
 * the left: 2.5 is the middle of the third.
 */
export const layOut = (count: number, width: number, focus: number): Lens => {
  const near = Array.from({ length: count }, (_, i) =>
    nearness(i, focus),
  );
  const spaces = near.map(spaceFor);
  const total = spaces.reduce((sum, space) => sum + space, 0);
  const edge = inset(width);
  const scale = (width - 2 * edge) / total;
  let left = edge;
  const across = spaces.map((space) => {
    const middle = left + (space * scale) / 2;
    left += space * scale;
    return middle;
  });
  return { across, near };
};

/**
 * Where to put the lens so that what's under a pointer at `x` stays under
 * it. Rounded down, it's the line being pointed at.
 */
export const focusAt = (count: number, width: number, x: number): number => {
  const edge = inset(width);
  const wanted = (x - edge) / (width - 2 * edge);
  /** How far across the lens itself ends up, from 0 to 1. */
  const landsAt = (focus: number) => {
    let before = 0;
    let total = 0;
    for (let i = 0; i < count; i++) {
      const space = spaceFor(nearness(i, focus));
      total += space;
      before += space * clamp(focus - i);
    }
    return before / total;
  };
  // The farther along the lens is, the farther across it lands, so halving
  // the range closes in on the spot.
  let low = 0;
  // Just short of the end, which would be past the last line.
  let high = count - 0.01;
  for (let step = 0; step < 16; step++) {
    const middle = (low + high) / 2;
    if (landsAt(middle) < wanted) low = middle;
    else high = middle;
  }
  return high;
};

/** A shallow arc across the width, with its highest point at `top`. */
export class Horizon {
  /** The planet's radius. */
  readonly radius: number;
  #middle: number;
  #top: number;

  constructor(width: number, top: number) {
    const drop = 10 + width * 0.02;
    this.radius = (width ** 2 / 4 + drop ** 2) / (2 * drop);
    this.#middle = width / 2;
    this.#top = top;
  }

  /** How far down the horizon is at `x`. */
  heightAt(x: number): number {
    const { radius } = this;
    return (
      this.#top + radius - Math.sqrt(radius ** 2 - (x - this.#middle) ** 2)
    );
  }

  /** How far something upright at `x` leans, in radians. */
  leanAt(x: number): number {
    return Math.asin((x - this.#middle) / this.radius);
  }
}

/** How tall a line is, from 0 to 1, given how much was written. */
export const lengthOf = (words: number) => Math.sqrt(Math.min(words / 2400, 1));

export type MonthStart = {
  /** The index of its newest writing. */
  index: number;
  /** e.g. "Oct", with the year for the first and for each December. */
  label: string;
  /** Whether the label has the year. */
  year: boolean;
};

/** Where each month begins among writings that are sorted newest first. */
export const monthStarts = (
  writings: { iso: string; date: string }[],
): MonthStart[] =>
  writings.flatMap(({ iso, date }, index) => {
    if (index > 0 && writings[index - 1].iso.slice(0, 7) === iso.slice(0, 7)) {
      return [];
    }
    const month = date.slice(0, 3);
    const year = index === 0 || month === "Dec";
    return [{ index, label: year ? `${month} ${iso.slice(0, 4)}` : month, year }];
  });
