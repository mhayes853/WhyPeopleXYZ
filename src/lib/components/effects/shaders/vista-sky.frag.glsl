// The daytime sky: deep blue overhead, fading to a pale, hazy horizon,
// with heaps of cumulus standing along the horizon and fair-weather clouds
// blown overhead by the wind, changing shape as they go. The overhead
// clouds lie on a flat layer, so they crowd together and slow down toward
// the horizon.

uniform vec2 uResolution;
uniform float uTime;
// How far down the screen the horizon is, as a fraction of its height.
uniform float uHorizon;
// Three patterns of fractal noise, baked by tiled-noise.frag.glsl.
uniform sampler2D uNoise;
const float CELLS = 8.0;

// Matching HAZE in vista-land.frag.glsl.
const vec3 HAZE = vec3(0.87, 0.92, 0.97);
const vec3 ZENITH = vec3(0.3, 0.55, 0.88);
const vec3 CLOUD_LIT = vec3(1.0, 0.995, 0.98);
const vec3 CLOUD_SHADE = vec3(0.68, 0.75, 0.87);

vec3 noiseAt(vec2 q) {
  return texture2D(uNoise, q / CELLS).rgb;
}

// How thick the overhead cloud is at a point on its layer. The small
// puffs blow a little faster than the clouds they make up, so the clouds
// churn and change shape as they go.
float layer(vec2 q) {
  vec3 n = noiseAt(q);
  float puffs = n.r * 0.7 + noiseAt(q * 2.3 + n.gb + vec2(uTime * 0.03, 0.0)).g * 0.3;
  // Broad gaps of open sky between groups of clouds.
  float groups = smoothstep(0.3, 0.55, noiseAt(q * 0.23 + 3.7).b);
  return smoothstep(0.46, 0.64, puffs) * groups;
}

// The heaps of cumulus along the horizon: billowing domes piled up
// inside each heap's outline, each lit like a ball from the upper left,
// with ragged edges. Returns how much of the pixel they cover, and how lit
// the nearest dome is.
vec2 heaps(vec2 p, float time) {
  const float WIDTH = 0.05;
  vec3 sun = normalize(vec3(-0.5, 0.75, 0.45));
  float cell = floor(p.x / WIDTH);
  // The domes' shading is blended over the nearest few, so they meet
  // softly rather than along a hard seam.
  float weights = 0.0;
  float light = 0.0;
  float cover = 0.0;
  // Their outlines boil slowly as the wind works at them.
  float billow = (noiseAt(p * 9.0 + vec2(time * 0.02, time * 0.012)).r - 0.5)
    + (noiseAt(p * 26.0 + 3.0 + vec2(time * 0.05, -time * 0.03)).g - 0.5) * 0.6;
  for (int k = -4; k <= 4; k++) {
    float i = cell + float(k);
    // (Kept near their cells, so the neighbors searched always reach them.)
    float x = (i + 0.5 + (hash(vec3(i, 0.0, 1.0)) - 0.5) * 0.8) * WIDTH;
    // Heaps stand here and there along the horizon with open sky between,
    // mostly low, with a few towering ones.
    vec3 n = noiseAt(vec2(x * 7.0, 2.0));
    if (n.b < 0.5) continue;
    float tall = 0.02 + 0.26 * smoothstep(0.5, 0.75, n.r) * smoothstep(0.5, 0.65, n.b);
    // Each dome sits on the one below, as high as the heap goes.
    float stack = 0.0;
    for (int j = 0; j < 3; j++) {
      float fj = float(j);
      float r = WIDTH * mix(0.6, 1.5, hash(vec3(i, fj, 3.0))) * (1.0 - 0.22 * fj) * mix(0.6, 1.2, smoothstep(0.5, 0.7, n.b));
      vec2 c = vec2(x + (hash(vec3(i, fj, 5.0)) - 0.5) * 0.6 * WIDTH, min(stack, tall) + r * 0.15);
      stack += r * 0.8;
      vec2 q = p - c;
      float edge = length(q * vec2(0.9, 1.05)) - r * (1.0 + 0.3 * billow);
      float inside = smoothstep(0.003, -0.003, edge);
      if (inside <= 0.0) continue;
      float h = sqrt(max(0.0, r * r - dot(q, q)));
      // Lower domes stand in front of the ones heaped on them.
      float z = h - fj * r * 0.6 + hash(vec3(i, fj, 9.0)) * r * 0.4;
      float w = exp(z / 0.012) * inside;
      vec3 n = normalize(vec3(q, h + 1e-4));
      weights += w;
      light += w * (dot(n, sun) * 0.5 + 0.5);
      cover = max(cover, inside);
    }
  }
  light = light / max(weights, 1e-6) + billow * 0.3;
  // Greyer toward the flat undersides.
  light *= mix(0.72, 1.0, smoothstep(0.0, 0.06, p.y));
  return vec2(cover, light);
}

void main() {
  float height = uResolution.y;
  vec2 p = (gl_FragCoord.xy - vec2(0.5 * uResolution.x, (1.0 - uHorizon) * height)) / height;
  float y = max(p.y, 0.0);

  vec3 sky = mix(HAZE, ZENITH, pow(clamp(y / 0.75, 0.0, 1.0), 0.65));
  // A warm glow toward the sun, off the top left.
  vec2 sun = vec2(-0.55 * uResolution.x / height, 0.62);
  sky += vec3(0.15, 0.12, 0.07) * exp(-length(p - sun) * 2.0);
  vec3 color = sky;

  // The heaps along the horizon, far off, so drifting slowly.
  if (y < 0.5) {
    vec2 heap = heaps(vec2(p.x - uTime * 0.004, y), uTime);
    if (heap.x > 0.0) {
      vec3 cloud = mix(CLOUD_SHADE, CLOUD_LIT, smoothstep(0.38, 0.7, heap.y));
      // Their feet, near the horizon, dissolve into the haze.
      cloud = mix(cloud, HAZE, 0.2 + 0.5 * exp(-y * 16.0));
      color = mix(color, cloud, heap.x);
    }
  }

  // Overhead clouds, where this pixel's line of sight meets their layer.
  float depth = 1.0 / (y + 0.035);
  // The wind blows them across from the left.
  vec2 q = vec2(p.x * depth, depth) * 0.75 - vec2(uTime * 0.045, 0.0);
  float thick = layer(q);
  float toward = layer(q + vec2(-0.05, 0.08));
  float light = clamp(0.64 + (thick - toward) * 1.6 + 0.2 * y, 0.0, 1.0);
  vec3 cloud = mix(CLOUD_SHADE, CLOUD_LIT, light);
  float amount = thick * smoothstep(0.08, 0.25, y);
  color = mix(color, cloud, amount * 0.95);

  color = mix(color, HAZE, exp(-y * 24.0) * 0.6);
  gl_FragColor = vec4(color, 1.0);
}
