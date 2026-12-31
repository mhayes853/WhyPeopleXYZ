// Setting a WebGL canvas's size, even to the same size, makes a new drawing
// buffer, which waits for the GPU process.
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

export const pixelRatio = (max = 2) =>
  Math.min(window.devicePixelRatio || 1, max);
