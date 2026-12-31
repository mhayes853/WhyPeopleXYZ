/** Sizing for the canvases, whichever way they're drawn. */

/**
 * Sizes a canvas, in whole pixels and at least one, unless it's already
 * that size. Setting a WebGL canvas's size, even to the same size, makes a
 * new drawing buffer, which waits for the GPU process; so WebGL canvases
 * are sized before their context is created, and only resized when the
 * size changes.
 */
export const fit = (
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
) => {
  width = Math.max(1, Math.round(width));
  height = Math.max(1, Math.round(height));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
};

/** Screen pixels to each CSS pixel, or `most`, past which more don't show. */
export const pixelRatio = (most = 2) =>
  Math.min(window.devicePixelRatio || 1, most);
