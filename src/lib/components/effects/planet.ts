import { clamp } from "#lib/math.ts";
import { seededRandom } from "./random.ts";
import { RockSprites, type Lighting } from "./rocks.ts";
import {
  smallestSizeAtLeast,
  SpriteSheet,
  type Sprite,
  type SpriteBatch,
  type SpriteRenderer,
} from "./sprites.ts";
import type { PixelBox, Pass, Shader, Stage, Values } from "./stage.ts";
import LAYER from "./shaders/layer.frag.glsl?raw";
import PLANET_DIM from "./shaders/planet-dim.frag.glsl?raw";
import PLANET_FRAGMENT from "./shaders/planet.frag.glsl?raw";
import PLANET_COLOR from "./shaders/planet-color.glsl?raw";
import SURFACE_FRAGMENT from "./shaders/planet-surface.frag.glsl?raw";

type Vec3 = [number, number, number];

export type PlanetGeometry = {
  x: number;
  y: number;
  radius: number;
};

const TOWARD_SUN: Vec3 = normalize([0.55, 0.42, 0.72]);
const ROCK_LIGHTING: Lighting = {
  towardLight: TOWARD_SUN,
  linearColor: [1.05, 0.98, 0.9],
  linearAmbient: [0.02, 0.022, 0.035],
};
const BELT_ELEVATION = (13 * Math.PI) / 180;
const BELT_ROLL = (-16 * Math.PI) / 180;
// Half as many rows, spaced evenly down the planet's face, give about one per
// pixel on a planet 1000 pixels tall.
const SURFACE_WIDTH = 2048;

export { PLANET_COLOR, SURFACE_FRAGMENT };

const PLANET_SHADER = PLANET_COLOR + PLANET_FRAGMENT;
export const PLANET_SHADERS = [PLANET_SHADER, SURFACE_FRAGMENT, PLANET_DIM];

export const bakePlanetSurface = (stage: Stage, width = SURFACE_WIDTH) => ({
  uSurface: stage.bake(SURFACE_FRAGMENT, width, width / 2),
  uBelt: BELT_AXES.flat(),
});

const BELT_INNER_RADIUS = 1.35;
const BELT_OUTER_RADIUS = 2.75;

function normalize([x, y, z]: Vec3): Vec3 {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

const beltAxesInView = () => {
  const ce = Math.cos(BELT_ELEVATION);
  const se = Math.sin(BELT_ELEVATION);
  const cr = Math.cos(BELT_ROLL);
  const sr = Math.sin(BELT_ROLL);
  const columns: [Vec3, Vec3, Vec3] = [
    [cr, sr, 0],
    [-sr * ce, cr * ce, se],
    [sr * se, -cr * se, ce],
  ];
  return columns;
};

const BELT_AXES = beltAxesInView();

const inPlanetShadow = (x: number, y: number, z: number) => {
  const b = x * TOWARD_SUN[0] + y * TOWARD_SUN[1] + z * TOWARD_SUN[2];
  const c = x * x + y * y + z * z - 1;
  return b < 0 && b * b > c;
};

// In planet radii. Beyond this the atmosphere's glow is too faint to change a
// pixel: 0.11 * exp(-12 * height) drops below half a step of an 8-bit color at
// 0.336.
const GLOW_REACH = 0.34;

// Nothing is drawn outside this box, which on a phone skips over half the
// screen.
const REACH = (() => {
  const [[ax, ay], , [cx, cy]] = BELT_AXES;
  const rockOverhang = 0.1;
  const belt = BELT_OUTER_RADIUS + rockOverhang;
  return {
    x: Math.max(1 + GLOW_REACH, belt * Math.hypot(ax, cx)),
    y: Math.max(1 + GLOW_REACH, belt * Math.hypot(ay, cy)),
  };
})();

type Rock = {
  orbitRadius: number;
  angle: number;
  lift: number;
  radiansPerSecond: number;
  radius: number;
  sprite: number;
  x: number;
  y: number;
  z: number;
  inShadow: boolean;
};

const SPRITE_COUNT = 28;
const SPRITE_SIZE = 96;

export const beltSprites = () =>
  new RockSprites(
    new SpriteSheet(SPRITE_COUNT, SPRITE_SIZE),
    SPRITE_COUNT,
    SPRITE_SIZE,
    1000,
    ROCK_LIGHTING,
  );

const scatterRocks = (width: number): Rock[] => {
  const rand = seededRandom(42);
  const beltWidth = BELT_OUTER_RADIUS - BELT_INNER_RADIUS;
  return Array.from({ length: Math.round(clamp(width * 0.6, 360, 900)) }, () => {
    const denserInMiddle = (rand() + rand() + rand()) / 3;
    const orbitRadius =
      BELT_INNER_RADIUS + 0.05 + denserInMiddle * (beltWidth - 0.1);
    const kind = rand();
    const isGravel = kind < 0.78;
    const isBoulder = !isGravel && kind < 0.95;
    const radius = isGravel
      ? 0.9 + rand() * 1.6
      : isBoulder
        ? 3 + rand() * 4.5
        : 8 + rand() * 11;
    return {
      orbitRadius,
      angle: rand() * Math.PI * 2,
      lift: (rand() - 0.5) * 0.09 * orbitRadius,
      radiansPerSecond: 0.0055 * Math.pow(BELT_INNER_RADIUS / orbitRadius, 1.5),
      radius,
      sprite: Math.floor(rand() * SPRITE_COUNT),
      x: 0,
      y: 0,
      z: 0,
      inShadow: false,
    };
  });
};

const FOCAL_LENGTH = 5;

const moveAlongOrbit = (rock: Rock, planet: PlanetGeometry, seconds: number) => {
  const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = BELT_AXES;
  const angle = rock.angle + rock.radiansPerSecond * seconds;
  const alongAxis = Math.cos(angle) * rock.orbitRadius;
  const toward = Math.sin(angle) * rock.orbitRadius;
  const viewX = ax * alongAxis + bx * rock.lift + cx * toward;
  const viewY = ay * alongAxis + by * rock.lift + cy * toward;
  const viewZ = az * alongAxis + bz * rock.lift + cz * toward;
  rock.x = planet.x + viewX * planet.radius;
  rock.y = planet.y - viewY * planet.radius;
  rock.z = viewZ;
  rock.inShadow = inPlanetShadow(viewX, viewY, viewZ);
};

// The rocks move so little between frames that the list stays nearly sorted,
// which an insertion sort is quick with.
const sortNearToFar = (rocks: Rock[]) => {
  for (let i = 1; i < rocks.length; i++) {
    const rock = rocks[i];
    let j = i - 1;
    while (j >= 0 && rocks[j].z < rock.z) {
      rocks[j + 1] = rocks[j];
      j--;
    }
    rocks[j + 1] = rock;
  }
};

// The planet's face takes much longer to draw than the rest of the sky, so
// it's kept in a texture, which can be less sharp than the canvas.
export class Planet {
  #gl: WebGLRenderingContext;
  #maxPixelRatio: number;
  #sprites: readonly Sprite[];
  #face: Pass;
  #layer: Shader;
  #dim: Shader;
  #rocksInFront: SpriteBatch;
  #rocksBehind: SpriteBatch;

  #geometry: PlanetGeometry = { x: 0, y: 0, radius: 1 };
  #pixelRatio = 1;
  #box: PixelBox = { x: 0, y: 0, width: 0, height: 0 };
  #rocksNearToFar: Rock[] = [];
  #scatteredForWidth = 0;

  constructor(
    stage: Stage,
    renderer: SpriteRenderer,
    belt: RockSprites,
    maxPixelRatio: number,
  ) {
    this.#gl = stage.gl;
    this.#maxPixelRatio = maxPixelRatio;
    this.#sprites = belt.sprites;
    this.#face = stage.pass(PLANET_SHADER);
    this.#face.set({
      ...bakePlanetSurface(stage),
      uLight: TOWARD_SUN,
      uBeltRadii: [BELT_INNER_RADIUS, BELT_OUTER_RADIUS],
    });
    this.#layer = stage.shader(LAYER);
    this.#layer.set({ uLayer: this.#face.texture, uOpacity: 1 });
    this.#dim = stage.shader(PLANET_DIM);
    const sheet = renderer.load();
    sheet.upload(belt.sheet.canvas);
    this.#rocksInFront = sheet.batch(500);
    this.#rocksBehind = sheet.batch(500);
  }

  place(planet: PlanetGeometry, width: number, height: number) {
    const scale = this.#gl.drawingBufferWidth / width;
    this.#geometry = planet;
    this.#pixelRatio = scale;
    if (this.#scatteredForWidth !== width) {
      this.#rocksNearToFar = scatterRocks(width);
      this.#scatteredForWidth = width;
    }
    const { x, y, radius } = planet;
    const left = Math.floor(clamp(x - REACH.x * radius, 0, width) * scale);
    const right = Math.ceil(clamp(x + REACH.x * radius, 0, width) * scale);
    const top = Math.floor(clamp(y - REACH.y * radius, 0, height) * scale);
    const bottom = Math.ceil(clamp(y + REACH.y * radius, 0, height) * scale);
    this.#box = { x: left, y: top, width: right - left, height: bottom - top };
  }

  turn(seconds: number) {
    if (!this.#visible) return;
    this.#drawFace(seconds);
    this.#moveRocks(seconds);
  }

  draw(shade: Values) {
    if (!this.#visible) return;
    // Front to back, so the planet hides the rocks behind it, and all of it can
    // be dimmed before the rest of the sky is drawn behind that.
    this.#rocksInFront.draw({ blend: "under" });
    this.#layer.draw({ blend: "under", box: this.#box });
    this.#rocksBehind.draw({ blend: "under" });
    this.#dim.set({ ...shade, uPixelRatio: this.#pixelRatio });
    this.#dim.draw({ blend: "multiply" });
  }

  get #visible() {
    return this.#box.width > 0 && this.#box.height > 0;
  }

  #drawFace(seconds: number) {
    const { x, y, radius } = this.#geometry;
    const box = this.#box;
    const scale = this.#pixelRatio;
    const faceScale = Math.min(scale, this.#maxPixelRatio);
    this.#face.render(
      (box.width / scale) * faceScale,
      (box.height / scale) * faceScale,
      {
        uPixelRatio: faceScale,
        uCenter: [x - box.x / scale, y - box.y / scale],
        uRadius: radius,
        uTime: seconds,
      },
    );
  }

  #moveRocks(seconds: number) {
    const rocks = this.#rocksNearToFar;
    const planet = this.#geometry;
    for (const rock of rocks) moveAlongOrbit(rock, planet, seconds);
    sortNearToFar(rocks);
    this.#rocksInFront.clear();
    this.#rocksBehind.clear();
    for (const { x, y, z, radius, sprite, inShadow } of rocks) {
      const perspective = FOCAL_LENGTH / (FOCAL_LENGTH - z);
      const width = radius * perspective * (planet.radius / 480) * 2;
      const distanceFade = 0.43 + 0.44 * Math.min(1, (z + 2.75) / 4.5);
      const shadowFade = inShadow ? 0.12 : 1;
      const cell = smallestSizeAtLeast(this.#sprites[sprite], width * this.#pixelRatio);
      const batch = z < 0 ? this.#rocksBehind : this.#rocksInFront;
      batch.add(cell, x, y, width, width, distanceFade * shadowFade);
    }
  }
}
