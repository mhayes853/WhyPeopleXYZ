import { expect, it } from "vitest";
import { cloudClock, vistaCamera } from "./vista.ts";

it("keeps the needle fixed to the same spot in the city as the camera pulls back", () => {
  const camera = (y: number) => vistaCamera(y, 1280, 800, 7200, 0.08);
  const top = camera(0);
  const bottom = camera(6400);
  expect(top.needleX).toBeCloseTo(0.08);
  expect(top.needleScale).toBe(1);
  expect(bottom.zoom).toBe(1);
  expect(bottom.horizon).toBeCloseTo(0.46);
  expect(bottom.needleX).toBeGreaterThan(top.needleX);
  expect(bottom.needleScale).toBeLessThan(1);
  for (const y of [0, 200, 800, 3200, 6400]) {
    const view = camera(y);
    expect((view.needleX - 0.5) / view.zoom).toBeCloseTo(
      (top.needleX - 0.5) / top.zoom,
    );
    expect(view.needleScale).toBeCloseTo(view.zoom / top.zoom);
    const toFarthestEdge = Math.max(view.horizon, 1 - view.horizon);
    expect(toFarthestEdge).toBeLessThanOrEqual(0.54 * view.zoom);
  }
  expect(camera(-100)).toEqual(top);
  expect(camera(6500)).toEqual(bottom);
});

const HIGHEST_RING = 0.38;

it("crops the photograph on wide screens, without exposing its edges", () => {
  for (const width of [1280, 1920, 2560, 3440, 5120]) {
    for (const y of [0, 800, 6400]) {
      const { visibleFraction, horizon, zoom } = vistaCamera(y, width, 1440, 9000, 0.1);
      // Its width fills the screen, so its height has to follow.
      if (visibleFraction < 1) {
        expect(visibleFraction * width).toBeCloseTo(1.6 * 1.08 * 1440);
      }
      expect(Math.max(horizon, 1 - horizon) * visibleFraction).toBeLessThanOrEqual(
        0.54 * zoom,
      );
      expect(horizon).toBeGreaterThan(HIGHEST_RING);
    }
  }
});

it("slows down but keeps moving through the last screen of a long article", () => {
  const travel = (screen: number) =>
    vistaCamera(screen * 800, 1280, 800, 101 * 800, 0.08).travel;
  let previous = Infinity;
  for (let screen = 1; screen <= 100; screen++) {
    const step = travel(screen) - travel(screen - 1);
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThan(previous);
    previous = step;
  }
  expect(travel(100)).toBe(1);
});

it("limits the pullback on pages with very little room to scroll", () => {
  expect(vistaCamera(0, 1280, 800, 800, 0.1).travel).toBe(0);
  expect(vistaCamera(10, 1280, 800, 810, 0.1).travel).toBeLessThan(0.01);
  expect(vistaCamera(100, 1280, 800, 810, 0.1)).toEqual(vistaCamera(10, 1280, 800, 810, 0.1));
});

it("adds wind in either direction and settles to the original drift without rewinding", () => {
  for (const direction of [-1, 1]) {
    const advance = cloudClock();
    expect(advance(0, 0)).toBe(0);
    expect(advance(100, 0)).toBeCloseTo(0.1);
    const gust = advance(200, direction * 0.1) - 0.1;
    expect(gust).toBeGreaterThan(0.1);
    expect(gust).toBeLessThan(0.47);
    let previous = 0.1 + gust;
    for (let now = 300; now <= 3000; now += 100) {
      const next = advance(now, 0);
      expect(next - previous).toBeGreaterThanOrEqual(0.09999);
      expect(next - previous).toBeLessThan(gust);
      previous = next;
    }
    expect(advance(3100, 0) - previous).toBeCloseTo(0.1, 4);
    expect(advance(60000, 0) - previous).toBeLessThan(0.3);
  }
});
