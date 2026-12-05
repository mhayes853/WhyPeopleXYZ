/**
 * The gas giant on the home page and the asteroid belt circling it.
 *
 * The planet and the fine dust of its belt are drawn by a WebGL shader; the
 * rocks of the belt are pre-shaded sprites drawn on a 2D canvas above it.
 * Both share one geometry, in the CSS pixels of the backdrop they fill.
 */
import { createFullscreenShader, NOISE_GLSL } from "./gl.ts";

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

const toView = ([x, y, z]: Vec3): Vec3 => [
  BELT[0][0] * x + BELT[1][0] * y + BELT[2][0] * z,
  BELT[0][1] * x + BELT[1][1] * y + BELT[2][1] * z,
  BELT[0][2] * x + BELT[1][2] * y + BELT[2][2] * z,
];

/** Whether a point (in planet radii) lies in the planet's shadow. */
const inPlanetShadow = ([x, y, z]: Vec3) => {
  const b = x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2];
  const c = x * x + y * y + z * z - 1;
  return b < 0 && b * b > c;
};

const PLANET_FRAGMENT = /* glsl */ `
uniform vec2 uResolution;
uniform float uScale;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uTime;
uniform vec3 uLight;
uniform mat3 uBelt;
uniform vec2 uBeltRadii;

${NOISE_GLSL}

// How much dust the belt holds at a distance from the planet's center.
float beltDensity(float r) {
  float inner = uBeltRadii.x;
  float outer = uBeltRadii.y;
  float body = smoothstep(inner, inner + 0.18, r)
    * (1.0 - smoothstep(outer - 0.6, outer, r));
  float lanes = 0.45 + 0.55 * noise(vec3(r * 9.0, 0.5, 0.5));
  float fine = 0.7 + 0.3 * noise(vec3(r * 70.0, 2.5, 0.5));
  return body * lanes * fine;
}

// 0 in sunlight, 1 inside the planet's shadow; p is in planet radii.
float planetShadow(vec3 p) {
  float b = dot(p, uLight);
  float h = b * b - (dot(p, p) - 1.0);
  return b < 0.0 ? smoothstep(0.0, 0.04, h) : 0.0;
}

vec4 over(vec4 top, vec4 bottom) {
  return top + bottom * (1.0 - top.a);
}

// How far (squared, in oval radii) a point is from a storm's center.
float storm(float lon, float lat, float lon0, float lat0, float width, float height) {
  float dlon = mod(lon - lon0 + 3.14159265, 6.2831853) - 3.14159265;
  vec2 q = vec2(dlon * cos(lat0) / width, (lat - lat0) / height);
  return dot(q, q);
}

// Paints a storm: a tinted oval with a darker rim.
vec3 paintStorm(vec3 albedo, float d2, vec3 tint, float strength) {
  float core = exp(-d2 * 1.4);
  float rim = exp(-(d2 - 1.0) * (d2 - 1.0) * 5.0);
  albedo = mix(albedo, tint, core * strength);
  return albedo * (1.0 - rim * 0.16 * strength);
}

vec3 planetColor(vec3 n) {
  // Latitude and longitude come from the planet's own frame, whose axis is
  // the belt's normal. It turns once every four minutes or so, with bands at
  // some latitudes running slightly ahead of others.
  vec3 b = vec3(dot(uBelt[0], n), dot(uBelt[1], n), dot(uBelt[2], n));
  float lat = b.y;
  float spin = uTime * 0.025 * (1.0 + 0.06 * sin(lat * 9.0));
  float cs = cos(spin);
  float sn = sin(spin);
  vec3 s = vec3(b.x * cs - b.z * sn, b.y, b.x * sn + b.z * cs);

  float warp = fbm(s * vec3(2.0, 4.5, 2.0) + 3.1) - 0.5;
  float streak = fbm(s * vec3(5.0, 24.0, 5.0) + vec3(warp * 2.5)) - 0.5;
  // Eddies rolling along the band edges, so the turning is easy to see.
  float eddy = fbm(s * 7.0 + vec3(warp * 3.0, 0.0, streak * 2.0)) - 0.5;
  float y = lat + warp * 0.06 + streak * 0.022 + eddy * 0.03;

  // Muted creams and khakis with a few darker belts.
  vec3 cream = vec3(0.9, 0.85, 0.74);
  vec3 khaki = vec3(0.79, 0.7, 0.56);
  vec3 umber = vec3(0.6, 0.5, 0.39);
  vec3 pale = vec3(0.95, 0.93, 0.87);
  vec3 albedo = mix(cream, khaki, smoothstep(-0.4, 0.7, sin(y * 13.0 + 0.6)) * 0.85);
  albedo = mix(albedo, umber, smoothstep(0.6, 0.98, sin(y * 31.0 + 2.1)) * 0.4);
  albedo = mix(albedo, pale, smoothstep(0.45, 1.0, sin(y * 5.5 - 0.4)) * 0.3);
  albedo *= 0.9 + 0.3 * streak + 0.18 * eddy;

  // A few long-lived storms, carried across the face as the planet turns.
  float lon = atan(s.z, s.x);
  float latAngle = asin(clamp(lat, -1.0, 1.0));
  albedo = paintStorm(albedo, storm(lon, latAngle, 0.9, 0.5, 0.2, 0.085), vec3(0.84, 0.67, 0.5), 0.72);
  albedo = paintStorm(albedo, storm(lon, latAngle, 3.4, 0.2, 0.1, 0.05), vec3(0.97, 0.95, 0.9), 0.75);
  albedo = paintStorm(albedo, storm(lon, latAngle, -1.6, 0.68, 0.08, 0.04), vec3(0.96, 0.94, 0.88), 0.7);
  albedo = paintStorm(albedo, storm(lon, latAngle, -1.15, 0.68, 0.06, 0.032), vec3(0.96, 0.94, 0.88), 0.6);
  // Hazy, greyer poles.
  albedo = mix(albedo, vec3(0.6, 0.6, 0.62), smoothstep(0.72, 0.97, abs(lat)) * 0.6);
  return albedo * albedo;
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  // Planet radii from its center, y up.
  vec2 p = vec2(css.x - uCenter.x, uCenter.y - css.y) / uRadius;
  float d = length(p);
  float aa = 1.5 / (uRadius * uScale);
  vec3 beltNormal = uBelt[1];

  vec4 color = vec4(0.0);

  // A thin atmosphere glowing past the sunlit limb.
  if (d > 1.0 - aa) {
    float h = max(d - 1.0, 0.0);
    float facing = clamp(dot(normalize(vec3(p, 0.0)), uLight) * 0.9 + 0.3, 0.0, 1.0);
    vec3 glow = vec3(0.42, 0.62, 1.0)
      * (exp(-h * 70.0) * 0.5 + exp(-h * 9.0) * 0.06) * facing;
    color = vec4(glow, max(glow.b, 0.0) * 0.8);
  }

  // Where this pixel's line of sight crosses the belt's plane.
  float zBelt = -(beltNormal.x * p.x + beltNormal.y * p.y) / beltNormal.z;
  vec3 q = vec3(p, zBelt);
  float r = length(q);
  vec4 belt = vec4(0.0);
  if (r > uBeltRadii.x && r < uBeltRadii.y) {
    float lit = 1.0 - 0.9 * planetShadow(q);
    vec3 dust = vec3(0.72, 0.66, 0.58)
      * (0.35 + 0.65 * abs(dot(beltNormal, uLight))) * lit;
    float alpha = beltDensity(r) * 0.2;
    belt = vec4(dust * alpha, alpha);
  }

  float zSurface = sqrt(max(0.0, 1.0 - d * d));
  bool beltInFront = d > 1.0 || zBelt > zSurface;
  if (!beltInFront) color = over(belt, color);

  if (d < 1.0 + aa) {
    vec3 n = normalize(vec3(p, zSurface));
    vec3 albedo = planetColor(n);
    float ndl = dot(n, uLight);
    // Sunlight reddens as it grazes the terminator.
    vec3 sun = mix(vec3(1.0, 0.62, 0.42), vec3(1.0, 0.97, 0.92), smoothstep(0.0, 0.35, ndl));
    vec3 lit = albedo * sun * clamp(ndl, 0.0, 1.0) * 1.3;

    // The belt casts a thin, dusty shadow across the planet.
    float toBelt = -dot(beltNormal, n) / dot(beltNormal, uLight);
    if (toBelt > 0.0) {
      lit *= 1.0 - 0.8 * beltDensity(length(n + toBelt * uLight));
    }

    lit *= mix(0.5, 1.0, pow(zSurface, 0.4));
    // A little nebula light on the night side.
    lit += albedo * vec3(0.01, 0.012, 0.026);
    // Atmospheric scattering brightening the sunlit limb.
    float rim = pow(1.0 - zSurface, 3.0);
    lit += vec3(0.32, 0.52, 1.0) * rim * smoothstep(-0.2, 0.55, ndl) * 0.55;

    float alpha = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    color = over(vec4(sqrt(lit) * alpha, alpha), color);
  }

  if (beltInFront) color = over(belt, color);
  gl_FragColor = color;
}
`;

/** Draws the planet and its belt's dust. */
export const createPlanetRenderer = (canvas: HTMLCanvasElement) => {
  const shader = createFullscreenShader(canvas, PLANET_FRAGMENT, {
    alpha: true,
    premultipliedAlpha: true,
  });
  if (!shader) return null;
  const { gl, uniform, draw } = shader;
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
};

const SPRITE_COUNT = 28;
const SPRITE_SIZE = 96;

/** Lays out the belt's rocks and draws them as they orbit. */
export const createAsteroidBelt = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const sprites = Array.from({ length: SPRITE_COUNT }, (_, i) =>
    paintRock(SPRITE_SIZE, 1000 + i * 7919),
  );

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
      };
    });
  };

  const draw = (
    planet: PlanetGeometry,
    width: number,
    height: number,
    scale: number,
    seconds: number,
  ) => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const focal = 5;
    const placed = rocks.map((rock) => {
      const angle = rock.angle + rock.speed * seconds;
      const view = toView([
        Math.cos(angle) * rock.orbit,
        rock.lift,
        Math.sin(angle) * rock.orbit,
      ]);
      const perspective = focal / (focal - view[2]);
      return {
        x: planet.x + view[0] * planet.radius,
        y: planet.y - view[1] * planet.radius,
        z: view[2],
        size: rock.size * perspective * (planet.radius / 480),
        shadow: inPlanetShadow(view),
        sprite: rock.sprite,
      };
    });
    placed.sort((a, b) => a.z - b.z);

    const drawRock = (rock: (typeof placed)[number]) => {
      const s = rock.size * 2;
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
        (0.55 + 0.45 * Math.min(1, (rock.z + 2.75) / 4.5)) *
        (rock.shadow ? 0.12 : 1);
      ctx.drawImage(sprites[rock.sprite], rock.x - s / 2, rock.y - s / 2, s, s);
    };

    // Rocks behind the planet are hidden where it covers them.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    ctx.clip("evenodd");
    for (const rock of placed) if (rock.z < 0) drawRock(rock);
    ctx.restore();
    for (const rock of placed) if (rock.z >= 0) drawRock(rock);
    ctx.globalAlpha = 1;
  };

  return { layout, draw };
};
