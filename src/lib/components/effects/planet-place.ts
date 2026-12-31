import type { PlanetGeometry } from "./planet.ts";

export type Shade = readonly [
  start: number,
  end: number,
  lowestBrightness: number,
];

export type PlanetPlace = PlanetGeometry & {
  down: Shade;
  across: Shade;
};

type Size = { width: number; height: number };

const ONE_COLUMN_MAX_WIDTH = 860;

export const besideArticle = (
  { width, height }: Size,
  columnRight: number,
): PlanetPlace => {
  const down: Shade = [0, height, 1];
  if (width > ONE_COLUMN_MAX_WIDTH) {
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

export const behindPortrait = (
  { width, height }: Size,
  portrait: { top: number; right: number } & Size,
): PlanetPlace => {
  const bottom = portrait.top + portrait.height;
  if (width > ONE_COLUMN_MAX_WIDTH) {
    const radius = portrait.height * 1.02;
    const x = portrait.right + portrait.width * 0.02;
    const limb = x - radius;
    return {
      x,
      y: portrait.top + portrait.height * 0.82,
      radius,
      // A long, gentle falloff, so the content below the hero reads clearly
      // without the planet looking cut off.
      down: [
        bottom - portrait.height * 0.1,
        Math.max(bottom + portrait.height * 0.6, height),
        0.5,
      ],
      // The belt is behind the text, which has to stay easy to read.
      across: [limb - 200, limb + 70, 0.28],
    };
  }
  // Its top just clears the header.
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
