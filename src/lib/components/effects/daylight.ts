// Midday is the unmodified view. These are the strengths of the cool
// morning light and the warm evening light at the visitor's local time.
export function daylight(now: Date) {
  const hour = now.getHours() + now.getMinutes() / 60;
  const fade = (start: number, end: number) => {
    const t = Math.max(0, Math.min(1, (hour - start) / (end - start)));
    return t * t * (3 - 2 * t);
  };

  // Light mode stays bright overnight and meets the previous evening
  // at midnight. The site theme is still the visitor's choice.
  if (hour < 6) {
    const morning = fade(0, 6);
    return { morning, evening: 1 - morning };
  }
  return { morning: 1 - fade(9, 11), evening: fade(15, 18) };
}

// Fixed time uses the entire slider. Every step changes the lighting,
// including the hours when the automatic schedule holds a look steady.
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

// The preset whose look dominates the blend. Midday keeps the even splits.
export function nearestPreset(minutes: number) {
  const { morning, evening } = fixedDaylight(minutes);
  if (morning > 0.5) return START;
  return evening > 0.5 ? END : NOON;
}
