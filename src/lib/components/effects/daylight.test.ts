import { expect, it } from "vitest";
import {
  daylight,
  END,
  fixedDaylight,
  nearestPreset,
  NOON,
  START,
  STEP,
} from "./daylight.ts";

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

it("matches each preset and interpolates across the full fixed range", () => {
  expect(fixedDaylight(6 * 60)).toEqual(at(6));
  expect(fixedDaylight(9 * 60)).toEqual({ morning: 0.5, evening: 0 });
  expect(fixedDaylight(12 * 60)).toEqual(at(12));
  expect(fixedDaylight(15 * 60)).toEqual({ morning: 0, evening: 0.5 });
  expect(fixedDaylight(18 * 60)).toEqual(at(18));

  for (let t = START; t < END; t += STEP) {
    const a = fixedDaylight(t);
    const b = fixedDaylight(t + STEP);
    expect(b.evening - b.morning).toBeGreaterThan(a.evening - a.morning);
  }
});

it("finds the nearest preset, giving Midday the even splits", () => {
  for (const t of [START, 8 * 60 + 45]) expect(nearestPreset(t)).toBe(START);
  for (const t of [9 * 60, NOON, 15 * 60]) expect(nearestPreset(t)).toBe(NOON);
  for (const t of [15 * 60 + 15, END]) expect(nearestPreset(t)).toBe(END);
});
