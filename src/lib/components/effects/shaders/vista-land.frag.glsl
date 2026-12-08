// The still part of the daytime view: flat, airy shapes layered like cut
// paper, of a hilltop with a railing between two stands of trees, looking
// out over a city to the sea, where a space elevator rises into the sky.
// Each layer is paler the farther away it is, and the sun, off to the upper
// left, catches the edges facing it. Everything stays light, so dark
// writing reads straight over it. It's drawn once, over a transparent sky,
// and vista-sky.frag.glsl fills in the rest. hash and noise come from
// noise.glsl, which is prepended.

uniform vec2 uResolution;
// How far down the screen the horizon is, as a fraction of its height.
uniform float uHorizon;
// Where the elevator stands, as a fraction of the screen's width.
uniform float uTowerX;

// The sky at the horizon, matching vista-sky.frag.glsl.
const vec3 HAZE = vec3(0.87, 0.92, 0.97);
// The farthest and nearest rows of the city.
const vec3 FAR = vec3(0.79, 0.85, 0.93);
const vec3 NEAR = vec3(0.64, 0.72, 0.83);
// The hilltop, its trees, the hedge below it, and the railing.
const vec3 GRASS = vec3(0.7, 0.81, 0.56);
const vec3 LEAVES = vec3(0.56, 0.71, 0.57);
const vec3 HEDGE = vec3(0.64, 0.76, 0.69);
const vec3 IRON = vec3(0.5, 0.56, 0.64);
// How much brighter an edge facing the sun is.
const vec3 SUNLIT = vec3(1.1, 1.08, 1.02);

// Units are screen heights, from the middle of the horizon, y up.
vec2 p;
// One pixel, for smoothing edges.
float px;
// Half the screen's width, in the same units.
float halfWidth;

// Paints `color` behind what has already been drawn, nearest first.
void behind(inout vec4 acc, vec3 color, float alpha) {
  acc.rgb += (1.0 - acc.a) * alpha * color;
  acc.a += (1.0 - acc.a) * alpha;
}

// The same, for a layer whose color isn't yet multiplied by its alpha.
void behind(inout vec4 acc, vec4 layer) {
  behind(acc, layer.rgb, layer.a);
}

// The same, for a layer composited already, whose color is.
void beneath(inout vec4 acc, vec4 layer) {
  acc += (1.0 - acc.a) * layer;
}

float rand(float a, float b) {
  return hash(vec3(a, b, 17.0));
}

// The brow of the hill, where the railing stands. It curves down a little
// to the sides.
float hillEdge(float x) {
  return -0.29 + 0.015 * x * x;
}

vec4 hill() {
  float edge = hillEdge(p.x);
  float inside = smoothstep(edge + px, edge - px, p.y);
  // Sunlight along the brow.
  float rim = smoothstep(edge - 3.0 * px, edge, p.y);
  return vec4(mix(GRASS, GRASS * SUNLIT, rim), inside);
}

// A railing along the brow: a top rail and a lower one on thin bars, with
// heavier posts every so often.
vec4 railing() {
  float y = p.y - hillEdge(p.x);
  float height = 0.05;
  if (y < -px || y > height + 0.006) return vec4(0.0);

  float rails = smoothstep(px, 0.0, abs(y - height) - 0.0018);
  rails = max(rails, smoothstep(px, 0.0, abs(y - 0.012) - 0.001));
  float barSpacing = 0.011;
  float bar = abs(fract(p.x / barSpacing) - 0.5) * barSpacing;
  float bars = smoothstep(px, 0.0, bar - 0.0008) * step(y, height);
  float postSpacing = 0.14;
  float post = abs(fract(p.x / postSpacing + 0.37) - 0.5) * postSpacing;
  float posts = smoothstep(px, 0.0, post - 0.0024) * step(y, height + 0.005);
  return vec4(IRON, max(rails, max(bars, posts)) * 0.75);
}

// A row of trees whose trunks stand on `base`: lumpy round crowns in flat
// color, brighter along the edges facing the sun. With `framing`, they
// gather toward the sides of the screen and leave the view open between.
vec4 trees(float base, float spacing, float size, float seed, vec3 body, bool framing) {
  float cell = floor(p.x / spacing);
  float coverage = 0.0;
  float rim = 0.0;

  for (int k = -2; k <= 2; k++) {
    float i = cell + float(k);
    float x = (i + 0.5 + 0.35 * (rand(i, seed + 2.0) - 0.5)) * spacing;
    if (framing && rand(i, seed + 5.0) > smoothstep(0.35, 0.75, abs(x) / halfWidth)) {
      continue;
    }
    float tall = step(0.8, rand(i, seed + 3.0));
    float radius = spacing * mix(0.6, 0.9, rand(i, seed + 1.0)) * (1.0 + 0.5 * tall);
    vec2 center = vec2(x, base + size * mix(0.45, 0.8, rand(i, seed + 4.0)) + tall * size * 0.7);
    vec2 d = p - center;
    // Leafy, uneven edges.
    float lumps = noise(vec3(p * (6.0 / spacing), seed + i)) * 0.65
      + noise(vec3(p * (13.0 / spacing), seed - i)) * 0.35;
    float edge = length(d * vec2(1.0, 1.1)) - radius * (0.84 + 0.34 * lumps);
    float crown = smoothstep(px, -px, edge);
    float trunk = smoothstep(px, -px, abs(d.x) - spacing * 0.035)
      * step(p.y, center.y) * step(base, p.y);
    coverage = max(coverage, max(crown, trunk));
    // The edge facing the sun, up and to the left.
    float facing = dot(d / radius, normalize(vec2(-0.6, 0.8)));
    rim = max(rim, crown * smoothstep(-4.0 * px, 0.0, edge) * smoothstep(0.0, 0.6, facing));
  }
  if (!framing) {
    // Farther off, the crowns run together into a hedge.
    coverage = max(coverage, smoothstep(px, -px, p.y - (base + size * 0.55)));
  }
  return vec4(mix(body, body * SUNLIT, rim), coverage);
}

// The city: rows of blocks from the far shore to the foot of the hill, each
// row nearer, a little deeper in color and bigger than the one behind it.
// Most blocks are low; towers gather downtown. The faces toward the sun are
// lighter, and the nearer rows show floors of windows.
vec4 city() {
  vec4 acc = vec4(0.0);
  // Downtown sits to the left.
  float downtown = smoothstep(0.6, 0.0, abs(p.x + 0.5 * halfWidth));

  for (int r = 11; r >= 0; r--) {
    float row = float(r);
    // 0 for the farthest row, 1 for the nearest.
    float near = row / 11.0;
    float base = -0.012 - 0.19 * pow(near, 1.5);
    float spacing = mix(0.005, 0.032, pow(near, 1.3));
    vec3 body = mix(FAR, NEAR, pow(near, 0.8));
    float x = p.x / spacing + row * 13.7;
    float cell = floor(x);
    float f = fract(x);

    float gap = mix(0.04, 0.3, rand(cell, row + 1.0));
    float right = 1.0 - gap * 0.3;
    float edge = px / spacing;
    float inside = smoothstep(gap - edge, gap, f) * smoothstep(right, right - edge, f);
    float towerChance = (0.03 + 0.45 * downtown * downtown) * (1.0 - 0.4 * near);
    float isTower = step(1.0 - towerChance, rand(cell, row + 2.0));
    float rise = isTower * mix(2.0, 9.0, rand(cell, row + 4.0)) * (0.2 + 0.8 * downtown);
    float height = spacing * mix(0.3, 0.9, rand(cell, row + 3.0)) * (1.0 + rise);
    float top = base + height;
    float building = inside * smoothstep(top + px, top - px, p.y) * step(base, p.y);

    // Two faces: the left one catches the sun.
    float split = mix(0.35, 0.6, rand(cell, row + 6.0));
    vec3 color = f < split ? mix(body, vec3(1.0), 0.08 + 0.17 * near) : body;
    // Floors of windows on the nearest rows, glinting here and there.
    vec2 window = vec2(spacing / 7.0, spacing * 0.11);
    vec2 slot = vec2(p.x, p.y - base) / window;
    vec2 inSlot = fract(slot);
    float pane = step(0.25, inSlot.x) * step(inSlot.x, 0.7)
      * step(0.3, inSlot.y) * step(inSlot.y, 0.75)
      * step(p.y, top - window.y) * smoothstep(5.0 * px, 8.0 * px, window.y);
    float glint = step(0.96, hash(vec3(floor(slot), row + 30.0)));
    color = mix(color, mix(color * 0.95, vec3(1.0), glint * 0.8), pane);

    behind(acc, color, building);
    // Streets and low roofs fill in each row's ground.
    if (p.y < base) behind(acc, mix(body, HAZE, 0.15), 1.0);
    if (acc.a > 0.999) break;
  }
  return acc;
}

// The space elevator: a fine tether rising from an anchor platform on the
// far shore, with a pair of ring stations, fading into the high sky.
vec4 elevator(float x) {
  float base = -0.006;
  vec2 d = vec2(p.x - x, p.y - base);
  if (abs(d.x) > 0.05 || d.y < -0.004) return vec4(0.0);

  float width = 0.0008 + 0.003 * exp(-d.y * 30.0);
  float tether = smoothstep(px * 0.8, -px * 0.4, abs(d.x) - width);

  // A stepped platform at the anchor.
  float steps = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    steps = max(steps, smoothstep(px, -px, abs(d.x) - (0.032 - fi * 0.009))
      * smoothstep(px, -px, d.y - (0.004 + fi * 0.005)));
  }

  // Ring stations: thin flattened ellipses around the tether.
  float rings = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float height = 0.14 + fi * 0.16;
    float radius = 0.022 - fi * 0.007;
    vec2 e = vec2(d.x / radius, (d.y - height) / (radius * 0.18));
    float ring = abs(length(e) - 1.0) * radius * 0.18;
    rings = max(rings, smoothstep(px * 1.2, 0.0, ring - 0.0006));
  }

  float alpha = max(tether, max(steps, rings)) * mix(0.9, 0.35, smoothstep(0.05, 0.8, d.y));
  // Sunlit on the left.
  vec3 color = d.x < 0.0 ? vec3(0.97, 0.98, 1.0) : vec3(0.66, 0.73, 0.84);
  return vec4(color * alpha, alpha);
}

// The narrow strip of sea before the far shore, with the sun glinting on it.
vec4 sea() {
  float water = smoothstep(px, -px, p.y);
  float shimmer = step(0.62, noise(vec3(p.x * 40.0, p.y * 900.0, 2.0)));
  return vec4(mix(vec3(0.66, 0.78, 0.9), vec3(0.95, 0.97, 1.0), shimmer * 0.7), water);
}

void main() {
  float height = uResolution.y;
  p = (gl_FragCoord.xy - vec2(0.5 * uResolution.x, (1.0 - uHorizon) * height)) / height;
  px = 1.0 / height;
  halfWidth = 0.5 * uResolution.x / height;

  vec4 acc = vec4(0.0);
  behind(acc, hill());
  if (acc.a < 0.999) behind(acc, railing());
  if (acc.a < 0.999) {
    behind(acc, trees(hillEdge(p.x) - 0.01, 0.07, 0.13, 1.0, LEAVES, true));
  }
  if (acc.a < 0.999) behind(acc, trees(-0.215, 0.03, 0.04, 7.0, HEDGE, false));
  if (acc.a < 0.999) beneath(acc, city());
  if (acc.a < 0.999) beneath(acc, elevator((uTowerX - 0.5) * 2.0 * halfWidth));
  if (acc.a < 0.999) behind(acc, sea());
  gl_FragColor = acc;
}
