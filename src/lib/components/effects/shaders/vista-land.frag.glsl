// The still part of the vista behind the global notes: a lawn on a hilltop
// with a railing and a row of trees, and past them a hazy city running out
// to the sea, with a space elevator rising out of it into the sky. It's drawn
// once, over a transparent sky, and vista-sky.frag.glsl fills in the rest.
// hash, noise and fbm come from noise.glsl, which is prepended.

uniform vec2 uResolution;
// How far down the screen the horizon is, as a fraction of its height.
uniform float uHorizon;
// Where the elevator stands, as a fraction of the screen's width.
uniform float uTowerX;

// The sky's color at the horizon, which distant things fade into.
const vec3 HAZE = vec3(0.84, 0.9, 0.96);
// Sunlight comes from the upper left.
const vec2 SUN = vec2(-0.6, 0.8);

// Units are screen heights, from the middle of the horizon, y up.
vec2 p;
// One pixel, for smoothing edges.
float px;

// Paints `color` behind what has already been drawn, nearest first.
void behind(inout vec4 acc, vec3 color, float alpha) {
  acc.rgb += (1.0 - acc.a) * alpha * color;
  acc.a += (1.0 - acc.a) * alpha;
}

float rand(float a, float b) {
  return hash(vec3(a, b, 17.0));
}

// Two layers of noise: enough texture for leaves, and far cheaper to
// compile than fbm's five, which matters with the trees looping over it.
float noise2(vec3 x) {
  return noise(x) * 0.65 + noise(x * 2.1 + 3.1) * 0.35;
}

// The lawn's edge, where the railing stands. It curves down a little to
// the sides, like the brow of a hill.
float lawnEdge(float x) {
  return -0.315 + 0.018 * x * x;
}

vec4 lawn() {
  float edge = lawnEdge(p.x);
  float inside = smoothstep(edge + px, edge - px, p.y);
  if (inside <= 0.0) return vec4(0.0);

  // Nearer grass is lower on screen and shows coarser texture.
  float depth = 1.0 / (edge - p.y + 0.06);
  vec2 ground = vec2(p.x * depth, depth);
  float patches = fbm(vec3(ground * vec2(0.35, 0.9), 2.0));
  float blades = noise(vec3(p.x * 900.0, p.y * 260.0, 1.0)) * 0.5
    + noise(vec3(p.x * 380.0, p.y * 120.0, 4.0)) * 0.5;

  vec3 sunlit = vec3(0.62, 0.7, 0.27);
  vec3 shade = vec3(0.32, 0.43, 0.15);
  vec3 color = mix(shade, sunlit, smoothstep(0.3, 0.7, patches));
  color *= 0.84 + 0.3 * blades;
  // The trees past the railing shade the grass along it.
  float treeShade = smoothstep(0.07, 0.0, edge - p.y)
    * (0.55 + 0.45 * noise(vec3(p.x * 14.0, 0.0, 3.0)));
  color *= 1.0 - 0.45 * treeShade;
  // A little haze lifts the far grass.
  color = mix(color, HAZE, 0.1 * smoothstep(0.12, 0.0, edge - p.y));
  return vec4(color * inside, inside);
}

// The railing: a top rail and two lower rails on thin bars, with heavier
// posts every so often.
vec4 railing() {
  float base = lawnEdge(p.x);
  float y = p.y - base;
  float height = 0.068;
  if (y < -px || y > height + 0.008) return vec4(0.0);

  float rails = 0.0;
  rails = max(rails, smoothstep(px, 0.0, abs(y - height) - 0.0026));
  rails = max(rails, smoothstep(px, 0.0, abs(y - height + 0.012) - 0.0012));
  rails = max(rails, smoothstep(px, 0.0, abs(y - 0.008) - 0.0016));

  float barSpacing = 0.0125;
  float bar = abs(fract(p.x / barSpacing) - 0.5) * barSpacing;
  float bars = smoothstep(px, 0.0, bar - 0.0011) * step(y, height);

  float postSpacing = 0.15;
  float post = abs(fract(p.x / postSpacing + 0.37) - 0.5) * postSpacing;
  float posts = smoothstep(px, 0.0, post - 0.0032) * step(y, height + 0.006);

  float alpha = max(rails, max(bars, posts)) * step(-px, y);
  // Black iron, with a faint sheen along the top.
  vec3 color = vec3(0.045, 0.05, 0.055)
    + vec3(0.12, 0.13, 0.14) * smoothstep(height - 0.002, height + 0.002, y);
  return vec4(color * alpha, alpha);
}

// One row of trees whose bases run along `base`. Each crown is a lumpy
// ball, and below them the row fills in like a hedge.
vec4 trees(float base, float spacing, float size, float seed, float haze) {
  float cell = floor(p.x / spacing);
  float coverage = 0.0;
  float nearest = -10.0;
  vec3 color = vec3(0.0);

  for (int k = -2; k <= 2; k++) {
    float i = cell + float(k);
    float tall = step(0.86, rand(i, seed + 3.0));
    float radius = spacing * mix(0.55, 0.85, rand(i, seed + 1.0))
      * (1.0 + 0.6 * tall);
    vec2 center = vec2(
      (i + 0.5 + 0.35 * (rand(i, seed + 2.0) - 0.5)) * spacing,
      base + size * mix(0.35, 0.75, rand(i, seed + 4.0)) + tall * size * 0.9
    );
    vec2 d = p - center;
    // Leafy, uneven edges.
    float lumps = noise2(vec3(p * (6.5 / spacing), seed + i));
    float r = radius * (0.86 + 0.32 * lumps);
    float inCrown = smoothstep(px, -px, length(d * vec2(1.0, 1.08)) - r);
    // Trunks and lower growth fill in below each crown.
    float inBody = smoothstep(px, -px, abs(d.x) - r * 0.8)
      * step(p.y, center.y);
    float alpha = max(inCrown, inBody);
    if (alpha <= 0.0) continue;

    // Shaded like a ball lit from the upper left.
    vec2 n = d / radius;
    vec3 normal = vec3(n, sqrt(max(0.0, 1.0 - dot(n, n))));
    float light = clamp(dot(normal, normalize(vec3(SUN, 0.7))) * 0.6 + 0.4, 0.0, 1.0);
    light *= smoothstep(-1.4, 0.6, n.y);
    float clumps = noise2(vec3(p * (3.5 / spacing), seed * 3.0 + i));
    float leaves = noise2(vec3(p * (5.0 / spacing), seed));
    float shade = light * (0.55 + 0.6 * clumps) * (0.8 + 0.35 * leaves);
    vec3 c = mix(vec3(0.07, 0.17, 0.08), vec3(0.2, 0.36, 0.14), smoothstep(0.1, 0.5, shade));
    c = mix(c, vec3(0.55, 0.68, 0.3), smoothstep(0.55, 1.0, shade));
    // Lower crowns stand nearer, in front of their neighbors.
    if (-center.y > nearest) {
      color = mix(color, c, coverage > 0.0 ? alpha : 1.0);
      nearest = -center.y;
    }
    coverage = max(coverage, alpha);
  }
  // Below the crowns, the row is a solid hedge in shadow.
  float hedge = smoothstep(px, -px, p.y - (base + size * 0.6))
    * step(base - 0.25, p.y);
  if (hedge > coverage) {
    float leaves = noise(vec3(p * (9.0 / spacing), seed + 9.0));
    color = mix(color, vec3(0.08, 0.17, 0.08) * (0.8 + 0.4 * leaves), hedge - coverage);
    coverage = hedge;
  }
  color = mix(color, HAZE, haze);
  return vec4(color * coverage, coverage);
}

// The space elevator: a slender tether rising out of a stepped anchor
// platform, with a pair of ring stations partway up.
vec4 tower(float x) {
  float base = -0.012;
  vec2 d = vec2(p.x - x, p.y - base);
  if (abs(d.x) > 0.07 || d.y < -0.004) return vec4(0.0);

  // The tether narrows from the anchor to a thread.
  float width = 0.0011 + 0.0045 * exp(-d.y * 28.0);
  float tether = smoothstep(px * 0.8, -px * 0.4, abs(d.x) - width);

  // A stepped platform at the base.
  float steps = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float w = 0.05 - fi * 0.014;
    float top = 0.006 + fi * 0.007;
    steps = max(steps, smoothstep(px, -px, abs(d.x) - w) * smoothstep(px, -px, d.y - top));
  }

  // Ring stations: thin flattened ellipses around the tether.
  float rings = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float height = 0.13 + fi * 0.14;
    float radius = 0.026 - fi * 0.009;
    vec2 e = vec2(d.x / radius, (d.y - height) / (radius * 0.16));
    float ring = abs(length(e) - 1.0) * radius * 0.16;
    rings = max(rings, smoothstep(px * 1.2, 0.0, ring - 0.0006));
  }

  float alpha = max(tether, max(steps, rings));
  // It fades into the bright high sky.
  alpha *= 1.0 - 0.7 * smoothstep(0.1, 0.5, d.y);
  // Sunlit on the left.
  vec3 color = mix(vec3(0.78, 0.84, 0.92), vec3(0.98, 0.99, 1.0), step(d.x, 0.0));
  color = mix(color, HAZE, 0.45);
  return vec4(color * alpha, alpha);
}

// The city: rows of blocks from the far shore to just past the trees, seen
// from above, so each row shows its rooftops and the streets in front of
// it. Most blocks are low; towers gather downtown.
vec4 city(float aspect) {
  vec4 acc = vec4(0.0);
  const float ROWS = 16.0;
  // Downtown sits to the left.
  float downtown = 0.15 + 0.85 * smoothstep(0.55, 0.0, abs(p.x + 0.22 * aspect));

  for (int r = 15; r >= 0; r--) {
    float row = float(r);
    // 0 for the farthest row, 1 for the nearest.
    float near = row / (ROWS - 1.0);
    float base = -0.002 - 0.26 * pow(near, 1.5);
    float spacing = mix(0.003, 0.032, pow(near, 1.4));
    float haze = mix(0.94, 0.14, pow(near, 0.6));
    float x = p.x / spacing + row * 13.7;
    float cell = floor(x);
    float f = fract(x);

    float gap = mix(0.06, 0.32, rand(cell, row + 1.0));
    float edge = 0.6 * px / spacing;
    float inside = smoothstep(gap - edge, gap, f)
      * smoothstep(1.0 - gap * 0.3, 1.0 - gap * 0.3 - edge, f);
    float towerChance = (0.03 + 0.4 * downtown * downtown) * (1.0 - 0.5 * near);
    float isTower = step(1.0 - towerChance, rand(cell, row + 2.0));
    float height = spacing * mix(0.25, 0.85, rand(cell, row + 3.0))
      * (1.0 + isTower * mix(2.0, 11.0, rand(cell, row + 4.0)) * downtown);
    float top = base + height;
    float inBuilding = inside * smoothstep(top + px, top - px, p.y)
      * step(base - spacing * 0.3, p.y);

    if (inBuilding > 0.0) {
      // White concrete, grey stone and blue glass.
      float kind = rand(cell, row + 5.0);
      vec3 color = kind < 0.45 ? vec3(0.9, 0.91, 0.92)
        : kind < 0.75 ? vec3(0.64, 0.68, 0.74) : vec3(0.38, 0.52, 0.72);
      // Two faces: the left one catches the sun.
      float split = mix(0.3, 0.65, rand(cell, row + 6.0));
      color *= f < split ? 1.05 : 0.72;
      // Floors of windows on the nearer rows.
      float floorHeight = spacing * 0.1;
      float windows = step(0.55, fract((p.y - base) / floorHeight))
        * step(0.3, fract(f * 8.0));
      color *= 1.0 - windows * 0.16 * smoothstep(0.3, 0.8, near);
      // The roof, seen from above, is a pale strip along the top.
      float roof = smoothstep(px, 0.0, top - p.y - spacing * 0.12);
      color = mix(color, vec3(0.8, 0.82, 0.84), roof * 0.8);
      // Distant towers fade into the haze, most of all near the ground.
      float lift = 0.3 * (1.0 - near) * smoothstep(spacing, 0.0, p.y - base);
      color = mix(color, HAZE, clamp(haze + lift, 0.0, 1.0));
      behind(acc, color, inBuilding);
    }
    // Streets, parks and low roofs fill in each row's ground.
    if (p.y < base) {
      float ground = noise(vec3(p.x / spacing * 1.7, row, 5.0));
      vec3 color = mix(vec3(0.62, 0.65, 0.68), vec3(0.4, 0.52, 0.36), smoothstep(0.55, 0.8, ground));
      color = mix(color, HAZE, clamp(haze + 0.06, 0.0, 1.0));
      behind(acc, color, 1.0);
    }
    if (acc.a > 0.999) break;
  }
  return acc;
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, gl_FragCoord.y);
  float height = uResolution.y;
  p = (frag - vec2(0.5 * uResolution.x, (1.0 - uHorizon) * height)) / height;
  px = 1.0 / height;
  float aspect = uResolution.x / uResolution.y;

  vec4 acc = lawn();
  if (acc.a < 0.999) {
    vec4 rail = railing();
    behind(acc, rail.rgb / max(rail.a, 0.0001), rail.a);
  }
  if (acc.a < 0.999) {
    vec4 front = trees(lawnEdge(p.x) + 0.03, 0.06, 0.11, 1.0, 0.0);
    behind(acc, front.rgb / max(front.a, 0.0001), front.a);
  }
  if (acc.a < 0.999) {
    vec4 back = trees(-0.215, 0.034, 0.05, 7.0, 0.3);
    behind(acc, back.rgb / max(back.a, 0.0001), back.a);
  }
  if (acc.a < 0.999) {
    vec4 near = city(aspect);
    behind(acc, near.rgb / max(near.a, 0.0001), near.a);
  }
  if (acc.a < 0.999) {
    vec4 elevator = tower((uTowerX - 0.5) * aspect);
    behind(acc, elevator.rgb / max(elevator.a, 0.0001), elevator.a);
  }
  // Below the horizon, the far shore and the sea.
  if (acc.a < 0.999) {
    float sea = smoothstep(px, -px, p.y);
    behind(acc, mix(HAZE, vec3(0.7, 0.8, 0.9), 0.35), sea);
  }
  gl_FragColor = acc;
}
