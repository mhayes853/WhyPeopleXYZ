import { clamp, mix } from "#lib/math.ts";

// Pull back around the middle of the view. The last frame uses the full
// photograph, with the sea 46% down the screen and the lawn at the bottom.
const ZOOM = 1.075;

export function vistaCamera(
  scroll: number,
  height: number,
  pageHeight: number,
  mast: number,
) {
  // Logarithmic travel makes the speed fall as 1 / (height + scroll),
  // leaving some movement even near the end of a long article. Give
  // short pages at least four screens to spread the full pullback over.
  const maxScroll = Math.max(0, pageHeight - height);
  const end = Math.max(4 * height, maxScroll);
  const y = clamp(scroll, 0, maxScroll);
  const travel = Math.log1p(y / height) / Math.log1p(end / height);
  const zoom = mix(ZOOM, 1, travel);
  const needleScale = zoom / ZOOM;
  return {
    travel,
    zoom,
    horizon: 0.49 - 0.03 * travel,
    // Keep the mast over the same point in the city as the view widens.
    needleX: 0.5 + (mast - 0.5) * needleScale,
    needleScale,
  };
}

/**
 * Both directions of scrolling speed up the prevailing wind. Accumulate
 * time, so slowing back down never rewinds the clouds.
 */
export function cloudClock() {
  let last: number | undefined;
  let velocity = 0;
  let seconds = 0;
  return (now: number, screens: number) => {
    // Don't catch up after a hidden tab or a long frame.
    const dt = last === undefined ? 0 : Math.min(0.15, (now - last) / 1000);
    last = now;
    if (dt > 0) {
      const rate = Math.abs(screens) / dt;
      // The wind picks up faster than it settles. Cap the response to
      // big jumps like following a link to the end of a long article.
      const decay = Math.exp(-dt / (rate > velocity ? 0.095 : 0.23));
      velocity = Math.min(2.5, velocity * decay + rate * (1 - decay));
      seconds += dt * (1 + 3.7 * (1 - Math.exp(-1.6 * velocity)));
    }
    return seconds;
  };
}
