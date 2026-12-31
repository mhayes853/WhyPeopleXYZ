import { clamp } from "#lib/math.ts";

const MAGNIFIED_EXTRA_SPACE = 6;
const LENS_REACH_IN_LINES = 2.8;
const JUST_SHORT_OF_END = 0.01;

const magnificationOf = (i: number, focusInLines: number) =>
  Math.exp(-(((i + 0.5 - focusInLines) / LENS_REACH_IN_LINES) ** 2));
const spaceFor = (magnification: number) =>
  1 + MAGNIFIED_EXTRA_SPACE * magnification;

const roomForSunAtEnds = (width: number) => (width < 480 ? 8 : 14);

export type Lens = {
  across: number[];
  magnification: number[];
};

export const layOut = (
  count: number,
  width: number,
  focusInLines: number,
): Lens => {
  const magnification = Array.from({ length: count }, (_, i) =>
    magnificationOf(i, focusInLines),
  );
  const spaces = magnification.map(spaceFor);
  const total = spaces.reduce((sum, space) => sum + space, 0);
  const edge = roomForSunAtEnds(width);
  const scale = (width - 2 * edge) / total;
  let left = edge;
  const across = spaces.map((space) => {
    const middle = left + (space * scale) / 2;
    left += space * scale;
    return middle;
  });
  return { across, magnification };
};

export const focusAt = (count: number, width: number, x: number): number => {
  const edge = roomForSunAtEnds(width);
  const wantedPosition = (x - edge) / (width - 2 * edge);
  const lensPositionAt = (focusInLines: number) => {
    let before = 0;
    let total = 0;
    for (let i = 0; i < count; i++) {
      const space = spaceFor(magnificationOf(i, focusInLines));
      total += space;
      before += space * clamp(focusInLines - i);
    }
    return before / total;
  };
  // The farther along the lens is, the farther across it lands, so halving
  // the range closes in on the spot.
  let low = 0;
  let high = count - JUST_SHORT_OF_END;
  for (let step = 0; step < 16; step++) {
    const middle = (low + high) / 2;
    if (lensPositionAt(middle) < wantedPosition) low = middle;
    else high = middle;
  }
  return high;
};

export class Horizon {
  readonly radius: number;
  #middle: number;
  #top: number;

  constructor(width: number, top: number) {
    const drop = 10 + width * 0.02;
    this.radius = (width ** 2 / 4 + drop ** 2) / (2 * drop);
    this.#middle = width / 2;
    this.#top = top;
  }

  heightAt(x: number): number {
    const { radius } = this;
    return (
      this.#top + radius - Math.sqrt(radius ** 2 - (x - this.#middle) ** 2)
    );
  }

  leanAt(x: number): number {
    return Math.asin((x - this.#middle) / this.radius);
  }
}

export const lengthOf = (words: number) => Math.sqrt(Math.min(words / 2400, 1));

export type MonthStart = {
  index: number;
  label: string;
  hasYear: boolean;
};

export const monthStarts = (
  writings: { iso: string; date: string }[],
): MonthStart[] =>
  writings.flatMap(({ iso, date }, index) => {
    if (index > 0 && writings[index - 1].iso.slice(0, 7) === iso.slice(0, 7)) {
      return [];
    }
    const month = date.slice(0, 3);
    const hasYear = index === 0 || month === "Dec";
    const label = hasYear ? `${month} ${iso.slice(0, 4)}` : month;
    return [{ index, label, hasYear }];
  });
