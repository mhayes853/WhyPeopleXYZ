import type { Stage } from "./stage.ts";
import TILED_NOISE from "./shaders/tiled-noise.frag.glsl?raw";

export { TILED_NOISE };

/** Bakes the fractal noise that the clouds and smoke are shaped by. */
export const bakeNoise = (stage: Stage) =>
  // It tiles, so each side is a power of two.
  stage.bake(TILED_NOISE, 512, 512, { tile: true });
