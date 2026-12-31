/** Small numeric helpers shared by the scenes and the interface. */

/** Keeps `value` between `min` and `max`, which are 0 and 1 by default. */
export const clamp = (value: number, min = 0, max = 1) =>
  Math.max(min, Math.min(value, max));

/** The value `t` of the way from `a` to `b`. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Eases `t`, from 0 to 1, in and out. */
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** Climbs smoothly from 0 at `from` to 1 at `to`, like GLSL's. */
export const smoothstep = (from: number, to: number, x: number) =>
  smooth(clamp((x - from) / (to - from)));
