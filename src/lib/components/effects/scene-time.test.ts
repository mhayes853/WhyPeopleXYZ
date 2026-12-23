import { afterEach, expect, it, vi } from "vitest";
import { NOON } from "./daylight.ts";

async function load() {
  vi.resetModules();
  vi.stubGlobal("window", globalThis);
  return (await import("./scene-time.svelte.ts")).sceneTime;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("remembers the mode and last fixed time independently across visits", async () => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  const first = await load();
  expect(first.automatic).toBe(true);
  first.setFixed(555);
  const second = await load();
  expect(second.automatic).toBe(false);
  expect(second.minutes).toBe(555);
  second.setAutomatic(true);
  const third = await load();
  expect(third.automatic).toBe(true);
  third.setAutomatic(false);
  expect(third.minutes).toBe(555);
});

it("ignores invalid times and still works if saving is blocked", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => JSON.stringify({ automatic: false, minutes: 5555 }),
    setItem: () => {
      throw new Error("Storage disabled");
    },
  });
  const clock = await load();
  expect(clock.automatic).toBe(true);
  expect(clock.minutes).toBe(NOON);
  clock.setFixed(900);
  expect(clock.minutes).toBe(900);
  expect(clock.automatic).toBe(false);
});

it("ticks on the minute and catches up when the tab becomes visible", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 5, 1, 9, 29, 59));
  const page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("document", page);
  vi.stubGlobal("localStorage", { getItem: () => null });
  const clock = await load();
  const stop = clock.followClock();
  vi.advanceTimersByTime(1000);
  expect(clock.now.getMinutes()).toBe(30);
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(120_000);
  expect(clock.now.getMinutes()).toBe(30);
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(clock.now.getMinutes()).toBe(32);
  stop();
  expect(vi.getTimerCount()).toBe(0);
});
