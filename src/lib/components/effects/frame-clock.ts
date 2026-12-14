/**
 * One animation loop shared by the background effects.
 *
 * Each effect redraws every few ticks of a common 20 Hz clock instead of
 * running its own loop. Their canvases then change on the same frames, so
 * the browser composites the page about 20 times a second rather than on
 * most frames. An effect can also ask to draw on every frame for a while,
 * such as while a shooting star crosses the sky.
 *
 * The loop runs only while something is subscribed and the tab is visible,
 * and between ticks it sleeps: it asks the browser for a frame only when a
 * tick is due, an effect is drawing on every frame, or the page scrolls.
 * Asking for every frame just to find that most have nothing to draw wakes
 * the page 60 or 120 times a second, which costs a phone more than some of
 * the effects do. To sleep, it has to know when the tick's frame will
 * come, so it first watches two frames in a row for the display's rhythm.
 */

const TICK = 1000 / 20;
// Frames land a little early or late; this keeps a 60 Hz display ticking on
// every third frame rather than drifting to every fourth.
const JITTER = 4;

// How far a frame's timestamp can be from where the display's rhythm puts
// it and still be taken as keeping to that rhythm, in milliseconds.
const SLACK = 1.5;
// To check the rhythm, the loop is awake this long before a tick is due,
// in milliseconds, and it checks on one tick in this many.
const MARGIN = 2;
const CHECK_EVERY = 20;

type Subscriber = {
  draw: (now: number) => void;
  cadence: () => number;
};

const subscribers = new Set<Subscriber>();
let running = false;
// While it runs, the loop is waiting on one of these, except while it's
// drawing: the frame it's asked for, or the timer it's asleep on.
let frame = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let tick = 0;
let nextTick = 0;

// The time between the display's frames, in milliseconds, once two in a
// row have been seen; 0 until then, and whenever a tick turns up off the
// beat, as after the display changes its rate. While it's 0 the loop asks
// for every frame, as it takes two in a row to find it again.
let period = 0;
// The last frame's timestamp, and when the frame being waited for was
// asked for, if that was while handling the last one; 0 if it wasn't.
let last = 0;
let askedAt = 0;
// The timestamp the next tick's frame should carry, while the display's
// rhythm is known; 0 otherwise.
let expected = 0;
// Whether the loop will have been awake since before the next tick was
// due, and how many ticks have passed since one it was.
let watching = false;
let unwatched = 0;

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
  frame = 0;
  // Two frames are taken to be a frame apart only if the second was asked
  // for within half their gap of the first: a frame missed in between
  // would have had to come before the asking. (The browser can still drop
  // one; see `rest`.)
  const gap = now - last;
  if (askedAt > 0 && gap > 3 && gap < 40 && askedAt - last < gap / 2) {
    // A rhythm that's new is checked on the next tick.
    if (Math.abs(gap - period) >= SLACK) unwatched = CHECK_EVERY;
    period = gap;
  }
  last = now;

  // Ticks land on the same frames as they would if the loop never slept:
  // the first stamped late enough. Waking early can bring a frame stamped
  // before that, which is left alone and the next one asked for.
  const ticked = now >= nextTick - JITTER;
  if (ticked) {
    tick++;
    // The rhythm is trusted only while ticks land where it says.
    if (expected > 0 && Math.abs(now - expected) >= SLACK) period = 0;
    unwatched = watching ? 0 : unwatched + 1;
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
  // (Drawing can stop the loop, when it ends the last effect.)
  if (running) rest();
};

/**
 * Arranges the frame after this one: the very next, if an effect is
 * drawing on every frame, and otherwise the one the next tick lands on,
 * after sleeping until just before it.
 */
const rest = () => {
  clearTimeout(timer);
  timer = undefined;
  if (frame) return;
  // Asked again after drawing, since drawing can change the answer, as
  // when a shooting star has just appeared.
  let everyFrame = false;
  for (const subscriber of subscribers) {
    if (subscriber.cadence() === 0) everyFrame = true;
  }

  const now = performance.now();
  let wakeAt = now;
  expected = 0;
  watching = true;
  if (period > 0) {
    // The tick lands on the first frame stamped late enough. Frames keep
    // the display's beat, so that frame's time is known; waking half a
    // frame before it leaves a late timer the most room.
    const due = nextTick - JITTER;
    expected = last + Math.max(1, Math.ceil((due - last) / period)) * period;
    wakeAt = expected - period / 2;
    // If the rhythm is mistaken, though, that can be after the frame the
    // tick belongs on. So now and then, and the first time for a new
    // rhythm, the loop wakes just before the tick is due instead, which
    // is before its frame on any display, and sees whether that frame is
    // on the beat. Not every time: waking that early often brings a
    // frame or two from before the tick's.
    if (unwatched >= CHECK_EVERY) wakeAt = Math.min(wakeAt, due - MARGIN);
    watching = everyFrame || wakeAt <= due - MARGIN;
  }
  if (everyFrame || now >= wakeAt) {
    askedAt = now;
    frame = requestAnimationFrame(loop);
  } else {
    timer = setTimeout(wake, wakeAt - now);
  }
};

/** Ends the loop's sleep, so it looks at the next frame. */
const wake = () => {
  if (timer === undefined) return;
  clearTimeout(timer);
  timer = undefined;
  askedAt = 0;
  frame = requestAnimationFrame(loop);
};

const start = () => {
  if (document.hidden || subscribers.size === 0) return;
  if (running) {
    wake();
    return;
  }
  running = true;
  nextTick = 0;
  // The display may not be the one it was when the loop last ran.
  period = 0;
  expected = 0;
  askedAt = 0;
  watching = false;
  unwatched = 0;
  frame = requestAnimationFrame(loop);
};

const stop = () => {
  running = false;
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  frame = 0;
  timer = undefined;
};

const onVisibility = () => (document.hidden ? stop() : start());

/**
 * Calls `draw` with the frame's timestamp every `cadence` ticks of the
 * 20 Hz clock: 1 for 20 times a second, 4 for 5 times a second, and 0 for
 * every frame. `cadence` can be a function, to change it as the effect
 * needs. It's asked on each frame the loop is awake for: at every tick,
 * on every frame while any effect draws on every frame, and whenever the
 * page scrolls, so an effect that follows the scroll position can switch
 * to every frame as soon as it moves. Returns a function that stops the
 * calls.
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
    // Scroll events come before the frame's drawing, so waking here loses
    // no frames.
    document.addEventListener("scroll", wake, { passive: true });
  }
  subscribers.add(subscriber);
  // Wakes a sleeping loop too, in case this effect draws on every frame.
  start();

  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size > 0) return;
    stop();
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("scroll", wake);
  };
};
