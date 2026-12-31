import { afterEach, expect, it, vi, type MockInstance } from "vitest";
import { onFrame, sceneClock } from "./frame-clock.ts";

const page = Object.assign(new EventTarget(), { hidden: false });
let stops: (() => void)[] = [];

/** Runs the loop with an effect, on a display and a clock of its own. */
class FakeClock {
  /** The scene's time in each frame the effect has drawn. */
  readonly frames: number[] = [];
  // The frame the loop has asked for, if any.
  #draw: FrameRequestCallback | undefined;
  #now: MockInstance<() => number>;

  constructor(cadence: number | (() => number) = 1) {
    vi.useFakeTimers();
    vi.stubGlobal("document", page);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      this.#draw = callback;
      return 1;
    });
    vi.stubGlobal(
      "cancelAnimationFrame",
      vi.fn(() => (this.#draw = undefined)),
    );
    this.#now = vi.spyOn(performance, "now");
    const seconds = sceneClock(60, false);
    stops.push(onFrame(() => this.frames.push(seconds()), cadence));
    this.#now.mockReturnValue(0);
  }

  /** Whether the loop has asked for a frame, rather than being asleep. */
  get awake() {
    return this.#draw !== undefined;
  }

  /**
   * Shows a frame, as the display would: the loop sees it only if it
   * asked for one. Any sleep that ends by then ends first.
   */
  frame(timestamp: number, delivered = timestamp) {
    this.wait(delivered);
    const callback = this.#draw;
    this.#draw = undefined;
    callback?.(timestamp);
  }

  /** Lets time pass, to `time`, without a frame. */
  wait(time: number) {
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
  clock.frame(100);
  clock.frame(150);
  clock.frame(200, 433);
  clock.frame(434);
  clock.frame(483);
  expect(clock.frames).toEqual([60.05, 60.1, 60.15, 60.2]);
});

it("keeps a steady 20 Hz through display jitter and pauses in hidden tabs", () => {
  const clock = new FakeClock();
  const still = sceneClock(250, true);
  clock.frame(100);
  clock.frame(117);
  clock.frame(134);
  clock.frame(148);
  clock.frame(166);
  clock.frame(183);
  clock.frame(201);
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(cancelAnimationFrame).toHaveBeenCalled();
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  clock.frame(30000);
  expect(clock.frames).toEqual([60.05, 60.1, 60.15, 60.2]);
  expect(still()).toBe(250);
});

// A 100 Hz display's frames, counted from the first one the loop sees:
// five to a tick, and a whole number of milliseconds apart.
const FRAME = 10;
const at = (frames: number) => 100 + frames * FRAME;

it("sleeps between ticks once it knows the display's rhythm", () => {
  const clock = new FakeClock();
  clock.frame(at(0));
  expect(clock.frames).toHaveLength(1);
  // It takes two frames in a row to know when the next tick's will come.
  expect(clock.awake).toBe(true);
  clock.frame(at(1));
  expect(clock.awake).toBe(false);
  // The frames the display shows meanwhile aren't asked for.
  clock.frame(at(2));
  clock.frame(at(3));
  expect(clock.frames).toHaveLength(1);
  // It wakes shortly before the one its next tick lands on.
  clock.wait(at(4) + 3);
  expect(clock.awake).toBe(false);
  clock.wait(at(4) + 5);
  expect(clock.awake).toBe(true);
  clock.frame(at(5));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  clock.frame(at(10));
  expect(clock.frames).toHaveLength(3);
  expect(clock.awake).toBe(false);
});

it("ticks on the same frames as it would without sleeping", () => {
  const clock = new FakeClock();
  clock.frame(at(0));
  clock.frame(at(1));
  // A browser that's idle when it's asked can hand over the frame it's
  // already showing, with that frame's earlier timestamp. That's too soon
  // for the tick, so the next frame is asked for.
  clock.frame(at(4), at(4.5) + 1);
  expect(clock.frames).toHaveLength(1);
  expect(clock.awake).toBe(true);
  clock.frame(at(5));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  // The same goes for a frame the loop is woken for by something else.
  clock.wait(at(8) - 1);
  page.dispatchEvent(new Event("scroll"));
  clock.frame(at(8), at(8) + 1);
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  clock.frame(at(10));
  expect(clock.frames).toHaveLength(3);
});

it("watches for the rhythm again after a tick lands off the beat", () => {
  const clock = new FakeClock();
  clock.frame(at(0));
  clock.frame(at(1));
  clock.frame(at(5));
  expect(clock.awake).toBe(false);
  // The display has changed its rate: this tick's frame isn't where the
  // old rhythm put it.
  clock.frame(at(10) + 7);
  expect(clock.frames).toHaveLength(3);
  expect(clock.awake).toBe(true);
  // At the new rate, a frame comes every 20 ms.
  clock.frame(at(10) + 27);
  expect(clock.awake).toBe(false);
  clock.wait(at(10) + 36);
  expect(clock.awake).toBe(false);
  clock.wait(at(10) + 38);
  expect(clock.awake).toBe(true);
  clock.frame(at(10) + 47);
  expect(clock.frames).toHaveLength(4);
});

it("doesn't take two frames for neighbors when one between was missed", () => {
  const clock = new FakeClock();
  // The page was busy past the next frame before it asked for another.
  clock.frame(at(0), at(1) + 2);
  clock.frame(at(2));
  expect(clock.awake).toBe(true);
  clock.frame(at(3));
  expect(clock.awake).toBe(false);
  // Had it taken the display for a 50 Hz one, it would wake a frame late.
  clock.wait(at(5.5) - 1);
  expect(clock.awake).toBe(false);
  clock.wait(at(5.5) + 1);
  expect(clock.awake).toBe(true);
});

it("still ticks on time if it mistakes the display's rhythm", () => {
  const clock = new FakeClock();
  clock.frame(at(0));
  // The browser dropped a frame, so the display looks half as fast as it
  // is, and the tick's frame looks further off than it is.
  clock.frame(at(2));
  expect(clock.awake).toBe(false);
  clock.frame(at(5));
  expect(clock.frames).toHaveLength(2);
  // Finding that frame off the beat, it watches for the rhythm again.
  expect(clock.awake).toBe(true);
  clock.frame(at(6));
  expect(clock.awake).toBe(false);
  clock.frame(at(10));
  expect(clock.frames).toHaveLength(3);
  expect(clock.awake).toBe(false);
});

it("checks the rhythm on its first tick, then only now and then", () => {
  const clock = new FakeClock();
  clock.frame(at(0));
  clock.frame(at(1));
  // For the first tick it's awake before the tick is due, in case the
  // rhythm is wrong.
  clock.wait(at(4) + 4);
  expect(clock.awake).toBe(true);
  clock.frame(at(5));
  // That one kept to the rhythm, so it sleeps until half a frame before
  // each of the next.
  for (let tick = 2; tick <= 21; tick++) {
    clock.wait(at(tick * 5 - 1) + 4);
    expect(clock.awake).toBe(false);
    clock.wait(at(tick * 5 - 1) + 5);
    expect(clock.awake).toBe(true);
    clock.frame(at(tick * 5));
  }
  expect(clock.frames).toHaveLength(22);
  // Then it checks again.
  clock.wait(at(109) + 4);
  expect(clock.awake).toBe(true);
  clock.frame(at(110));
  clock.wait(at(114) + 4);
  expect(clock.awake).toBe(false);
});

it("stays awake while an effect draws on every frame", () => {
  let every = false;
  const clock = new FakeClock(() => (every ? 0 : 1));
  clock.frame(at(0));
  clock.frame(at(1));
  expect(clock.awake).toBe(false);
  // Another effect starting wakes it, to ask how often that one draws.
  const drawn: number[] = [];
  stops.push(onFrame((now) => drawn.push(now), 0));
  expect(clock.awake).toBe(true);
  clock.frame(at(2));
  clock.frame(at(3));
  clock.frame(at(4));
  expect(drawn).toEqual([at(2), at(3), at(4)]);
  expect(clock.frames).toHaveLength(1);
  expect(clock.awake).toBe(true);
  stops.pop()!();
  clock.frame(at(5));
  expect(drawn).toHaveLength(3);
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  // An effect that changes its mind while drawing keeps the loop awake.
  every = true;
  clock.frame(at(10));
  expect(clock.frames).toHaveLength(3);
  expect(clock.awake).toBe(true);
  clock.frame(at(11));
  expect(clock.frames).toHaveLength(4);
});

it("wakes when the page scrolls, for effects that follow it", () => {
  let scrolled = false;
  const clock = new FakeClock(() => (scrolled ? 0 : 1));
  clock.frame(at(0));
  clock.frame(at(1));
  expect(clock.awake).toBe(false);
  clock.wait(at(1) + 5);
  scrolled = true;
  page.dispatchEvent(new Event("scroll"));
  expect(clock.awake).toBe(true);
  clock.frame(at(2));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(true);
  scrolled = false;
  clock.frame(at(3));
  expect(clock.frames).toHaveLength(2);
  expect(clock.awake).toBe(false);
  // Scrolling doesn't bring a hidden tab's loop back.
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  page.dispatchEvent(new Event("scroll"));
  expect(clock.awake).toBe(false);
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(clock.awake).toBe(true);
});
