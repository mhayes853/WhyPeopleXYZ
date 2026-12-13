/**
 * One animation loop shared by the background effects.
 *
 * Each effect redraws every few ticks of a common 20 Hz clock instead of
 * running its own loop. Their canvases then change on the same frames, so
 * the browser composites the page about 20 times a second rather than on
 * most frames. An effect can also ask to draw on every frame for a while,
 * such as while a shooting star crosses the sky.
 *
 * The loop runs only while something is subscribed and the tab is visible.
 */

const TICK = 1000 / 20;
// Frames land a little early or late; this keeps a 60 Hz display ticking on
// every third frame rather than drifting to every fourth.
const JITTER = 4;

type Subscriber = {
  draw: (now: number) => void;
  cadence: () => number;
};

const subscribers = new Set<Subscriber>();
let frame = 0;
let tick = 0;
let nextTick = 0;

/**
 * Time in seconds for looping scenery. Advance by one step per delivered
 * tick, even after a long frame or a hidden tab. Reading the same clock
 * during a resize keeps the drawing at its current position.
 */
export const sceneClock = (startSeconds: number, reducedMotion: boolean) => {
  const origin = tick;
  return () =>
    startSeconds + (reducedMotion ? 0 : ((tick - origin) * TICK) / 1000);
};

const loop = (now: number) => {
  frame = requestAnimationFrame(loop);
  const ticked = now >= nextTick - JITTER;
  if (ticked) {
    tick++;
    // A queued frame can carry a timestamp from before a stall. Rebase
    // on delivery in that case so the next frame can't tick again at once.
    const delivered = performance.now();
    if (delivered - nextTick > TICK / 2) nextTick = delivered;
    nextTick += TICK;
  }
  for (const subscriber of subscribers) {
    const cadence = subscriber.cadence();
    if (cadence === 0 || (ticked && tick % cadence === 0)) {
      subscriber.draw(now);
    }
  }
};

const start = () => {
  if (frame || document.hidden || subscribers.size === 0) return;
  nextTick = 0;
  frame = requestAnimationFrame(loop);
};

const stop = () => {
  cancelAnimationFrame(frame);
  frame = 0;
};

const onVisibility = () => (document.hidden ? stop() : start());

/**
 * Calls `draw` with the frame's timestamp every `cadence` ticks of the
 * 20 Hz clock: 1 for 20 times a second, 4 for 5 times a second, and 0 for
 * every frame. `cadence` can be a function, to change it as the effect
 * needs. Returns a function that stops the calls.
 */
export const onFrame = (
  draw: (now: number) => void,
  cadence: number | (() => number),
) => {
  const subscriber: Subscriber = {
    draw,
    cadence: typeof cadence === "number" ? () => cadence : cadence,
  };
  if (subscribers.size === 0) {
    document.addEventListener("visibilitychange", onVisibility);
  }
  subscribers.add(subscriber);
  start();

  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size > 0) return;
    stop();
    document.removeEventListener("visibilitychange", onVisibility);
  };
};
