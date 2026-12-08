// The still part of the vista behind the global notes, at dusk: flat
// silhouettes, layered like cut paper, of a hilltop with a railing between
// two stands of trees, looking out over a city to the sea, where a space
// elevator rises out of it and still catches the sun high up. Each layer
// is a little lighter the farther away it is, and lit windows are scattered
// through the city. Everything stays dark, so the page's writing reads
// straight over it. It's drawn once, over a transparent sky, and
// vista-sky.frag.glsl fills in the rest. hash and noise come from
// noise.glsl, which is prepended.

uniform vec2 uResolution;
// How far down the screen the horizon is, as a fraction of its height.
uniform float uHorizon;
// Where the elevator stands, as a fraction of the screen's width.
uniform float uTowerX;

// The sky just above the horizon, matching vista-sky.frag.glsl.
const vec3 GLOW = vec3(0.2, 0.12, 0.15);
// The farthest and nearest rows of the city.
const vec3 FAR = vec3(0.12, 0.085, 0.13);
const vec3 NEAR = vec3(0.045, 0.04, 0.075);
// The hilltop, its railing and its trees, nearest of all.
const vec3 SHADOW = vec3(0.012, 0.013, 0.026);
// Lamplight in windows.
const vec3 LAMP = vec3(1.0, 0.7, 0.4);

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
  // The last of the light along the brow.
  float rim = smoothstep(edge - 3.0 * px, edge, p.y) * 0.5;
  return vec4(SHADOW * 0.8 + GLOW * 0.25 * rim, inside);
}

// A railing along the brow: a top rail and a lower one on thin bars, with
// heavier posts every so often.
vec4 railing() {
  float y = p.y - hillEdge(p.x);
  float height = 0.05;
  if (y < -px || y > height + 0.006) return vec4(0.0);

  float rails = smoothstep(px, 0.0, abs(y - height) - 0.0022);
  rails = max(rails, smoothstep(px, 0.0, abs(y - 0.012) - 0.0012));
  float barSpacing = 0.011;
  float bar = abs(fract(p.x / barSpacing) - 0.5) * barSpacing;
  float bars = smoothstep(px, 0.0, bar - 0.0009) * step(y, height);
  float postSpacing = 0.14;
  float post = abs(fract(p.x / postSpacing + 0.37) - 0.5) * postSpacing;
  float posts = smoothstep(px, 0.0, post - 0.0028) * step(y, height + 0.005);
  return vec4(SHADOW * 0.5, max(rails, max(bars, posts)));
}

// A row of trees whose trunks stand on `base`: lumpy round crowns, flat in
// shadow, with a faint rim of light along their tops. With `framing`, they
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
    rim = max(rim, crown * smoothstep(-3.0 * px, 0.0, edge) * smoothstep(-0.2, 0.7, d.y / radius));
  }
  if (!framing) {
    // Farther off, the crowns run together into a hedge.
    coverage = max(coverage, smoothstep(px, -px, p.y - (base + size * 0.55)));
  }
  return vec4(body + GLOW * 0.3 * rim, coverage);
}

// The city: rows of blocks from the far shore to the foot of the hill, each
// row nearer, darker and bigger than the one behind it. Most blocks are low;
// towers gather downtown, with a red light on top of the tallest. A few
// windows are lit.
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
    vec3 body = mix(FAR, NEAR, pow(near, 0.7));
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

    vec3 color = body;
    // The skyline's edge catches a little of the glow behind it.
    color += GLOW * 0.35 * (1.0 - near) * smoothstep(top - 2.0 * px, top, p.y);
    // Windows on a grid of floors, never smaller than a few pixels, and a
    // few of them lit, more downtown.
    vec2 window = vec2(max(spacing / 7.0, 4.0 * px), max(spacing * 0.11, 4.0 * px));
    vec2 slot = vec2(p.x, p.y - base) / window;
    vec2 inSlot = fract(slot);
    float pane = step(0.25, inSlot.x) * step(inSlot.x, 0.7)
      * step(0.3, inSlot.y) * step(inSlot.y, 0.75);
    float lit = step(0.93 - 0.07 * downtown, hash(vec3(floor(slot), row + 30.0)));
    color = mix(color, LAMP * mix(0.18, 0.5, near), pane * lit * step(p.y, top - window.y));

    // A red warning light on top of the tallest towers.
    float middle = (cell + 0.5 * (gap + right) - row * 13.7) * spacing;
    float beacon = smoothstep(2.2 * px, 0.8 * px, length(vec2(p.x - middle, p.y - top - 2.0 * px)))
      * step(6.0, rise) * step(0.5, rand(cell, row + 7.0));
    behind(acc, vec3(0.75, 0.08, 0.06), beacon);

    behind(acc, color, building);
    // Streets and low roofs fill in each row's ground.
    if (p.y < base) behind(acc, body * 0.9, 1.0);
    if (acc.a > 0.999) break;
  }
  return acc;
}

// The space elevator: a fine tether rising from an anchor platform on the
// far shore, out of the dusk below into the sunlight above, with lights up
// its length and a pair of ring stations.
vec4 elevator(float x) {
  float base = -0.006;
  vec2 d = vec2(p.x - x, p.y - base);
  if (abs(d.x) > 0.05 || d.y < -0.004) return vec4(0.0);

  // Dark low down, and lit by the sun the rest of the way up.
  float sunlit = smoothstep(0.04, 0.4, d.y);
  vec3 color = mix(FAR, vec3(0.55, 0.36, 0.33), sunlit);

  float width = 0.0007 + 0.003 * exp(-d.y * 30.0);
  float tether = smoothstep(px * 0.8, -px * 0.4, abs(d.x) - width);
  tether *= mix(1.0, 0.6, smoothstep(0.3, 0.9, d.y));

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
    rings = max(rings, smoothstep(px * 1.2, 0.0, ring - 0.0005));
  }

  // Lights climbing the tether.
  float spacing = 0.06;
  float light = smoothstep(2.0 * px, 0.6 * px,
    length(vec2(d.x, (fract(d.y / spacing) - 0.5) * spacing))) * step(0.02, d.y);
  vec4 acc = vec4(0.0);
  behind(acc, LAMP * 0.7, light * 0.8);
  behind(acc, color, max(tether, max(steps, rings)));
  return acc;
}

// The narrow strip of sea before the far shore, with the glow on it.
vec4 sea() {
  float water = smoothstep(px, -px, p.y);
  float shimmer = step(0.6, noise(vec3(p.x * 40.0, p.y * 900.0, 2.0)));
  return vec4(mix(FAR, GLOW, 0.5 + 0.4 * shimmer), water);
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
    behind(acc, trees(hillEdge(p.x) - 0.01, 0.07, 0.13, 1.0, SHADOW, true));
  }
  if (acc.a < 0.999) behind(acc, trees(-0.215, 0.03, 0.04, 7.0, NEAR * 0.75, false));
  if (acc.a < 0.999) beneath(acc, city());
  if (acc.a < 0.999) beneath(acc, elevator((uTowerX - 0.5) * 2.0 * halfWidth));
  if (acc.a < 0.999) behind(acc, sea());
  gl_FragColor = acc;
}
