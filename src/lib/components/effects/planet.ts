/**
 * The gas giant on the home page and the asteroid belt circling it.
 *
 * The planet and the fine dust of its belt are drawn by a WebGL shader; the
 * rocks of the belt are pre-shaded sprites drawn on a 2D canvas above it.
 * Both share one geometry, in the CSS pixels of the backdrop they fill.
 * Each is set up in steps for the startup queue (`startup.ts`).
 */
import { prepareFullscreenShader, type FullscreenShader } from "./gl.ts";
import { random } from "./random.ts";
import { paintRocks, type Lighting } from "./rocks.ts";
import { createSheet, sizeFor } from "./sprites.ts";
import type { Stage } from "./stage.ts";
import { alone } from "./startup.ts";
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

/** Both skies use the same map and tilt. The daytime disc is much smaller. */
export function bindPlanetSurface(
  shader: FullscreenShader,
  width = SURFACE_WIDTH,
  unit = 0,
) {
  const { gl, uniform } = shader;
  gl.activeTexture(gl.TEXTURE0 + unit);
  const surface = shader.bake(SURFACE_FRAGMENT, width, width / 2);
  if (!surface) return false;
  gl.bindTexture(gl.TEXTURE_2D, surface);
  gl.uniform1i(uniform("uSurface"), unit);
  gl.uniformMatrix3fv(uniform("uBelt"), false, BELT.flat());
  return true;
}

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

export type PlanetRenderer = {
  render: (planet: PlanetGeometry, scale: number, seconds: number) => void;
};

/**
 * How far the atmosphere's glow reaches past the planet's edge before it's
 * too faint to change a pixel, in planet radii. Its wider part falls off as
 * 0.11 * exp(-12 * height), which drops below half a step of an 8-bit
 * color at 0.336.
 */
const GLOW_REACH = 0.34;

/**
 * Sets up the planet and its belt's dust: `steps` for the startup queue,
 * then `renderer` once they're done.
 */
export const preparePlanet = (canvas: HTMLCanvasElement) => {
  const prepared = prepareFullscreenShader(
    canvas,
    PLANET_COLOR + PLANET_FRAGMENT,
    { alpha: true, premultipliedAlpha: true },
    { extras: [SURFACE_FRAGMENT] },
  );
  let renderer: PlanetRenderer | null = null;

  // Bake the large surface map on its own frame.
  const bakeSurface = alone(() => {
    const shader = prepared.shader!;
    if (!bindPlanetSurface(shader)) return "fail";
    const { gl, uniform, draw } = shader;
    gl.uniform3f(uniform("uLight"), ...LIGHT);
    gl.uniform2f(uniform("uBeltRadii"), BELT_INNER, BELT_OUTER);
    // The planet's glow is a circle, and the belt an ellipse: a circle in
    // its own plane, seen at an angle. Everything outside the box around
    // both is clear, so the shader is run only inside it. On a phone,
    // where the planet beside an article is a crescent in the corner,
    // that's well under half the screen. This is how far the box reaches
    // from the planet's center, in planet radii.
    const [[ax, ay], , [cx, cy]] = BELT;
    const reach = {
      x: Math.max(1 + GLOW_REACH, BELT_OUTER * Math.hypot(ax, cx)),
      y: Math.max(1 + GLOW_REACH, BELT_OUTER * Math.hypot(ay, cy)),
    };
    renderer = {
      render: (planet, scale, seconds) => {
        const width = gl.drawingBufferWidth;
        const height = gl.drawingBufferHeight;
        gl.uniform2f(uniform("uResolution"), width, height);
        gl.uniform1f(uniform("uScale"), scale);
        gl.uniform2f(uniform("uCenter"), planet.x, planet.y);
        gl.uniform1f(uniform("uRadius"), planet.radius);
        gl.uniform1f(uniform("uTime"), seconds);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        // The box in the canvas's pixels, counted from its bottom-left,
        // with a pixel to spare, and cut off at the canvas's edges.
        const left = Math.max(
          0,
          Math.floor((planet.x - reach.x * planet.radius) * scale) - 1,
        );
        const right = Math.min(
          width,
          Math.ceil((planet.x + reach.x * planet.radius) * scale) + 1,
        );
        const bottom = Math.max(
          0,
          Math.floor(height - (planet.y + reach.y * planet.radius) * scale) - 1,
        );
        const top = Math.min(
          height,
          Math.ceil(height - (planet.y - reach.y * planet.radius) * scale) + 1,
        );
        if (right <= left || top <= bottom) return;
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(left, bottom, right - left, top - bottom);
        draw();
        gl.disable(gl.SCISSOR_TEST);
      },
    };
  });

  return {
    steps: [...prepared.steps, bakeSurface],
    get renderer() {
      return renderer;
    },
    dispose: prepared.dispose,
  };
};

// ---------------------------------------------------------------------------
// Rocks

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
  /** Drawn width in CSS pixels. */
  width: number;
  shadow: boolean;
};

const SPRITE_COUNT = 28;
const SPRITE_SIZE = 96;

/**
 * Lays out the belt's rocks and draws them as they orbit. Its `steps` paint
 * the rocks' sprites, one each, and must be done before it draws.
 */
export const createAsteroidBelt = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const sheet = createSheet(SPRITE_COUNT, SPRITE_SIZE);
  const { rocks: sprites, steps } = paintRocks(
    sheet,
    SPRITE_COUNT,
    SPRITE_SIZE,
    1000,
    ROCK_LIGHTING,
  );

  // Kept sorted far to near. The rocks move so little between frames that
  // re-sorting the nearly sorted list is quick.
  let rocks: Rock[] = [];

  const layout = (width: number) => {
    const rand = random(42);
    const count = Math.round(Math.min(900, Math.max(360, width * 0.6)));
    rocks = Array.from({ length: count }, () => {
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
        width: 0,
        shadow: false,
      };
    });
  };

  const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = BELT;
  const focal = 5;

  const draw = (
    planet: PlanetGeometry,
    width: number,
    height: number,
    scale: number,
    seconds: number,
  ) => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const rock of rocks) {
      const angle = rock.angle + rock.speed * seconds;
      // From the belt's frame to view space.
      const inPlaneX = Math.cos(angle) * rock.orbit;
      const inPlaneZ = Math.sin(angle) * rock.orbit;
      const vx = ax * inPlaneX + bx * rock.lift + cx * inPlaneZ;
      const vy = ay * inPlaneX + by * rock.lift + cy * inPlaneZ;
      const vz = az * inPlaneX + bz * rock.lift + cz * inPlaneZ;
      const perspective = focal / (focal - vz);
      rock.x = planet.x + vx * planet.radius;
      rock.y = planet.y - vy * planet.radius;
      rock.z = vz;
      rock.width = rock.size * perspective * (planet.radius / 480) * 2;
      rock.shadow = inPlanetShadow(vx, vy, vz);
    }

    // Insertion sort, far to near.
    for (let i = 1; i < rocks.length; i++) {
      const rock = rocks[i];
      let j = i - 1;
      while (j >= 0 && rocks[j].z > rock.z) {
        rocks[j + 1] = rocks[j];
        j--;
      }
      rocks[j + 1] = rock;
    }

    const drawRock = (rock: Rock) => {
      const s = rock.width;
      if (
        rock.x + s < 0 ||
        rock.x - s > width ||
        rock.y + s < 0 ||
        rock.y - s > height
      ) {
        return;
      }
      // Far rocks are fainter; rocks in the planet's shadow nearly vanish.
      ctx.globalAlpha =
        (0.43 + 0.44 * Math.min(1, (rock.z + 2.75) / 4.5)) *
        (rock.shadow ? 0.12 : 1);
      const cell = sizeFor(sprites[rock.sprite], s * scale);
      // prettier-ignore
      ctx.drawImage(
        sheet.canvas, cell.x, cell.y, cell.width, cell.height,
        rock.x - s / 2, rock.y - s / 2, s, s,
      );
    };

    // Rocks behind the planet are hidden where it covers them. Cutting the
    // planet's disc out of the drawing does that, but everything drawn
    // while a shape is cut out is slow for the browser, and it was most of
    // what the belt cost. Few rocks need it: one wholly behind the disc
    // isn't drawn at all, and one wholly clear of it is drawn as usual.
    // Only a rock across the planet's edge is drawn with the disc cut out.
    // The rocks stay in order, far to near, so they overlap as before.
    let cut = false;
    const cutOut = (wanted: boolean) => {
      if (wanted === cut) return;
      cut = wanted;
      if (!wanted) {
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
      ctx.clip("evenodd");
    };
    let i = 0;
    for (; i < rocks.length && rocks[i].z < 0; i++) {
      const rock = rocks[i];
      const distance = Math.hypot(rock.x - planet.x, rock.y - planet.y);
      // As far as the sprite's corners reach, and a pixel for the soft
      // edge of the cut.
      const reach = rock.width * Math.SQRT1_2 + 1;
      if (distance + reach <= planet.radius) continue;
      cutOut(distance - reach < planet.radius);
      drawRock(rock);
    }
    cutOut(false);
    for (; i < rocks.length; i++) drawRock(rocks[i]);
    ctx.globalAlpha = 1;
  };

  return { steps, layout, draw };
};
