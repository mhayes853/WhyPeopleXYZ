/** Random numbers and noise that are the same every time. */

import { mix, smooth } from "#lib/math.ts";

/** A small seeded random number generator, so scenes look the same each visit. */
export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Smooth 2D value noise, from 0 to 1, that repeats every 64 units. */
export const valueNoise = (rand: () => number) => {
  // A power of two, so the mask below wraps around the grid.
  const size = 64;
  const wrap = size - 1;
  const grid = Float32Array.from({ length: size * size }, rand);
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = smooth(fx);
    fy = smooth(fy);
    const left = xi & wrap;
    const right = (xi + 1) & wrap;
    const upper = (yi & wrap) * size;
    const lower = ((yi + 1) & wrap) * size;
    const top = mix(grid[upper + left], grid[upper + right], fx);
    const bottom = mix(grid[lower + left], grid[lower + right], fx);
    return mix(top, bottom, fy);
  };
};
