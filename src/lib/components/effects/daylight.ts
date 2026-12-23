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
