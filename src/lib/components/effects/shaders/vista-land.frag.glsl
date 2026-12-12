// The still part of the daytime view, painted like a game's open world: a
// sunny lawn on a hilltop with an iron railing running off to the right,
// leafy trees behind it, and below them a city of towers and blocks that
// fades into blue haze as it runs out to the sea. It's drawn once, over a
// transparent sky, and vista-sky.frag.glsl fills in the rest. Far off, a
// space needle rises out of the city and up through the sky; its upper
// reaches are veiled, so the clouds drifting behind show through.
// hash, noise and fbm come from noise.glsl, which is prepended.

uniform vec2 uResolution;
// How far down the screen the horizon is, as a fraction of its height.
uniform float uHorizon;
// Where the needle stands, as a fraction of the screen's width.
uniform float uTowerX;

// The sky's color at the horizon, which distant things fade into.
const vec3 HAZE = vec3(0.98, 0.93, 0.91);

// Sunlight comes from the upper left and a little in front.
const vec3 SUN = vec3(-0.55, 0.62, 0.56);

// Units are screen heights, from the middle of the horizon, y up.
vec2 p;
// One pixel, for smoothing edges.
float px;
// Half the screen's width.
float halfWidth;

// Paints `color` behind what has already been drawn, nearest first.
void behind(inout vec4 acc, vec3 color, float alpha) {
  acc.rgb += (1.0 - acc.a) * alpha * color;
  acc.a += (1.0 - acc.a) * alpha;
}

float rand(float a, float b) {
  return hash(vec3(a, b, 17.0));
}

float noise2(vec3 x) {
  return noise(x) * 0.65 + noise(x * 2.1 + 3.1) * 0.35;
}

// Fine 2D noise for grass and leaves. noise()'s hash multiplies its
// coordinates together, which shows as curved streaks at fine scales.
float grainHash(vec2 i) {
  return fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
}

float grain(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(grainHash(i), grainHash(i + vec2(1.0, 0.0)), f.x),
    mix(grainHash(i + vec2(0.0, 1.0)), grainHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float grain2(vec2 x) {
  return grain(x) * 0.65 + grain(x * 2.1 + 3.1) * 0.35;
}

// How much of [a, b] covers v, smoothed over a pixel.
float cover(float v, float a, float b) {
  return smoothstep(a - px * 0.5, a + px * 0.5, v)
    * smoothstep(b + px * 0.5, b - px * 0.5, v);
}

// ---------------------------------------------------------------------------
// The railing runs from low on the left to higher on the right, shrinking
// as it goes, as though it curves away along the brow of the hill.

float railBase(float x) {
  return -0.37 + 0.085 * x;
}

float railHeight(float x) {
  return max(0.045, 0.086 - 0.02 * x);
}

vec4 railing() {
  float base = railBase(p.x);
  float height = railHeight(p.x);
  float y = (p.y - base) / height;
  if (y < -0.02 || y > 1.12) return vec4(0.0);

  // Bars are evenly spaced along the railing, so closer together on screen
  // where it's farther away: this coordinate counts them.
  float bars = -log(0.086 - 0.02 * p.x) / (0.02 * 0.105);
  float spacing = 0.105 * height;
  float bar = abs(fract(bars) - 0.5) * spacing;
  float alpha = smoothstep(px, 0.0, bar - 0.07 * spacing) * step(y, 1.0) * step(0.0, y);
  float post = abs(fract(bars / 11.0 + 0.3) - 0.5) * spacing * 11.0;
  float posts = smoothstep(px, 0.0, post - 0.22 * spacing) * step(y, 1.07) * step(-0.02, y);
  alpha = max(alpha, posts);
  float pixelY = px / height;
  alpha = max(alpha, cover(y, 0.93, 1.0));
  alpha = max(alpha, cover(y, 0.03, 0.09));
  alpha = max(alpha, smoothstep(pixelY, 0.0, abs(y - 0.79) - 0.012));
  // Black iron, catching a little light along the top and on the left of
  // each post.
  vec3 color = vec3(0.04, 0.045, 0.05);
  color += vec3(0.16, 0.17, 0.17) * smoothstep(0.95, 1.0, y) * step(y, 1.0);
  color += vec3(0.08) * posts * step(fract(bars / 11.0 + 0.3), 0.5);
  return vec4(color, alpha);
}

// ---------------------------------------------------------------------------
// Trees. Each crown is a cluster of leafy clumps, each shaded as a ball lit
// by the sun, with the nearest clump in front at every pixel.

struct Foliage {
  float depth;
  vec3 color;
  float cover;
};

// Adds the tree with its crown centered at `c` and size `s` to `f`.
// `depth` puts whole trees in front of one another, `haze` fades it, and
// `trunked` shows its trunk below the crown.
void tree(inout Foliage f, vec2 c, float s, float seed, float depth, float haze, bool trunked) {
  vec2 rel = p - c;
  if (abs(rel.x) > s * 1.7 || rel.y > s * 1.5 || rel.y < -s * 2.2) return;

  // Leafy texture, at the scale of the tree.
  float edge = grain2(p * (9.0 / s) + seed * 1.7);
  float leaves = grain2(p * (16.0 / s) + seed * 2.3 + 5.0);
  vec3 sun = normalize(SUN);

  // The clumps' shading is blended over the nearest few, so neighbors
  // meet softly rather than along a hard seam.
  float soft = 0.055 * s;
  float feather = max(1.5 * px, 0.026 * s);
  float nearest = -1e9;
  float weights = 0.0;
  float tone = 0.0;
  float rim = 0.0;
  float cover = 0.0;
  for (int j = 0; j < 16; j++) {
    float fj = float(j);
    float angle = rand(seed, fj) * 6.2832;
    float reach = j == 0 ? 0.0 : sqrt(rand(seed, fj + 20.0));
    vec2 offset = vec2(cos(angle) * 0.9, sin(angle) * 0.78 + 0.1) * reach * s;
    float radius = s * mix(0.32, 0.5, rand(seed, fj + 40.0)) * (j == 0 ? 1.4 : 1.0);
    vec2 q = rel - offset;
    float r = radius * (0.78 + 0.34 * edge + 0.1 * leaves);
    float inside = 1.0 - smoothstep(-feather, feather, length(q) - r);
    if (inside <= 0.0) continue;

    // Clumps lower down and toward us stand in front.
    float h = sqrt(max(0.0, r * r - dot(q, q)));
    float z = (rand(seed, fj + 60.0) - 0.5) * s * 0.6 - offset.y * 0.4 + h;
    nearest = max(nearest, z);
    float w = exp(z / soft) * inside;

    vec3 n = normalize(vec3(q, h));
    float light = dot(n, sun) * 0.5 + 0.5;
    // Deeper and lower in the crown is darker.
    float ao = mix(0.62, 1.0, smoothstep(-0.9, 0.6, offset.y / s))
      * mix(0.85, 1.0, smoothstep(0.0, 0.5, n.z));
    weights += w;
    tone += w * light * ao;
    rim += w * (1.0 - n.z) * (1.0 - light);
    cover = max(cover, inside);
  }
  if (cover > 0.0 && (f.cover <= 0.0 || depth + nearest > f.depth)) {
    // Soft shading with gentle leafy texture, in muted greens whose shade
    // leans blue, so the trees sit in the same hazy light as the city.
    float t = tone / weights + (leaves - 0.5) * 0.21 + (edge - 0.5) * 0.15;
    vec3 color = mix(vec3(0.10, 0.17, 0.26), vec3(0.16, 0.36, 0.37), smoothstep(0.2, 0.55, t));
    color = mix(color, vec3(0.51, 0.66, 0.48), smoothstep(0.55, 0.88, t));
    color = mix(color, vec3(1.0, 0.85, 0.54), smoothstep(0.88, 1.0, t) * 0.5);
    // Skylight on the shaded rims.
    color += vec3(0.04, 0.07, 0.1) * rim / weights;
    f.color = mix(color, HAZE, haze + 0.07);
    f.depth = depth + nearest;
    f.cover = max(f.cover, cover);
  }

  // A trunk shows below the crown.
  if (trunked && f.cover < 1.0 && rel.y < -s * 0.3) {
    float w = s * (0.06 + 0.04 * smoothstep(-s * 0.6, -s * 2.0, rel.y));
    float trunk = smoothstep(px, -px, abs(rel.x + rel.y * 0.08) - w);
    if (trunk > 0.0) {
      vec3 bark = mix(vec3(0.17, 0.13, 0.1), vec3(0.42, 0.35, 0.27), step(rel.x, 0.0));
      f.color = mix(f.color, mix(bark, HAZE, haze), f.cover > 0.0 ? trunk * (1.0 - f.cover) : 1.0);
      f.cover = max(f.cover, trunk);
    }
  }
}

// A row of trees standing along the railing, `lift` above its base.
void treeRow(inout Foliage f, float spacing, float size, float lift, float seed, float haze) {
  float cell = floor(p.x / spacing);
  for (int k = -2; k <= 2; k++) {
    float i = cell + float(k);
    if (rand(i, seed) < 0.12) continue;
    float x = (i + 0.5 + 0.7 * (rand(i, seed + 1.0) - 0.5)) * spacing;
    float tall = step(0.8, rand(i, seed + 2.0));
    float s = size * mix(0.75, 1.25, rand(i, seed + 3.0)) * (1.0 + 0.6 * tall);
    vec2 c = vec2(x, railBase(x) + lift + s * 1.05 + tall * s * 0.6);
    tree(f, c, s, i * 7.3 + seed, -c.y * 4.0, haze, true);
  }
}

// ---------------------------------------------------------------------------
// The lawn, in front of the railing.

// The bush on the lawn, in front of the railing, toward the right; on
// narrow screens it's left out, as it would stand behind the writing.
vec2 bushAt() {
  float x = halfWidth > 0.6 ? min(halfWidth - 0.32, 0.55) : 10.0;
  return vec2(x, railBase(x) - 0.012);
}

vec4 lawn() {
  float edge = railBase(p.x);
  float inside = smoothstep(edge + px, edge - px, p.y);
  if (inside <= 0.0) return vec4(0.0);

  float below = edge - p.y;
  float near = smoothstep(0.0, 0.35, below);
  // Broad patches of brighter and duller grass, flattened by distance.
  float patches = fbm(vec3(p.x * 5.0, p.y * 7.0, 2.0)) * 0.6
    + grain2(vec2(p.x * 34.0, p.y * 40.0) + 6.0) * 0.4;
  // Short strokes, coarser nearer.
  // (Two fixed scales blended, since scaling one by distance would shear it.)
  float far = grain(p * vec2(520.0, 260.0)) * 0.6 + grain(p * vec2(1200.0, 480.0) + 4.0) * 0.4;
  float close = grain(p * vec2(220.0, 100.0) + 7.0) * 0.6 + grain(p * vec2(560.0, 220.0) + 2.0) * 0.4;
  float strokes = mix(far, close, near);

  vec3 sunlit = vec3(0.74, 0.73, 0.47);
  vec3 mid = vec3(0.34, 0.52, 0.41);
  vec3 shade = vec3(0.12, 0.24, 0.31);
  vec3 color = mix(mid, sunlit, smoothstep(0.35, 0.65, patches + (strokes - 0.5) * 0.15));
  color *= 0.94 + 0.12 * strokes;

  // Shadow from the trees along the railing, dappled.
  float dapple = grain2(p * 22.0 + 3.0);
  float shadow = smoothstep(0.085, 0.0, below - 0.048 * dapple)
    * (0.6 + 0.4 * dapple);
  // A broad pool of shade under the big tree on the right.
  vec2 pool = (p - vec2(halfWidth - 0.13, railBase(halfWidth - 0.13) - 0.045)) / vec2(0.2, 0.04);
  shadow = max(shadow, smoothstep(1.0, 0.4, length(pool) + (dapple - 0.5) * 0.5));
  // And under the bush on the lawn.
  vec2 bush = (p - bushAt() - vec2(0.02, -0.006)) / vec2(0.075, 0.014);
  shadow = max(shadow, smoothstep(1.0, 0.55, length(bush)) * 0.9);
  color = mix(color, shade * (0.85 + 0.25 * strokes), shadow * 0.8);
  // A soft haze over the far grass.
  color = mix(color, HAZE, 0.08 * (1.0 - near));
  return vec4(color, inside);
}

// ---------------------------------------------------------------------------
// The needle at screen point `q` (in screen heights from the middle of the
// horizon, y up), with its foot at `x`. A tall arch of four legs carries a
// deck and a slender mast, ringed by stations as it climbs out of sight.
// Returns straight color and coverage.
vec4 needle(vec2 q, float x, float pixel) {
  // Drawn at this scale, so the shapes below can be tuned in round numbers.
  const float SCALE = 1.45;
  vec2 d = vec2(q.x - x, q.y + 0.014) / SCALE;
  pixel /= SCALE;
  float ax = abs(d.x);
  if (ax > 0.13 || d.y < -0.004) return vec4(0.0);

  float alpha = 0.0;
  // How much of the part under this pixel faces away from the sun.
  float shade = step(0.0, d.x) * 0.55;

  // The two legs facing us frame a tall opening; between them, the other
  // pair is seen edge on, in the shadow under the deck.
  float t = clamp(d.y / 0.09, 0.0, 1.0);
  float inLegs = step(0.0, d.y) * step(d.y, 0.09);
  float outer = 0.007 + 0.115 * pow(1.0 - t, 2.4);
  float front = smoothstep(pixel, -pixel, ax - outer) * inLegs;
  float opening = (length(vec2(d.x / 0.05, d.y / 0.048)) - 1.0) * 0.045;
  front *= smoothstep(-pixel, pixel, opening);
  float back = smoothstep(pixel, -pixel, ax - (0.004 + 0.032 * pow(1.0 - t, 2.6)))
    * inLegs;
  if (front > 0.0) {
    alpha = front;
    // The inner faces of the arch turn away from the light.
    shade = mix(shade, 0.75, smoothstep(0.015, 0.0, opening) * 0.6);
  } else if (back > 0.0) {
    alpha = back;
    shade = 0.8;
  }

  // The deck, a broad disc seen from a little above, darker underneath.
  vec2 e = vec2(d.x / 0.066, (d.y - 0.05) / 0.007);
  float deck = smoothstep(pixel, -pixel, (length(e) - 1.0) * 0.007);
  if (deck > 0.0) {
    alpha = max(alpha, deck);
    shade = e.y < 0.0 ? 0.85 : mix(0.0, 0.4, step(0.0, d.x) * ax / 0.066);
    // A bright rim where the top meets the edge.
    shade *= smoothstep(0.55, 0.85, abs(length(e) - 0.8) * 4.0 + 0.4);
  }

  // The mast narrows from the deck to a thread.
  float width = 0.0024 + 0.0058 * exp(-(d.y - 0.06) * 12.0);
  float mast = smoothstep(pixel, -pixel * 0.3, ax - width) * step(0.06, d.y);
  if (mast > alpha) {
    alpha = mast;
    shade = step(0.0, d.x) * 0.5;
  }

  // Stations on the way up: a wide one with a hub, then two thinner rings.
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float height = 0.17 + fi * 0.19 + fi * fi * 0.02;
    float radius = 0.032 - fi * 0.009;
    vec2 s = vec2(d.x / radius, (d.y - height) / (radius * 0.2));
    float r = length(s);
    float ring = i == 0
      ? smoothstep(pixel, -pixel, (r - 1.0) * radius * 0.2)
      : smoothstep(pixel, -pixel, abs(r - 0.9) * radius * 0.2 - 0.0009);
    if (i == 0) {
      // The hub around the mast.
      vec2 h = vec2(d.x / 0.007, (d.y - height) / 0.022);
      ring = max(ring, smoothstep(pixel, -pixel, (length(h) - 1.0) * 0.007));
    }
    if (ring > 0.0) {
      alpha = max(alpha, ring);
      shade = s.y < -0.2 ? 0.8 : step(0.0, d.x) * 0.45;
    }
  }

  vec3 lit = vec3(1.0, 0.99, 0.97);
  vec3 dark = vec3(0.47, 0.56, 0.72);
  vec3 color = mix(lit, dark, shade);
  // Far off, it's veiled by a little haze, more so higher up.
  color = mix(color, HAZE, 0.1 + 0.2 * smoothstep(0.0, 0.7, d.y));
  alpha *= mix(1.0, 0.88, smoothstep(0.05, 0.8, d.y));
  return vec4(color, alpha);
}

// ---------------------------------------------------------------------------
// The city, as rows of blocks at increasing distance, each in perspective:
// a front face, a side face toward the middle, and a roof seen from above.

// The camera's height above the city, and the nearest and farthest rows.
const float CAMERA = 1.0;
const float NEAR = 4.6;
const float FAR = 150.0;
const int ROWS = 46;
// No block is taller than this.
const float HIGHEST = 2.4;
// How far off the needle stands.
const float NEEDLE_DEPTH = 70.0;

// How built up the city is at a ground point: towers gather in a few
// districts.
float downtown(vec2 g) {
  float d = exp(-(pow(g.x + 22.0, 2.0) / 170.0 + pow(g.y - 40.0, 2.0) / 260.0));
  d += 0.75 * exp(-(pow(g.x - 4.0, 2.0) / 110.0 + pow(g.y - 66.0, 2.0) / 380.0));
  d += 0.55 * exp(-(pow(g.x - 24.0, 2.0) / 90.0 + pow(g.y - 28.0, 2.0) / 140.0));
  d += 0.6 * smoothstep(0.35, 0.8, noise(vec3(g * 0.06, 9.0)));
  return d;
}

// The coast, beyond which there's only sea.
float coast(float x) {
  return 82.0 + 30.0 * noise(vec3(x * 0.018, 0.0, 7.0));
}

vec3 fog(vec3 color, float z) {
  float f = 1.0 - 0.9 * exp(-z * 0.026);
  color = mix(color, vec3(0.46, 0.57, 0.82), f * (1.0 - f) * 0.9);
  return mix(color, HAZE, f);
}

// The first surface along the view ray (p.x * z, CAMERA + p.y * z, z).
// A building can have two nested volumes, with the smaller one rising
// through the roof of the larger one. Shade only the nearest visible face.
struct Face {
  float depth;
  float kind; // 0 front, 1 sunlit side, 2 shaded side, 3 roof
  vec2 at;    // across and up a wall, or across and back on the roof
  vec2 size;
};

void volume(inout Face face, vec2 lo, vec2 hi, float height, float slope) {
  // Enter the footprint through the front or the side facing the camera.
  float side = p.x > 0.0 ? lo.x : hi.x;
  float z = abs(p.x) < 1e-6 ? lo.y : max(lo.y, side / p.x);
  if (z >= face.depth || z > hi.y) return;
  float kind = z == lo.y ? 0.0 : (p.x > 0.0 ? 1.0 : 2.0);
  // For a sloping roof, height is measured at the center of the lot.
  float intercept = height - slope * (lo.x + hi.x) * 0.5;
  float rise = p.y - slope * p.x;
  if (CAMERA + rise * z > intercept) {
    if (rise >= 0.0) return;
    z = (intercept - CAMERA) / rise;
    if (z >= face.depth || z > hi.y) return;
    kind = 3.0;
  }
  float x = p.x * z;
  float y = CAMERA + p.y * z;
  if (y < 0.0 || x < lo.x - 1e-5 || x > hi.x + 1e-5) return;
  vec2 span = hi - lo;
  vec2 local = vec2(x, z) - lo;
  if (kind == 3.0) {
    face = Face(z, kind, local, span);
  } else {
    float across = kind == 0.0 ? local.x : local.y;
    float width = kind == 0.0 ? span.x : span.y;
    face = Face(z, kind, vec2(across, y), vec2(width, intercept + slope * x));
  }
}

// The nearest block face in this row at the pixel, as color and coverage.
vec4 blocks(float z, float dz, float row) {
  float spacing = 0.27 * (1.0 + z / 35.0);
  float cell = floor(p.x * (z + dz * 0.5) / spacing);
  Face face = Face(1e9, 0.0, vec2(0.0), vec2(0.0));
  float lot = 0.0;
  bool glass = false;
  float m = 0.0;

  for (int k = -1; k <= 1; k++) {
    float i = cell + float(k);
    if (rand(i, row + 8.0) < 0.05) continue;
    float w = spacing * mix(0.48, 0.94, rand(i, row + 1.0));
    float x0 = i * spacing + (spacing - w) * rand(i, row + 2.0);
    float x1 = x0 + w;
    float zf = z + dz * 0.12 * rand(i, row + 4.0);
    float zb = zf + dz * mix(0.4, 0.82, rand(i, row + 3.0));
    // Skip lots the ray misses before evaluating the district noise.
    if (max(p.x * zf, p.x * zb) < x0 || min(p.x * zf, p.x * zb) > x1) continue;
    if (zf >= face.depth || zf > coast(x0)) continue;
    float built = downtown(vec2(x0, zf));
    float tall = pow(rand(i, row + 6.0), 2.0);
    float h = mix(0.045, 0.18, rand(i, row + 5.0));
    if (rand(i, row + 7.0) < 0.06 + 0.45 * min(built, 1.0)) {
      h = min(HIGHEST, mix(0.27, 1.02, rand(i, row + 11.0)) * (0.72 + built * tall + 0.54 * tall));
    }
    if (CAMERA + min(p.y * zf, p.y * zb) > h) continue;

    vec2 lo = vec2(x0, zf);
    vec2 hi = vec2(x1, zb);
    float previous = face.depth;
    float style = rand(i, row + 12.0);
    if (style < 0.52 && w / zf > 5.0 * px) {
      // Offset penthouses on low roofs, deeper setbacks on tall towers.
      float setback = h > 0.3 ? mix(0.12, 0.36, style * 2.0) : 0.28;
      float shift = rand(i, row + 13.0) * 0.25;
      volume(face, lo, hi, h * (1.0 - setback), 0.0);
      volume(face, mix(lo, hi, vec2(0.08 + shift, 0.16)),
        mix(lo, hi, vec2(0.66 + shift, 0.84)), h, 0.0);
    } else {
      // Some towers have a diagonal crown, with the highest point at h.
      float drop = style > 0.7 || h > 0.8 ? min(w * 0.68, h * 0.35) : 0.0;
      float slope = (style > 0.89 ? 1.0 : -1.0) * drop / w;
      volume(face, lo, hi, h - drop * 0.5, slope);
    }
    if (face.depth < previous) {
      lot = i;
      m = rand(i, row + 9.0);
      glass = m > 0.62 - 0.4 * tall * built;
    }
  }
  if (face.depth > 1e8) return vec4(0.0);

  vec2 at = face.at;
  vec2 size = face.size;
  float kind = face.kind;
  float pixel = px * face.depth;
  vec3 c;
  if (kind == 3.0) {
    // Warm parapets, with a narrow shadow just inside the rim.
    vec2 edge = min(at, size - at);
    float inset = min(edge.x, edge.y);
    c = mix(vec3(0.78, 0.8, 0.84), vec3(0.99, 0.92, 0.81), m);
    c *= 0.87 + 0.13 * noise(vec3(at * 30.0, row));
    c += 0.14 * (1.0 - smoothstep(0.0, 0.014, inset));
    c -= 0.12 * (1.0 - smoothstep(0.0, 0.012, abs(inset - 0.02)));
  } else {
    vec3 base = m < 0.3 ? vec3(0.93, 0.91, 0.86)
      : m < 0.5 ? vec3(0.8, 0.82, 0.84) : vec3(0.7, 0.72, 0.74);
    if (glass) base = mix(vec3(0.2, 0.32, 0.54), vec3(0.29, 0.5, 0.61), rand(lot, row + 10.0));
    vec3 light = kind == 1.0 ? vec3(1.15, 1.03, 0.91)
      : kind == 2.0 ? vec3(0.46, 0.51, 0.6) : vec3(0.68, 0.74, 0.82);
    c = base * light;
    float up = at.y / size.y;
    if (glass) {
      c += vec3(0.36, 0.32, 0.3) * smoothstep(0.08, 1.0, up);
      if (kind == 1.0) c += vec3(0.42, 0.29, 0.17) * smoothstep(0.72, 1.0, m) * up;
    }

    // Fit whole bays to the wall. Fade the window grid before the floors
    // become too small to distinguish, leaving the distant skyline quiet.
    float floorHeight = mix(0.032, 0.046, rand(lot, row + 14.0));
    float detail = smoothstep(2.0, 5.0, floorHeight / pixel);
    if (detail > 0.0) {
      float bays = max(1.0, floor(size.x / (glass ? 0.036 : 0.05) + 0.5));
      vec2 grid = at * vec2(bays / size.x, 1.0 / floorHeight);
      vec2 pane = fract(grid);
      float blinds = hash(vec3(floor(grid), lot + row));
      // Alternate ribbon windows and narrower bays between piers.
      float ribbon = step(0.5, rand(lot, row + 15.0));
      vec2 edge = min(pane, 1.0 - pane);
      float window = smoothstep(0.0, 0.12, edge.x - 0.1 + ribbon * 0.18)
        * smoothstep(0.08, 0.22, edge.y);
      if (glass) {
        // Reflective panels separated by vertical fins and floor plates.
        float fin = smoothstep(0.68, 0.92, pane.x) * (1.0 - ribbon);
        float plate = (1.0 - smoothstep(0.12, 0.32, pane.y)) * (0.08 + 0.11 * ribbon);
        c += detail * (0.14 * (blinds - 0.5) + 0.17 * fin - plate);
        // A deeper spandrel every few floors breaks up long runs of glass.
        c *= 1.0 - 0.21 * detail * step(4.5, mod(grid.y, 5.0));
      } else {
        c *= 1.0 - detail * window * (0.26 + 0.36 * blinds);
      }
      // Sunlit coping above a darker strip under the roof.
      float below = (size.y - at.y) / floorHeight;
      c *= 1.0 - 0.28 * detail * (1.0 - smoothstep(0.48, 0.8, below));
      c = mix(c, vec3(1.0, 0.94, 0.83), detail * 0.78 * (1.0 - smoothstep(0.18, 0.48, below)));
    }
    c *= mix(0.78, 1.0, smoothstep(0.0, 0.08, at.y));
  }
  return vec4(fog(c, face.depth), 1.0);
}

// The ground between a row's blocks: streets, plazas and trees.
vec3 streets(float row) {
  float zz = -CAMERA / min(p.y, -1e-5);
  vec2 g = vec2(p.x * zz, zz);
  float green = smoothstep(0.62, 0.85, noise(vec3(g * 2.2, row)) * 0.6 + noise(vec3(g * 0.2, 2.0)) * 0.6);
  vec3 c = mix(vec3(0.7, 0.72, 0.74), vec3(0.32, 0.47, 0.27), green);
  if (zz > coast(g.x)) c = vec3(0.62, 0.76, 0.88);
  return fog(c, zz);
}

void main() {
  float height = uResolution.y;
  p = (gl_FragCoord.xy - vec2(0.5 * uResolution.x, (1.0 - uHorizon) * height)) / height;
  px = 1.0 / height;
  halfWidth = 0.5 * uResolution.x / height;

  vec4 acc = vec4(0.0);

  // The bush on the lawn stands in front of everything else.
  Foliage f = Foliage(-1e9, vec3(0.0), 0.0);
  vec2 bush = bushAt();
  tree(f, bush + vec2(0.0, 0.026), 0.045, 41.0, 0.0, 0.03, false);
  behind(acc, f.color, f.cover);

  if (acc.a < 0.999) {
    vec4 grass = lawn();
    behind(acc, grass.rgb, grass.a);
  }
  if (acc.a < 0.999) {
    vec4 rail = railing();
    behind(acc, rail.rgb, rail.a);
  }
  if (acc.a < 0.999) {
    // The trees behind the railing, with a big one on the right and
    // another at the left edge.
    f = Foliage(-1e9, vec3(0.0), 0.0);
    treeRow(f, 0.085, 0.052, 0.0, 3.0, 0.07);
    treeRow(f, 0.05, 0.034, -0.02, 13.0, 0.09);
    float bigX = max(halfWidth - 0.13, 0.3);
    tree(f, vec2(bigX, railBase(bigX) + 0.25), 0.14, 77.0, 0.6, 0.05, true);
    float leftX = -halfWidth + 0.04;
    tree(f, vec2(leftX, railBase(leftX) + 0.17), 0.1, 91.0, 0.6, 0.05, true);
    behind(acc, f.color, f.cover);
  }
  if (acc.a < 0.999) {
    // A farther row on the slope below.
    f = Foliage(-1e9, vec3(0.0), 0.0);
    float cell = floor(p.x / 0.03);
    for (int k = -2; k <= 2; k++) {
      float i = cell + float(k);
      float x = (i + 0.5 + 0.6 * (rand(i, 5.0) - 0.5)) * 0.03;
      float s = 0.022 * mix(0.8, 1.4, rand(i, 6.0));
      tree(f, vec2(x, -0.232 + 0.01 * x + s * 0.3), s, i * 3.1 + 50.0, -1.0, 0.16, false);
    }
    behind(acc, f.color, f.cover);
  }
  if (acc.a < 0.999 && p.y < -0.232 + 0.01 * p.x) {
    // Below them, the wooded slope down to the city.
    float leaves = grain2(p * vec2(90.0, 120.0) + 8.0);
    float clumps = grain2(p * vec2(30.0, 45.0) + 9.0);
    float t = clumps * 0.7 + leaves * 0.3;
    vec3 c = mix(vec3(0.10, 0.17, 0.26), vec3(0.31, 0.47, 0.26), smoothstep(0.35, 0.7, t));
    c = mix(c, vec3(0.55, 0.69, 0.4), smoothstep(0.68, 0.85, t) * 0.6);
    behind(acc, mix(c, HAZE, 0.16), 1.0);
  }

  // The city, nearest row first, with the needle standing among the
  // farther rows.
  vec4 spire = needle(p, (uTowerX - 0.5) * 2.0 * halfWidth, px);
  float ratio = pow(FAR / NEAR, 1.0 / float(ROWS - 1));
  float z = NEAR;
  for (int r = 0; r < ROWS; r++) {
    if (acc.a > 0.999) break;
    float row = float(r);
    float dz = z * (ratio - 1.0);
    // Nothing in this row or any farther one reaches this high, so only
    // the needle can be left to draw.
    if (p.y > (HIGHEST - CAMERA) / z) {
      if (z <= NEEDLE_DEPTH) behind(acc, spire.rgb, spire.a);
      break;
    }
    if (z <= NEEDLE_DEPTH && z + dz > NEEDLE_DEPTH) {
      behind(acc, spire.rgb, spire.a);
    }
    vec4 b = blocks(z, dz, row);
    behind(acc, b.rgb, b.a);
    if (p.y < -CAMERA / (z + dz) && p.y >= -CAMERA / z) {
      behind(acc, streets(row), 1.0);
    }
    z += dz;
  }
  // Distant ridges across the water. Only shade the narrow strip left
  // visible behind the roofs, once when the landscape is drawn.
  if (acc.a < 0.999 && p.y >= 0.0 && p.y < 0.12) {
    float crags = grain2(vec2(p.x * 88.0, 1.8)) * 0.008;
    float foothills = grain2(vec2(p.x * 8.0, 6.4)) * 0.048 + crags;
    float ridge = grain2(vec2(p.x * 4.0, 3.2)) * 0.078
      + grain2(vec2(p.x * 22.0, 1.7)) * 0.03 + crags;
    float clear = smoothstep(0.0, 0.076, p.y);
    vec3 hills = mix(vec3(0.88, 0.84, 0.87), vec3(0.35, 0.45, 0.66), clear);
    behind(acc, hills, 1.0 - smoothstep(foothills - px, foothills + px, p.y));
    vec3 rock = mix(HAZE, vec3(0.64, 0.65, 0.8), clear);
    behind(acc, rock, 1.0 - smoothstep(ridge - px, ridge + px, p.y));
  }
  // The sea, out to the horizon.
  if (acc.a < 0.999 && p.y < 0.0) {
    float sea = smoothstep(0.0, -px, p.y);
    vec3 water = mix(vec3(0.66, 0.79, 0.9), HAZE, 0.75 + 0.25 * smoothstep(-0.01, 0.0, p.y));
    behind(acc, water, sea);
  }

  gl_FragColor = vec4(acc.rgb, acc.a);
}
