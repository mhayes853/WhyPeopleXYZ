/**
 * The gas giant on the home page and the asteroid belt circling it.
 *
 * The planet and the fine dust of its belt are drawn by a WebGL shader; the
 * rocks of the belt are pre-shaded sprites drawn on a 2D canvas above it.
 * Both share one geometry, in the CSS pixels of the backdrop they fill.
 */
import { createFullscreenShader } from "./gl.ts";
import PLANET_FRAGMENT from "./shaders/planet.frag.glsl?raw";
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
/** How far the belt is tipped toward us, and rolled in the picture plane. */
const BELT_ELEVATION = (13 * Math.PI) / 180;
const BELT_ROLL = (-16 * Math.PI) / 180;
/**
 * The size of the baked map of the planet's cloud noise. Rows are spaced
 * evenly down the planet's face, so 1024 of them give about one per pixel
 * across a planet 1000 pixels tall.
 */
const SURFACE_WIDTH = 2048;
const SURFACE_HEIGHT = 1024;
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

/** Draws the planet and its belt's dust. */
export const createPlanetRenderer = (canvas: HTMLCanvasElement) => {
  const shader = createFullscreenShader(canvas, PLANET_FRAGMENT, {
    alpha: true,
    premultipliedAlpha: true,
  });
  if (!shader) return null;
  const { gl, uniform, draw } = shader;
  // The cloud noise turns with the planet but never changes, so it's
  // worked out once here rather than for every pixel of every frame.
  const surface = shader.bake(SURFACE_FRAGMENT, SURFACE_WIDTH, SURFACE_HEIGHT);
  if (!surface) {
    shader.dispose();
    return null;
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, surface);
  gl.uniform1i(uniform("uSurface"), 0);
  gl.uniform3f(uniform("uLight"), ...LIGHT);
  gl.uniformMatrix3fv(uniform("uBelt"), false, BELT.flat());
  gl.uniform2f(uniform("uBeltRadii"), BELT_INNER, BELT_OUTER);

  return {
    render: (planet: PlanetGeometry, scale: number, seconds: number) => {
      gl.uniform2f(
        uniform("uResolution"),
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
      );
      gl.uniform1f(uniform("uScale"), scale);
      gl.uniform2f(uniform("uCenter"), planet.x, planet.y);
      gl.uniform1f(uniform("uRadius"), planet.radius);
      gl.uniform1f(uniform("uTime"), seconds);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      draw();
    },
    dispose: shader.dispose,
  };
};

// ---------------------------------------------------------------------------
// Rocks

/** A small seeded random number generator, so the belt looks the same each visit. */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Smooth 2D value noise for the rocks' surfaces. */
const valueNoise = (rand: () => number) => {
  const size = 64;
  const grid = Float32Array.from({ length: size * size }, rand);
  const at = (x: number, y: number) =>
    grid[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx;
    const bottom = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
    return top + (bottom - top) * fy;
  };
};

/**
 * Paints one lumpy, cratered rock lit from the planet's sun. Every pixel's
 * surface normal comes from an irregular ellipsoid roughened with noise.
 */
const paintRock = (size: number, seed: number) => {
  const rand = random(seed);
  const noise = valueNoise(rand);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(size, size);

  // An irregular outline: the radius wobbles with the angle.
  const lobes = [2, 3, 4, 5, 7].map((k) => ({
    k,
    amplitude: ((0.3 + rand() * 0.7) * 0.22) / Math.sqrt(k - 1),
    phase: rand() * Math.PI * 2,
  }));
  const stretch = 0.72 + rand() * 0.28;
  const tilt = rand() * Math.PI;
  const outline = (angle: number) =>
    1 + lobes.reduce((sum, l) => sum + l.amplitude * Math.cos(l.k * angle + l.phase), 0);
  const maxOutline = 1 + lobes.reduce((sum, l) => sum + l.amplitude, 0);

  const craters = Array.from({ length: 3 + Math.floor(rand() * 5) }, () => {
    const angle = rand() * Math.PI * 2;
    const distance = Math.sqrt(rand()) * 0.75;
    return {
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      radius: 0.08 + rand() * 0.2,
    };
  });

  const albedo = 0.2 + rand() * 0.1;
  const warmth = rand() * 0.06;
  const offset = rand() * 50;
  const height = (x: number, y: number) => {
    let h =
      (noise(x * 2.2 + offset, y * 2.2) - 0.5) * 0.5 +
      (noise(x * 5 + offset, y * 5 + 9) - 0.5) * 0.22 +
      (noise(x * 11 + 3, y * 11 + offset) - 0.5) * 0.08;
    for (const c of craters) {
      const dd = Math.hypot(x - c.x, y - c.y) / c.radius;
      if (dd < 1.3) {
        // A bowl with a slightly raised rim.
        h += dd < 1 ? -(1 - dd * dd) * c.radius * 0.9 : (1.3 - dd) * c.radius * 0.6;
      }
    }
    return h;
  };

  const half = size / 2;
  const scale = (half * 0.94) / maxOutline;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const step = 1 / scale;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // Rock space, y up, before the outline's tilt and squash.
      const sx = (px + 0.5 - half) / scale;
      const sy = (half - py - 0.5) / scale;
      const rx = sx * cosT + sy * sinT;
      const ry = (-sx * sinT + sy * cosT) / stretch;
      const angle = Math.atan2(ry, rx);
      const d = Math.hypot(rx, ry) / outline(angle);
      if (d >= 1.04) continue;

      const z = Math.sqrt(Math.max(0, 1 - d * d));
      // The base ellipsoid's normal, roughened by the height field.
      const gx = (height(sx + step, sy) - height(sx - step, sy)) / (2 * step);
      const gy = (height(sx, sy + step) - height(sx, sy - step)) / (2 * step);
      let nx = sx / outline(angle) - gx * 0.9;
      let ny = sy / outline(angle) - gy * 0.9;
      let nz = z + 0.15;
      const length = Math.hypot(nx, ny, nz);
      nx /= length;
      ny /= length;
      nz /= length;

      const diffuse = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const grain = 0.85 + noise(sx * 18 + offset, sy * 18) * 0.3;
      const a = albedo * grain;
      // Linear light: warm sun, a faint blue fill from the nebula.
      const r = a * (diffuse * 1.05 + 0.02) * (1 + warmth);
      const g = a * (diffuse * 0.98 + 0.022);
      const b = a * (diffuse * 0.9 + 0.035) * (1 - warmth);
      const alpha = Math.min(1, (1.04 - d) / 0.04);

      const i = (py * size + px) * 4;
      image.data[i] = Math.sqrt(Math.min(1, r)) * 255;
      image.data[i + 1] = Math.sqrt(Math.min(1, g)) * 255;
      image.data[i + 2] = Math.sqrt(Math.min(1, b)) * 255;
      image.data[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
};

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
const SMALLEST_SPRITE = 12;

/**
 * Halves a sprite down to `SMALLEST_SPRITE`, smallest first, so rocks drawn
 * a few pixels wide come from a copy near their size. Shrinking the full
 * sprite that far skips most of its pixels and makes small rocks sparkle as
 * they move.
 */
const spriteSizes = (sprite: HTMLCanvasElement) => {
  const sizes = [sprite];
  while (sizes[0].width > SMALLEST_SPRITE) {
    const larger = sizes[0];
    const smaller = document.createElement("canvas");
    smaller.width = smaller.height = larger.width / 2;
    const ctx = smaller.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(larger, 0, 0, smaller.width, smaller.height);
    sizes.unshift(smaller);
  }
  return sizes;
};

/** Lays out the belt's rocks and draws them as they orbit. */
export const createAsteroidBelt = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const sprites = Array.from({ length: SPRITE_COUNT }, (_, i) =>
    spriteSizes(paintRock(SPRITE_SIZE, 1000 + i * 7919)),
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
      // The smallest copy of the sprite at least as wide as the rock.
      const sizes = sprites[rock.sprite];
      let level = 0;
      while (level < sizes.length - 1 && sizes[level].width < s * scale) {
        level++;
      }
      // Far rocks are fainter; rocks in the planet's shadow nearly vanish.
      ctx.globalAlpha =
        (0.55 + 0.45 * Math.min(1, (rock.z + 2.75) / 4.5)) *
        (rock.shadow ? 0.12 : 1);
      ctx.drawImage(sizes[level], rock.x - s / 2, rock.y - s / 2, s, s);
    };

    // Rocks behind the planet are hidden where it covers them.
    let i = 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    ctx.clip("evenodd");
    for (; i < rocks.length && rocks[i].z < 0; i++) drawRock(rocks[i]);
    ctx.restore();
    for (; i < rocks.length; i++) drawRock(rocks[i]);
    ctx.globalAlpha = 1;
  };

  return { layout, draw };
};
