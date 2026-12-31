import { smoothstep } from "#lib/math.ts";

export function daylight(now: Date) {
  const hour = now.getHours() + now.getMinutes() / 60;

  // Light mode stays bright overnight, so its midnight has to join the
  // previous evening.
  if (hour < 6) {
    const morning = smoothstep(0, 6, hour);
    return { morning, evening: 1 - morning };
  }
  return { morning: 1 - smoothstep(9, 11, hour), evening: smoothstep(15, 18, hour) };
}

export const START = 6 * 60;
export const NOON = 12 * 60;
export const END = 18 * 60;
export const STEP = 15;

export function fixedDaylight(minutes: number) {
  const offset = (minutes - NOON) / (END - NOON);
  return {
    morning: Math.max(0, -offset),
    evening: Math.max(0, offset),
  };
}

export function nearestPreset(minutes: number) {
  const { morning, evening } = fixedDaylight(minutes);
  if (morning > 0.5) return START;
  return evening > 0.5 ? END : NOON;
}
