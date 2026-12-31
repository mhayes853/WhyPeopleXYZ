// Every effect draws on the ticks of one clock, so their canvases change on the
// same frames and the browser composites the page about 20 times a second.
// Between ticks the loop sleeps, because asking for every frame wakes the page
// 60 or 120 times a second, which costs a phone more than some effects do.

const TICK_MS = 1000 / 20;
// Frames land a little early or late; this keeps a 60 Hz display ticking on
// every third frame rather than drifting to every fourth.
const JITTER_MS = 4;
const RHYTHM_SLACK_MS = 1.5;
const EARLY_WAKE_MS = 2;
const TICKS_PER_RHYTHM_CHECK = 20;

export const EVERY_FRAME = 0;
const UNKNOWN = 0;

type Subscriber = {
  draw: (now: number) => void;
  ticksPerDraw: () => number;
};

const subscribers = new Set<Subscriber>();
let running = false;
let requestedFrame = 0;
let sleepTimer: ReturnType<typeof setTimeout> | undefined;
let tick = 0;
let nextTickAt = 0;

let framePeriod = UNKNOWN;
let lastFrameAt = 0;
let askedDuringLastFrameAt = UNKNOWN;
let expectedTickFrameAt = UNKNOWN;
let awakeBeforeTick = false;
let ticksSinceRhythmCheck = 0;

// Counts ticks rather than time, so a long frame or a hidden tab doesn't make
// the scenery jump.
export const sceneClock = (startSeconds: number, reducedMotion: boolean) => {
  const origin = tick;
  return () =>
    startSeconds + (reducedMotion ? 0 : ((tick - origin) * TICK_MS) / 1000);
};

const followsLastFrame = (now: number) => {
  if (askedDuringLastFrameAt === UNKNOWN) return false;
  const gap = now - lastFrameAt;
  // A frame missed in between would have had to come before this one was
  // asked for, so none was if that happened within half the gap.
  const askedInTime = askedDuringLastFrameAt - lastFrameAt < gap / 2;
  return gap > 3 && gap < 40 && askedInTime;
};

const learnRhythm = (now: number) => {
  if (followsLastFrame(now)) {
    const gap = now - lastFrameAt;
    const isNewRhythm = Math.abs(gap - framePeriod) >= RHYTHM_SLACK_MS;
    if (isNewRhythm) ticksSinceRhythmCheck = TICKS_PER_RHYTHM_CHECK;
    framePeriod = gap;
  }
  lastFrameAt = now;
};

const advanceTick = (now: number) => {
  tick++;
  const offBeat =
    expectedTickFrameAt !== UNKNOWN &&
    Math.abs(now - expectedTickFrameAt) >= RHYTHM_SLACK_MS;
  if (offBeat) framePeriod = UNKNOWN;
  ticksSinceRhythmCheck = awakeBeforeTick ? 0 : ticksSinceRhythmCheck + 1;
  // A queued frame can carry a timestamp from before a stall. Rebase on
  // delivery in that case so the next frame can't tick again at once.
  const delivered = performance.now();
  if (delivered - nextTickAt > TICK_MS / 2) nextTickAt = delivered;
  nextTickAt += TICK_MS;
};

const loop = (now: number) => {
  requestedFrame = 0;
  learnRhythm(now);
  // Waking early can bring a frame from before the tick's. It's left alone, so
  // ticks land on the same frames as they would if the loop never slept.
  const ticked = now >= nextTickAt - JITTER_MS;
  if (ticked) advanceTick(now);
  for (const subscriber of subscribers) {
    const ticksPerDraw = subscriber.ticksPerDraw();
    if (ticksPerDraw === EVERY_FRAME || (ticked && tick % ticksPerDraw === 0)) {
      subscriber.draw(now);
    }
  }
  // Drawing can end the last effect, which stops the loop.
  if (running) scheduleNextFrame();
};

const scheduleNextFrame = () => {
  clearTimeout(sleepTimer);
  sleepTimer = undefined;
  if (requestedFrame) return;
  // Asked again after drawing, since drawing can change the answer, as when a
  // shooting star has just appeared.
  const everyFrame = [...subscribers].some(
    ({ ticksPerDraw }) => ticksPerDraw() === EVERY_FRAME,
  );

  const now = performance.now();
  let wakeAt = now;
  expectedTickFrameAt = UNKNOWN;
  awakeBeforeTick = true;
  if (framePeriod !== UNKNOWN) {
    const tickDueAt = nextTickAt - JITTER_MS;
    const framesUntilTick = Math.max(
      1,
      Math.ceil((tickDueAt - lastFrameAt) / framePeriod),
    );
    expectedTickFrameAt = lastFrameAt + framesUntilTick * framePeriod;
    // Halfway between frames leaves a late timer the most room.
    wakeAt = expectedTickFrameAt - framePeriod / 2;
    // If the rhythm is mistaken, that misses the frame the tick belongs on.
    // Waking before the tick is due never does, but it often brings an extra
    // frame or two, so it's only done now and then.
    if (ticksSinceRhythmCheck >= TICKS_PER_RHYTHM_CHECK) {
      wakeAt = Math.min(wakeAt, tickDueAt - EARLY_WAKE_MS);
    }
    awakeBeforeTick = everyFrame || wakeAt <= tickDueAt - EARLY_WAKE_MS;
  }
  if (everyFrame || now >= wakeAt) {
    askedDuringLastFrameAt = now;
    requestedFrame = requestAnimationFrame(loop);
  } else {
    sleepTimer = setTimeout(wake, wakeAt - now);
  }
};

const wake = () => {
  if (sleepTimer === undefined) return;
  clearTimeout(sleepTimer);
  sleepTimer = undefined;
  askedDuringLastFrameAt = UNKNOWN;
  requestedFrame = requestAnimationFrame(loop);
};

const start = () => {
  if (document.hidden || subscribers.size === 0) return;
  if (running) {
    wake();
    return;
  }
  running = true;
  nextTickAt = 0;
  // The display may not be the one it was when the loop last ran.
  framePeriod = UNKNOWN;
  expectedTickFrameAt = UNKNOWN;
  askedDuringLastFrameAt = UNKNOWN;
  awakeBeforeTick = false;
  ticksSinceRhythmCheck = 0;
  requestedFrame = requestAnimationFrame(loop);
};

const stop = () => {
  running = false;
  cancelAnimationFrame(requestedFrame);
  clearTimeout(sleepTimer);
  requestedFrame = 0;
  sleepTimer = undefined;
};

const onVisibility = () => (document.hidden ? stop() : start());

export const onFrame = (
  draw: (now: number) => void,
  ticksPerDraw: number | (() => number),
) => {
  const subscriber: Subscriber = {
    draw,
    ticksPerDraw:
      typeof ticksPerDraw === "number" ? () => ticksPerDraw : ticksPerDraw,
  };
  if (subscribers.size === 0) {
    document.addEventListener("visibilitychange", onVisibility);
    // Scroll events come before the frame's drawing, so waking here loses no
    // frames.
    document.addEventListener("scroll", wake, { passive: true });
  }
  subscribers.add(subscriber);
  // Also wakes a sleeping loop, in case this effect draws on every frame.
  start();

  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size > 0) return;
    stop();
    document.removeEventListener("visibilitychange", onVisibility);
    document.removeEventListener("scroll", wake);
  };
};
