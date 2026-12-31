/**
 * The gas giant in the night sky and the asteroid belt circling it.
 *
 * The planet and the fine dust of its belt are drawn by a shader; the rocks
 * of the belt are pre-shaded sprites. Both share one geometry, in the CSS
 * pixels of the canvas they're on.
 */
import { clamp } from "#lib/math.ts";
import { random } from "./random.ts";
import { paintRocks, type Lighting } from "./rocks.ts";
import { createSheet, sizeFor, type SpriteRenderer } from "./sprites.ts";
import type { Box, Stage, Values } from "./stage.ts";
import LAYER from "./shaders/layer.frag.glsl?raw";
import PLANET_DIM from "./shaders/planet-dim.frag.glsl?raw";
import PLANET_FRAGMENT from "./shaders/planet.frag.glsl?raw";
import PLANET_COLOR from "./shaders/planet-color.glsl?raw";
import SURFACE_FRAGMENT from "./shaders/planet-surface.frag.glsl?raw";

type Vec3 = [number, number, number];

export type PlanetGeometry = {
  /** The planet's center, in CSS pixels from the backdrop's top-left. */
  x: number;
  y: number;
  radius: number;
};

/** Direction to the sun, in view space with y up and z toward the viewer. */
const LIGHT: Vec3 = normalize([0.55, 0.42, 0.72]);
/** How the sun lights the rocks: warm, with a faint blue fill from the nebula. */
const ROCK_LIGHTING: Lighting = {
  direction: LIGHT,
  color: [1.05, 0.98, 0.9],
  ambient: [0.02, 0.022, 0.035],
};
/** How far the belt is tipped toward us, and rolled in the picture plane. */
const BELT_ELEVATION = (13 * Math.PI) / 180;
const BELT_ROLL = (-16 * Math.PI) / 180;
/**
 * The size of the baked map of the planet's surface. Rows are spaced
 * evenly down the planet's face, so 1024 of them give about one per pixel
 * across a planet 1000 pixels tall.
 */
const SURFACE_WIDTH = 2048;

export { PLANET_COLOR, SURFACE_FRAGMENT };

const PLANET_SHADER = PLANET_COLOR + PLANET_FRAGMENT;
/** The shaders `createPlanet` uses, to prepare ahead. */
export const PLANET_SHADERS = [PLANET_SHADER, SURFACE_FRAGMENT, PLANET_DIM];

/** Bakes the planet's surface, for a shader with planet-color.glsl in it. */
export const bakePlanetSurface = (stage: Stage, width = SURFACE_WIDTH) => ({
  uSurface: stage.bake(SURFACE_FRAGMENT, width, width / 2),
  uBelt: BELT.flat(),
});

/** The belt's inner and outer edges, in planet radii. */
const BELT_INNER = 1.35;
const BELT_OUTER = 2.75;

function normalize([x, y, z]: Vec3): Vec3 {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

/**
 * Rotation from the belt's frame (the belt lies in its xz-plane) to view
 * space: tip it toward the viewer, then roll it. Column-major, for WebGL.
 */
const beltRotation = () => {
  const ce = Math.cos(BELT_ELEVATION);
  const se = Math.sin(BELT_ELEVATION);
  const cr = Math.cos(BELT_ROLL);
  const sr = Math.sin(BELT_ROLL);
  // Rz(roll) * Rx(elevation), where Rx moves the near side (z+) down. Each
  // column is where one of the belt's axes ends up.
  const columns: [Vec3, Vec3, Vec3] = [
    [cr, sr, 0],
    [-sr * ce, cr * ce, se],
    [sr * se, -cr * se, ce],
  ];
  return columns;
};

const BELT = beltRotation();

/** Whether a point (in planet radii) lies in the planet's shadow. */
const inPlanetShadow = (x: number, y: number, z: number) => {
  const b = x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2];
  const c = x * x + y * y + z * z - 1;
  return b < 0 && b * b > c;
};

/**
 * How far the atmosphere's glow reaches past the planet's edge before it's
 * too faint to change a pixel, in planet radii. Its wider part falls off as
 * 0.11 * exp(-12 * height), which drops below half a step of an 8-bit
 * color at 0.336.
 */
const GLOW_REACH = 0.34;

/**
 * How far the planet, its glow and its belt reach from its center, in planet
 * radii. The glow is a circle, and the belt an ellipse: a circle in its own
 * plane, seen at an angle, with a little more for the rocks along its edge.
 * Nothing is drawn outside the box around them. On a phone, where the planet
 * beside an article is a crescent in the corner, that's well under half the
 * screen.
 */
const REACH = (() => {
  const [[ax, ay], , [cx, cy]] = BELT;
  const belt = BELT_OUTER + 0.1;
  return {
    x: Math.max(1 + GLOW_REACH, belt * Math.hypot(ax, cx)),
    y: Math.max(1 + GLOW_REACH, belt * Math.hypot(ay, cy)),
  };
})();

type Rock = {
  /** Distance from the planet's center, in planet radii. */
  orbit: number;
  angle: number;
  /** Height above the belt's plane, in planet radii. */
  lift: number;
  /** Radians per second. */
  speed: number;
  /** Radius in CSS pixels, before perspective. */
  size: number;
  sprite: number;
  // Where it was last drawn, updated in place each frame.
  x: number;
  y: number;
  /** Depth, toward the viewer, in planet radii. */
  z: number;
  shadow: boolean;
};

const SPRITE_COUNT = 28;
const SPRITE_SIZE = 96;

/** The belt's sprites, and the steps that paint them, one each. */
export const paintBelt = () => {
  const sheet = createSheet(SPRITE_COUNT, SPRITE_SIZE);
  const painted = paintRocks(
    sheet,
    SPRITE_COUNT,
    SPRITE_SIZE,
    1000,
    ROCK_LIGHTING,
  );
  return { sheet, ...painted };
};

/** Scatters the belt's rocks, the same way every time. */
const scatterRocks = (width: number): Rock[] => {
  const rand = random(42);
  return Array.from({ length: Math.round(clamp(width * 0.6, 360, 900)) }, () => {
    // Denser toward the middle of the belt.
    const spread = (rand() + rand() + rand()) / 3;
    const orbit = BELT_INNER + 0.05 + spread * (BELT_OUTER - BELT_INNER - 0.1);
    // Mostly gravel, some boulders, a few large rocks.
    const roll = rand();
    const size =
      roll < 0.78
        ? 0.9 + rand() * 1.6
        : roll < 0.95
          ? 3 + rand() * 4.5
          : 8 + rand() * 11;
    return {
      orbit,
      angle: rand() * Math.PI * 2,
      lift: (rand() - 0.5) * 0.09 * orbit,
      speed: 0.0055 * Math.pow(BELT_INNER / orbit, 1.5),
      size,
      sprite: Math.floor(rand() * SPRITE_COUNT),
      x: 0,
      y: 0,
      z: 0,
      shadow: false,
    };
  });
};

const FOCAL = 5;

/** Moves a rock along its orbit. */
const orbit = (rock: Rock, planet: PlanetGeometry, seconds: number) => {
  const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = BELT;
  const angle = rock.angle + rock.speed * seconds;
  // From the belt's frame to view space.
  const along = Math.cos(angle) * rock.orbit;
  const toward = Math.sin(angle) * rock.orbit;
  const vx = ax * along + bx * rock.lift + cx * toward;
  const vy = ay * along + by * rock.lift + cy * toward;
  const vz = az * along + bz * rock.lift + cz * toward;
  rock.x = planet.x + vx * planet.radius;
  rock.y = planet.y - vy * planet.radius;
  rock.z = vz;
  rock.shadow = inPlanetShadow(vx, vy, vz);
};

export type Planet = {
  /** Places it on a canvas that's `width` x `height` CSS pixels. */
  place: (planet: PlanetGeometry, width: number, height: number) => void;
  /** Turns it and its belt to where they are at `seconds`. */
  turn: (seconds: number) => void;
  /**
   * Draws them under what's on the canvas. Dimmed by `shade` before what's
   * behind them is drawn.
   */
  draw: (shade: Values) => void;
};

/**
 * Sets up the planet and its belt on a stage whose canvas has `scale` pixels
 * per CSS pixel. The planet's face takes much longer to draw than the rest
 * of the sky, so it's kept in a texture, at up to `sharpness` pixels per CSS
 * pixel.
 */
export const createPlanet = (
  stage: Stage,
  renderer: SpriteRenderer,
  belt: ReturnType<typeof paintBelt>,
  sharpness: number,
): Planet => {
  const face = stage.pass(PLANET_SHADER);
  face.set({
    ...bakePlanetSurface(stage),
    uLight: LIGHT,
    uBeltRadii: [BELT_INNER, BELT_OUTER],
  });
  const layer = stage.shader(LAYER);
  layer.set({ uLayer: face.texture, uOpacity: 1 });
  const dim = stage.shader(PLANET_DIM);
  const sheet = renderer.load();
  sheet.upload(belt.sheet.canvas);
  // The rocks on this side of the planet, and on the other.
  const near = sheet.batch(500);
  const far = sheet.batch(500);

  let geometry: PlanetGeometry = { x: 0, y: 0, radius: 1 };
  let scale = 1;
  let box: Box = { x: 0, y: 0, width: 0, height: 0 };
  // Kept sorted near to far. The rocks move so little between frames that
  // re-sorting the nearly sorted list is quick.
  let rocks: Rock[] = [];
  let scatteredFor = 0;

  return {
    place: (planet, width, height) => {
      geometry = planet;
      scale = stage.gl.drawingBufferWidth / width;
      if (scatteredFor !== width) rocks = scatterRocks(width);
      scatteredFor = width;
      const { x, y, radius } = planet;
      const left = Math.floor(clamp(x - REACH.x * radius, 0, width) * scale);
      const right = Math.ceil(clamp(x + REACH.x * radius, 0, width) * scale);
      const top = Math.floor(clamp(y - REACH.y * radius, 0, height) * scale);
      const bottom = Math.ceil(clamp(y + REACH.y * radius, 0, height) * scale);
      box = { x: left, y: top, width: right - left, height: bottom - top };
    },
    turn: (seconds) => {
      if (box.width === 0 || box.height === 0) return;
      const faceScale = Math.min(scale, sharpness);
      face.render(
        (box.width / scale) * faceScale,
        (box.height / scale) * faceScale,
        {
          uScale: faceScale,
          uCenter: [geometry.x - box.x / scale, geometry.y - box.y / scale],
          uRadius: geometry.radius,
          uTime: seconds,
        },
      );

      for (const rock of rocks) orbit(rock, geometry, seconds);
      // Insertion sort, near to far.
      for (let i = 1; i < rocks.length; i++) {
        const rock = rocks[i];
        let j = i - 1;
        while (j >= 0 && rocks[j].z < rock.z) {
          rocks[j + 1] = rocks[j];
          j--;
        }
        rocks[j + 1] = rock;
      }
      near.clear();
      far.clear();
      for (const { x, y, z, size, sprite, shadow } of rocks) {
        const perspective = FOCAL / (FOCAL - z);
        const width = size * perspective * (geometry.radius / 480) * 2;
        // Far rocks are fainter; ones in the planet's shadow nearly vanish.
        const alpha =
          (0.43 + 0.44 * Math.min(1, (z + 2.75) / 4.5)) * (shadow ? 0.12 : 1);
        const cell = sizeFor(belt.rocks[sprite], width * scale);
        (z < 0 ? far : near).add(cell, x, y, width, width, alpha);
      }
    },
    draw: (shade) => {
      if (box.width === 0 || box.height === 0) return;
      // From front to back, so the planet hides the rocks behind it.
      near.draw({ blend: "under" });
      layer.draw({ blend: "under", box });
      far.draw({ blend: "under" });
      dim.set({ ...shade, uScale: scale });
      dim.draw({ blend: "multiply" });
    },
  };
};
