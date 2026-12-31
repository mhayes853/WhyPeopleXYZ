/** Where the planet sits in the night sky, and how it dims behind writing. */
import type { PlanetGeometry } from "./planet.ts";

/**
 * Where a shade starts and ends, in CSS pixels, and how much shows through
 * where it's deepest.
 */
export type Shade = readonly [start: number, end: number, floor: number];

export type PlanetPlace = PlanetGeometry & {
  /** Deepens down the screen. */
  down: Shade;
  /** Deepest on the left, and gone by its end on the right. */
  across: Shade;
};

type Size = { width: number; height: number };

// Narrower than this, the pages are one column across the whole screen.
const WIDE = 860;

/**
 * On an article, low on the right, beside the column of writing, which ends
 * at `columnRight`.
 */
export const besideArticle = (
  { width, height }: Size,
  columnRight: number,
): PlanetPlace => {
  const down: Shade = [0, height, 1];
  if (width > WIDE) {
    const radius = height * 0.62;
    return {
      x: Math.max(columnRight + radius * 0.75, width - radius * 0.32),
      y: height * 0.92,
      radius,
      down,
      across: [columnRight - 40, columnRight + 140, 0.22],
    };
  }
  // Behind the writing, so just a dim crescent in the corner.
  return {
    x: width * 0.92,
    y: height * 0.95,
    radius: width * 0.55,
    down,
    across: [width, width, 0.3],
  };
};

/**
 * On the home page, rising behind the portrait, which is where it is with
 * the page at the top.
 */
export const behindPortrait = (
  { width, height }: Size,
  portrait: { top: number; right: number } & Size,
): PlanetPlace => {
  const bottom = portrait.top + portrait.height;
  if (width > WIDE) {
    // A giant beside the text column.
    const radius = portrait.height * 1.02;
    const x = portrait.right + portrait.width * 0.02;
    const limb = x - radius;
    return {
      x,
      y: portrait.top + portrait.height * 0.82,
      radius,
      // A long, gentle falloff toward the bottom of the screen, so the
      // content below the hero reads clearly without the planet looking cut
      // off.
      down: [
        bottom - portrait.height * 0.1,
        Math.max(bottom + portrait.height * 0.6, height),
        0.5,
      ],
      // The belt recedes behind the text, so it stays easy to read.
      across: [limb - 200, limb + 70, 0.28],
    };
  }
  // Stacked: the planet frames the portrait from behind, its top just
  // clearing the header.
  return {
    x: portrait.right - portrait.width * 0.25,
    y: portrait.top + portrait.height * 0.72,
    radius: portrait.height * 0.88,
    down: [
      bottom - portrait.height * 0.15,
      bottom + portrait.height * 0.6,
      0.3,
    ],
    across: [0, 0, 1],
  };
};
