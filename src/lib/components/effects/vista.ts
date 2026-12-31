import { clamp, mix } from "#lib/math.ts";

const START_ZOOM = 1.075;
const MIN_PULLBACK_SCREENS = 4;
const WIDEST_UNCROPPED_ASPECT = 1.6 * 1.08;

export function vistaCamera(
  scroll: number,
  width: number,
  height: number,
  pageHeight: number,
  mast: number,
) {
  const maxScroll = Math.max(0, pageHeight - height);
  const end = Math.max(MIN_PULLBACK_SCREENS * height, maxScroll);
  const y = clamp(scroll, 0, maxScroll);
  // Logarithmic travel slows down but never quite stops, even near the end
  // of a long article.
  const travel = Math.log1p(y / height) / Math.log1p(end / height);
  const zoom = mix(START_ZOOM, 1, travel);
  const needleScale = zoom / START_ZOOM;
  const visibleFraction = Math.min(1, (WIDEST_UNCROPPED_ASPECT * height) / width);
  // The railing and lawn make the view an overlook, so cropping gives up
  // more of the sky than of them.
  const lift = Math.min(0.07, 0.22 * (1 - visibleFraction));
  return {
    travel,
    zoom,
    visibleFraction,
    horizon: 0.49 - 0.03 * travel - lift,
    // Keeps the mast over the same point in the city as the view widens.
    needleX: 0.5 + (mast - 0.5) * needleScale,
    needleScale,
  };
}

// Time accumulates, so slowing back down never rewinds the clouds.
export function cloudClock() {
  let last: number | undefined;
  let velocity = 0;
  let seconds = 0;
  return (now: number, screensScrolled: number) => {
    // Don't catch up after a hidden tab or a long frame.
    const dt = last === undefined ? 0 : Math.min(0.15, (now - last) / 1000);
    last = now;
    if (dt > 0) {
      const rate = Math.abs(screensScrolled) / dt;
      const responseSeconds = rate > velocity ? 0.095 : 0.23;
      const decay = Math.exp(-dt / responseSeconds);
      // Capped for big jumps, like a link to the end of a long article.
      velocity = Math.min(2.5, velocity * decay + rate * (1 - decay));
      seconds += dt * (1 + 3.7 * (1 - Math.exp(-1.6 * velocity)));
    }
    return seconds;
  };
}
