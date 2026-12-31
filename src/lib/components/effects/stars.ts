/**
 * The stars in the night sky, and what else drifts among them.
 *
 * They sit on three depth layers that drift slowly and shift with scrolling
 * for a sense of parallax. Some twinkle, the brightest carry small
 * diffraction spikes, and the occasional shooting star crosses the sky. Soft
 * motes of light also float through the view, like drifting memories.
 *
 * They're all sprites in one batch, drawn under what's in front of them.
 */
import { clamp } from "#lib/math.ts";
import {
  middleOf,
  paintGlow,
  sizeFor,
  SpriteSheet,
  type SpriteBatch,
  type SpriteRenderer,
} from "./sprites.ts";

type Star = {
  /** Where it is, as fractions of the screen. */
  x: number;
  y: number;
  layer: (typeof LAYERS)[number];
  radius: number;
  alpha: number;
  color: number;
  twinkleSpeed: number;
  phase: number;
  bright: boolean;
};

type Drifter = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
};

type Mote = Drifter & { radius: number; color: number; phase: number };

// Blue-white, white, pale gold, warm orange and deep blue starlight.
const STAR_COLORS = [
  [206, 222, 255],
  [255, 255, 255],
  [255, 236, 200],
  [255, 200, 160],
  [160, 190, 255],
] as const;
const STAR_TINTS = STAR_COLORS.map(
  ([r, g, b]) => [r / 255, g / 255, b / 255] as const,
);
const STAR_WEIGHTS = [0.34, 0.36, 0.16, 0.05, 0.09];
// Starlight gold, memory cyan and nebula violet.
const MOTE_COLORS = [
  [255, 214, 140],
  [140, 220, 255],
  [180, 150, 255],
] as const;
const MOTE_WEIGHTS = [0.5, 0.32, 0.18];

// Depth layers: how far each one drifts and shifts with scrolling.
const LAYERS = [
  { scale: 0.55, drift: 1.2, parallax: 0.04 },
  { scale: 0.85, drift: 2.6, parallax: 0.09 },
  { scale: 1.25, drift: 5, parallax: 0.16 },
];
const LAYER_WEIGHTS = [0.55, 0.32, 0.13];

const MOST_STARS = 900;
const SPRITE_SIZE = 96;
const METEOR_LENGTH = 140;
const METEOR_WIDTH = 1.4;

/** Picks an index at random, each as often as its weight. */
const weighted = (weights: number[]) => {
  let roll = Math.random();
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return 0;
};

const createStar = (): Star => {
  const depth = weighted(LAYER_WEIGHTS);
  const layer = LAYERS[depth];
  const bright = depth === 2 && Math.random() < 0.12;
  return {
    x: Math.random(),
    y: Math.random(),
    layer,
    radius:
      (0.35 + Math.pow(Math.random(), 2.5) * 0.9) *
      layer.scale *
      (bright ? 1.6 : 1),
    alpha: 0.35 + Math.random() * 0.65,
    color: weighted(STAR_WEIGHTS),
    twinkleSpeed: Math.random() < 0.4 ? 0.6 + Math.random() * 2.4 : 0,
    phase: Math.random() * Math.PI * 2,
    bright,
  };
};

const createMote = (width: number, height: number): Mote => ({
  x: Math.random() * width,
  y: Math.random() * height,
  vx: (Math.random() - 0.5) * 10,
  vy: -(3 + Math.random() * 9),
  radius: 6 + Math.random() * 16,
  color: weighted(MOTE_WEIGHTS),
  phase: Math.random() * Math.PI * 2,
  age: 0,
  life: 10 + Math.random() * 14,
});

const createMeteor = (width: number, height: number): Drifter => {
  const angle = (Math.PI / 180) * (18 + Math.random() * 22);
  const speed = 700 + Math.random() * 500;
  const direction = Math.random() < 0.5 ? 1 : -1;
  return {
    x: width * (direction > 0 ? 0 : 0.4) + Math.random() * width * 0.6,
    y: Math.random() * height * 0.45,
    vx: Math.cos(angle) * speed * direction,
    vy: Math.sin(angle) * speed,
    age: 0,
    life: 0.7 + Math.random() * 0.5,
  };
};

const drift = (drifter: Drifter, seconds: number) => {
  drifter.age += seconds;
  drifter.x += drifter.vx * seconds;
  drifter.y += drifter.vy * seconds;
};

const wrap = (value: number, size: number) => ((value % size) + size) % size;

const paintLights = () => {
  const sheet = new SpriteSheet(
    STAR_COLORS.length + MOTE_COLORS.length + 2,
    SPRITE_SIZE,
  );
  const glow = ([r, g, b]: readonly [number, number, number]) =>
    sheet.add(
      paintGlow(SPRITE_SIZE, [
        [0, "#fff"],
        [0.08, `rgb(${r} ${g} ${b} / 0.9)`],
        [0.3, `rgb(${r} ${g} ${b} / 0.22)`],
        [1, `rgb(${r} ${g} ${b} / 0)`],
      ]),
    );
  const stars = STAR_COLORS.map(glow);
  const motes = MOTE_COLORS.map(glow);
  const plain = sheet.add((ctx, x, y) => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(x, y, SPRITE_SIZE, SPRITE_SIZE);
  });
  // A shooting star's trail, from its head on the left.
  const trail = sheet.add((ctx, x, y) => {
    const fade = ctx.createLinearGradient(x, 0, x + SPRITE_SIZE, 0);
    fade.addColorStop(0, "#fff");
    fade.addColorStop(0.3, "rgb(190 215 255 / 0.5)");
    fade.addColorStop(1, "rgb(190 215 255 / 0)");
    ctx.fillStyle = fade;
    ctx.fillRect(x, y, SPRITE_SIZE, SPRITE_SIZE);
  });
  return {
    canvas: sheet.canvas,
    stars,
    motes,
    dot: middleOf(plain),
    // It's stretched far thinner than it's painted, so just its middle row.
    trail: {
      ...trail.at(-1)!,
      y: trail.at(-1)!.y + SPRITE_SIZE / 2,
      height: 0,
    },
  };
};

/** The stars, motes and shooting stars, and where they've drifted to. */
export class Stars {
  #lights = paintLights();
  #batch: SpriteBatch;
  #stars = Array.from({ length: MOST_STARS }, createStar);
  #motes: Mote[] = [];
  #meteors: Drifter[] = [];
  // Seconds until the next shooting star.
  #nextMeteor = 4 + Math.random() * 6;
  #elapsed = 0;
  #width = 0;
  #height = 0;
  #density = 1;

  constructor(renderer: SpriteRenderer) {
    const sheet = renderer.load();
    sheet.upload(this.#lights.canvas);
    this.#batch = sheet.batch(MOST_STARS);
  }

  /** Whether a shooting star is crossing. */
  get shooting(): boolean {
    return this.#meteors.length > 0;
  }

  resize(width: number, height: number) {
    this.#width = width;
    this.#height = height;
  }

  /** Sets how thick the stars are, up to 1, and how many motes there are. */
  fill(density: number, moteCount: number) {
    this.#density = density;
    while (this.#motes.length < moteCount) {
      const mote = createMote(this.#width, this.#height);
      // They've been drifting for a while already.
      mote.age = Math.random() * mote.life;
      this.#motes.push(mote);
    }
    this.#motes.length = moteCount;
  }

  /** Moves everything along. */
  pass(seconds: number) {
    this.#elapsed += seconds;
    for (const mote of this.#motes) drift(mote, seconds);
    this.#motes = this.#motes.map((mote) =>
      mote.age < mote.life ? mote : createMote(this.#width, this.#height),
    );
    this.#nextMeteor -= seconds;
    if (this.#nextMeteor <= 0) {
      this.#meteors.push(createMeteor(this.#width, this.#height));
      this.#nextMeteor = 7 + Math.random() * 10;
    }
    for (const meteor of this.#meteors) drift(meteor, seconds);
    this.#meteors = this.#meteors.filter(({ age, life }) => age < life);
  }

  /** Draws the sky as it looks from `scroll` down the page. */
  draw(scroll: number, scale: number) {
    this.#batch.clear();
    this.#addMeteors();
    this.#addMotes(scale);
    this.#addStars(scroll, scale);
    this.#batch.draw({ blend: "under" });
  }

  #addMeteors() {
    for (const { x, y, vx, vy, age, life } of this.#meteors) {
      const speed = Math.hypot(vx, vy);
      const turn = [-vx / speed, -vy / speed] as const;
      this.#batch.add(
        this.#lights.trail,
        x + (turn[0] * METEOR_LENGTH) / 2,
        y + (turn[1] * METEOR_LENGTH) / 2,
        METEOR_LENGTH,
        METEOR_WIDTH,
        Math.sin((Math.PI * age) / life),
        { turn },
      );
    }
  }

  #addMotes(scale: number) {
    const elapsed = this.#elapsed;
    for (const { x, y, radius, color, phase, age, life } of this.#motes) {
      const fade = Math.sin(Math.PI * clamp(age / life));
      const size = radius * 2;
      this.#batch.add(
        sizeFor(this.#lights.motes[color], size * scale),
        x + Math.sin(elapsed * 0.4 + phase) * 14,
        y,
        size,
        size,
        fade * (0.35 + 0.2 * Math.sin(elapsed * 1.3 + phase)),
      );
    }
  }

  #addStars(scroll: number, scale: number) {
    const batch = this.#batch;
    const elapsed = this.#elapsed;
    const width = this.#width;
    const height = this.#height;
    const { stars: glows, dot } = this.#lights;
    const count = Math.round(
      Math.min(MOST_STARS, (width * height) / 2600) * this.#density,
    );
    for (let i = 0; i < count; i++) {
      const { layer, radius, color, twinkleSpeed, phase, bright, ...star } =
        this.#stars[i];
      const x = wrap(star.x * width - elapsed * layer.drift, width);
      const y = wrap(star.y * height - scroll * layer.parallax, height);
      const alpha =
        star.alpha *
        (twinkleSpeed
          ? 0.55 + 0.45 * Math.sin(elapsed * twinkleSpeed + phase)
          : 1);
      const look = { color: STAR_TINTS[color] };
      if (!bright && radius <= 0.7) {
        batch.add(dot, x, y, radius * 2, radius * 2, alpha, look);
        continue;
      }
      const size = radius * (bright ? 14 : 7);
      batch.add(sizeFor(glows[color], size * scale), x, y, size, size, alpha);
      if (bright) {
        // Faint diffraction spikes.
        const spike = radius * 18;
        batch.add(dot, x, y, spike, 0.6, alpha * 0.45, look);
        batch.add(dot, x, y, 0.6, spike, alpha * 0.45, look);
      }
    }
  }
}
