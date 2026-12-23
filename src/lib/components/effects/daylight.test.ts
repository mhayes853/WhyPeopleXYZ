import { expect, it } from "vitest";
import { daylight } from "./daylight.ts";

const at = (hour: number, minute = 0) =>
  daylight(new Date(2026, 5, 1, hour, minute));

it("holds the three looks between local-time transitions", () => {
  for (const hour of [6, 8, 9]) {
    expect(at(hour)).toEqual({ morning: 1, evening: 0 });
  }
  for (const hour of [11, 12, 15]) {
    expect(at(hour)).toEqual({ morning: 0, evening: 0 });
  }
  for (const hour of [18, 21, 0]) {
    expect(at(hour)).toEqual({ morning: 0, evening: 1 });
  }
});

it("eases between looks and carries evening through midnight", () => {
  expect(at(9, 30).morning).toBe(0.84375);
  expect(at(10)).toEqual({ morning: 0.5, evening: 0 });
  expect(at(16, 30)).toEqual({ morning: 0, evening: 0.5 });
  expect(at(23, 59)).toEqual(at(0));
  expect(at(3)).toEqual({ morning: 0.5, evening: 0.5 });
});
