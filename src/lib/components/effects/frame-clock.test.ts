import { afterEach, expect, it, vi, type MockInstance } from "vitest";
import { EVERY_FRAME, onFrame, sceneClock } from "./frame-clock.ts";

const page = Object.assign(new EventTarget(), { hidden: false });
let stops: (() => void)[] = [];

class FakeClock {
  readonly frames: number[] = [];
  #requestedFrame: FrameRequestCallback | undefined;
  #now: MockInstance<() => number>;

  constructor(cadence: number | (() => number) = 1) {
    vi.useFakeTimers();
    vi.stubGlobal("document", page);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      this.#requestedFrame = callback;
      return 1;
    });
    vi.stubGlobal(
      "cancelAnimationFrame",
      vi.fn(() => (this.#requestedFrame = undefined)),
    );
    this.#now = vi.spyOn(performance, "now");
    const seconds = sceneClock(60, false);
    stops.push(onFrame(() => this.frames.push(seconds()), cadence));
    this.#now.mockReturnValue(0);
  }

  get awake() {
    return this.#requestedFrame !== undefined;
  }

  showFrame(timestamp: number, deliveredAt = timestamp) {
    this.waitUntil(deliveredAt);
    const callback = this.#requestedFrame;
    this.#requestedFrame = undefined;
    callback?.(timestamp);
  }

  waitUntil(time: number) {
    const before = performance.now();
    this.#now.mockReturnValue(time);
    vi.advanceTimersByTime(Math.max(0, time - before));
  }
}

afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("advances one step after a stall without drawing a catch-up frame", () => {
  const clock = new FakeClock();
  clock.showFrame(100);
  clock.showFrame(150);
  clock.showFrame(200, 433);
  clock.showFrame(434);
  clock.showFrame(483);
  expect(clock.frames).toEqual([60.05, 60.1, 60.15, 60.2]);
});

it("keeps a steady 20 Hz through display jitter and pauses in hidden tabs", () => {
  const clock = new FakeClock();
  const still = sceneClock(250, true);
  clock.showFrame(100);
  clock.showFrame(117);
  clock.showFrame(134);
  clock.showFrame(148);
  clock.showFrame(166);
  clock.showFrame(183);
  clock.showFrame(201);
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(cancelAnimationFrame).toHaveBeenCalled();
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  clock.showFrame(30000);
  expect(clock.frames).toEqual([60.05, 60.1, 60.15, 60.2]);
  expect(still()).toBe(250);
});

const FRAME_MS = 10;
const at = (frames: number) => 100 + frames * FRAME_MS;

it("sleeps between ticks once it knows the display's rhythm", () => {
  const clock = new FakeClock();
  clock.showFrame(at(0));
  expect(clock.frames).toHaveLength(1);
  // It takes two frames in a row to know when the next tick's will come.
  expect(clock.awake).toBe(true);
  clock.showFrame(at(1));
  expect(clock.awake).toBe(false);
  clock.showFrame(at(2));
  clock.showFrame(at(3));
  expect(clock.frames).toHaveLength(1);
  clock.waitUntil(at(4) + 3);
  expect(clock.awake).toBe(false);
  clock.waitUntil(at(4) + 5);
  expect(clock.awake).toBe(true);
  clock.showFrame(at(5));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  clock.showFrame(at(10));
  expect(clock.frames).toHaveLength(3);
  expect(clock.awake).toBe(false);
});

it("ticks on the same frames as it would without sleeping", () => {
  const clock = new FakeClock();
  clock.showFrame(at(0));
  clock.showFrame(at(1));
  // An idle browser can hand over the frame it's already showing, with that
  // frame's earlier timestamp.
  clock.showFrame(at(4), at(4.5) + 1);
  expect(clock.frames).toHaveLength(1);
  expect(clock.awake).toBe(true);
  clock.showFrame(at(5));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  clock.waitUntil(at(8) - 1);
  page.dispatchEvent(new Event("scroll"));
  clock.showFrame(at(8), at(8) + 1);
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  clock.showFrame(at(10));
  expect(clock.frames).toHaveLength(3);
});

it("watches for the rhythm again after a tick lands off the beat", () => {
  const clock = new FakeClock();
  clock.showFrame(at(0));
  clock.showFrame(at(1));
  clock.showFrame(at(5));
  expect(clock.awake).toBe(false);
  // The display now shows a frame every 20 ms.
  clock.showFrame(at(10) + 7);
  expect(clock.frames).toHaveLength(3);
  expect(clock.awake).toBe(true);
  clock.showFrame(at(10) + 27);
  expect(clock.awake).toBe(false);
  clock.waitUntil(at(10) + 36);
  expect(clock.awake).toBe(false);
  clock.waitUntil(at(10) + 38);
  expect(clock.awake).toBe(true);
  clock.showFrame(at(10) + 47);
  expect(clock.frames).toHaveLength(4);
});

it("doesn't take two frames for neighbors when one between was missed", () => {
  const clock = new FakeClock();
  // The page was busy past the next frame before it asked for another.
  clock.showFrame(at(0), at(1) + 2);
  clock.showFrame(at(2));
  expect(clock.awake).toBe(true);
  clock.showFrame(at(3));
  expect(clock.awake).toBe(false);
  // Had it taken the display for a 50 Hz one, it would wake a frame late.
  clock.waitUntil(at(5.5) - 1);
  expect(clock.awake).toBe(false);
  clock.waitUntil(at(5.5) + 1);
  expect(clock.awake).toBe(true);
});

it("still ticks on time if it mistakes the display's rhythm", () => {
  const clock = new FakeClock();
  clock.showFrame(at(0));
  // The browser dropped a frame, so the display looks half as fast as it is.
  clock.showFrame(at(2));
  expect(clock.awake).toBe(false);
  clock.showFrame(at(5));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(true);
  clock.showFrame(at(6));
  expect(clock.awake).toBe(false);
  clock.showFrame(at(10));
  expect(clock.frames).toHaveLength(3);
  expect(clock.awake).toBe(false);
});

it("checks the rhythm on its first tick, then only now and then", () => {
  const clock = new FakeClock();
  clock.showFrame(at(0));
  clock.showFrame(at(1));
  // It's up early for the first tick, in case the rhythm is wrong.
  clock.waitUntil(at(4) + 4);
  expect(clock.awake).toBe(true);
  clock.showFrame(at(5));
  for (let tick = 2; tick <= 21; tick++) {
    clock.waitUntil(at(tick * 5 - 1) + 4);
    expect(clock.awake).toBe(false);
    clock.waitUntil(at(tick * 5 - 1) + 5);
    expect(clock.awake).toBe(true);
    clock.showFrame(at(tick * 5));
  }
  expect(clock.frames).toHaveLength(22);
  clock.waitUntil(at(109) + 4);
  expect(clock.awake).toBe(true);
  clock.showFrame(at(110));
  clock.waitUntil(at(114) + 4);
  expect(clock.awake).toBe(false);
});

it("stays awake while an effect draws on drawsEveryFrame frame", () => {
  let drawsEveryFrame = false;
  const clock = new FakeClock(() => (drawsEveryFrame ? EVERY_FRAME : 1));
  clock.showFrame(at(0));
  clock.showFrame(at(1));
  expect(clock.awake).toBe(false);
  // The loop has to ask how often the new effect draws.
  const drawn: number[] = [];
  stops.push(onFrame((now) => drawn.push(now), EVERY_FRAME));
  expect(clock.awake).toBe(true);
  clock.showFrame(at(2));
  clock.showFrame(at(3));
  clock.showFrame(at(4));
  expect(drawn).toEqual([at(2), at(3), at(4)]);
  expect(clock.frames).toHaveLength(1);
  expect(clock.awake).toBe(true);
  stops.pop()!();
  clock.showFrame(at(5));
  expect(drawn).toHaveLength(3);
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  drawsEveryFrame = true;
  clock.showFrame(at(10));
  expect(clock.frames).toHaveLength(3);
  expect(clock.awake).toBe(true);
  clock.showFrame(at(11));
  expect(clock.frames).toHaveLength(4);
});

it("wakes when the page scrolls, for effects that follow it", () => {
  let scrolled = false;
  const clock = new FakeClock(() => (scrolled ? EVERY_FRAME : 1));
  clock.showFrame(at(0));
  clock.showFrame(at(1));
  expect(clock.awake).toBe(false);
  clock.waitUntil(at(1) + 5);
  scrolled = true;
  page.dispatchEvent(new Event("scroll"));
  expect(clock.awake).toBe(true);
  clock.showFrame(at(2));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(true);
  scrolled = false;
  clock.showFrame(at(3));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  page.dispatchEvent(new Event("scroll"));
  expect(clock.awake).toBe(false);
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(clock.awake).toBe(true);
});
