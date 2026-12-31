import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { trackReading } from "./track-reading";

const SCREEN = 800;
// 200 words take a minute, so 20 seconds of it is enough.
const WORDS = 200;

let page: EventTarget & { hidden: boolean };
let bottom: number;
const article = { getBoundingClientRect: () => ({ bottom }) as DOMRect };

beforeEach(() => {
  vi.useFakeTimers();
  page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", { innerHeight: SCREEN });
  bottom = 3000;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const track = (spentBefore = 0) => {
  const onpause = vi.fn<(seconds: number) => void>();
  const onread = vi.fn();
  const stop = trackReading(article, { words: WORDS, spentBefore, onpause, onread });
  return { onpause, onread, stop };
};

const pass = (seconds: number) => vi.advanceTimersByTime(seconds * 1000);

const setHidden = (hidden: boolean) => {
  page.hidden = hidden;
  page.dispatchEvent(new Event("visibilitychange"));
};

it("needs a third of the reading time, even with the end in view", () => {
  const { onread } = track();
  bottom = SCREEN;
  pass(19);
  expect(onread).not.toHaveBeenCalled();
  pass(1);
  expect(onread).toHaveBeenCalledOnce();
});

it("needs the end in view, however long it takes", () => {
  const { onread } = track();
  pass(600);
  expect(onread).not.toHaveBeenCalled();
  bottom = SCREEN + 0.5;
  pass(1);
  expect(onread).toHaveBeenCalledOnce();
});

it("doesn't count having only passed by the end too early", () => {
  const { onread } = track();
  bottom = SCREEN;
  pass(5);
  bottom = 3000;
  pass(60);
  expect(onread).not.toHaveBeenCalled();
});

it("counts the time from earlier visits", () => {
  const { onread, onpause } = track(15);
  bottom = SCREEN;
  pass(5);
  expect(onread).toHaveBeenCalledOnce();
  expect(onpause).toHaveBeenCalledExactlyOnceWith(5);
});

it("stops the clock while the page is hidden", () => {
  const { onread, onpause } = track();
  bottom = SCREEN;
  pass(10);
  setHidden(true);
  expect(onpause).toHaveBeenLastCalledWith(10);
  pass(600);
  setHidden(false);
  pass(9);
  expect(onread).not.toHaveBeenCalled();
  pass(1);
  expect(onread).toHaveBeenCalledOnce();
});

it("doesn't start on a page opened in the background", () => {
  page.hidden = true;
  const { onread } = track();
  bottom = SCREEN;
  pass(60);
  expect(onread).not.toHaveBeenCalled();
});

it("hands over each second once, and leaves nothing running", () => {
  const { onpause, stop } = track();
  pass(7);
  setHidden(true);
  setHidden(false);
  pass(3);
  stop();
  expect(onpause.mock.calls).toEqual([[7], [3]]);
  setHidden(true);
  setHidden(false);
  expect(vi.getTimerCount()).toBe(0);
});

it("is done once it's read", () => {
  const { onread, onpause, stop } = track();
  bottom = SCREEN;
  pass(60);
  setHidden(true);
  setHidden(false);
  pass(60);
  stop();
  expect(onread).toHaveBeenCalledOnce();
  expect(onpause).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
