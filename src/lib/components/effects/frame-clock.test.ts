import { afterEach, expect, it, vi } from "vitest";
import { onFrame, sceneClock } from "./frame-clock.ts";

const page = Object.assign(new EventTarget(), { hidden: false });
let draw: FrameRequestCallback;
let stop: () => void;

function start() {
  vi.stubGlobal("document", page);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    draw = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const now = vi.spyOn(performance, "now");
  const seconds = sceneClock(60, false);
  const frames: number[] = [];
  stop = onFrame(() => frames.push(seconds()), 1);
  return {
    frames,
    frame(timestamp: number, delivered = timestamp) {
      now.mockReturnValue(delivered);
      draw(timestamp);
    },
  };
}

afterEach(() => {
  stop();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("advances one step after a stall without drawing a catch-up frame", () => {
  const { frames, frame } = start();
  frame(100);
  frame(150);
  frame(200, 433);
  frame(434);
  frame(483);
  expect(frames).toEqual([60.05, 60.1, 60.15, 60.2]);
});

it("keeps a steady 20 Hz through display jitter and pauses in hidden tabs", () => {
  const { frames, frame } = start();
  const still = sceneClock(250, true);
  frame(100);
  frame(117);
  frame(134);
  frame(148);
  frame(166);
  frame(183);
  frame(201);
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(cancelAnimationFrame).toHaveBeenCalled();
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  frame(30000);
  expect(frames).toEqual([60.05, 60.1, 60.15, 60.2]);
  expect(still()).toBe(250);
});
