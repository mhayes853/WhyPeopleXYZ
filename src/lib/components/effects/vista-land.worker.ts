/**
 * Draws the still ground of the vista (see Vista.svelte) off the main
 * thread. Compiling its shader takes a good fraction of a second, which
 * would otherwise freeze the page, and the light passing between night and day
 * with it. The shader stays compiled, so drawing again at a new size is
 * quick.
 */

import { createFullscreenShader, type FullscreenShader } from "./gl.ts";
import LAND from "./shaders/vista-land.frag.glsl?raw";

export type LandRequest = {
  width: number;
  height: number;
  horizon: number;
  towerX: number;
};

/** The picture, or `null` when WebGL isn't available here. */
export type LandResponse = ImageBitmap | null;

let canvas: OffscreenCanvas | undefined;
let shader: FullscreenShader | null = null;

self.onmessage = ({ data }: MessageEvent<LandRequest>) => {
  if (!canvas) {
    canvas = new OffscreenCanvas(data.width, data.height);
    shader = createFullscreenShader(canvas, LAND, { alpha: true });
  }
  if (!shader) {
    self.postMessage(null satisfies LandResponse);
    return;
  }
  canvas.width = data.width;
  canvas.height = data.height;
  const { gl, uniform, draw } = shader;
  gl.uniform2f(uniform("uResolution"), data.width, data.height);
  gl.uniform1f(uniform("uHorizon"), data.horizon);
  gl.uniform1f(uniform("uTowerX"), data.towerX);
  draw();
  const bitmap: LandResponse = canvas.transferToImageBitmap();
  self.postMessage(bitmap, { transfer: [bitmap] });
};
