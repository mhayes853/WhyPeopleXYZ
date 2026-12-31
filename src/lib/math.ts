export const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(value, max));

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const smooth = (t: number) => t * t * (3 - 2 * t);

export const smoothstep = (from: number, to: number, x: number) =>
  smooth(clamp((x - from) / (to - from)));
