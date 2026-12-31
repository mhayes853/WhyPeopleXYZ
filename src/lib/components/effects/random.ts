import { mix, smooth } from "#lib/math.ts";

export const seededRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const valueNoise = (rand: () => number) => {
  // The mask below only wraps around a power of two.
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
