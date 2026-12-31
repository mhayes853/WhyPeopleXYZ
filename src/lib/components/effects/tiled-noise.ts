import type { Stage } from "./stage.ts";
import TILED_NOISE from "./shaders/tiled-noise.frag.glsl?raw";

export { TILED_NOISE };

export const bakeNoise = (stage: Stage) =>
  // WebGL 1 only repeats textures whose sides are powers of two.
  stage.bake(TILED_NOISE, 512, 512, { tile: true });
