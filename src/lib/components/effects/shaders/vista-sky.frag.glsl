// The daytime sky: deep blue overhead, fading to a pale, hazy horizon,
// with heaps of cumulus standing along the horizon and fair-weather clouds
// blown overhead by the wind, changing shape as they go. The overhead
// clouds lie on a flat layer, so they crowd together and slow down toward
// the horizon.

// The size of the whole screen in this shader's pixels. The canvas covers
// only the top of it, down to just below the horizon, since the ground
// hides the sky below that; `uBelow` is how many rows are left out.
uniform vec2 uResolution;
uniform float uBelow;
uniform float uTime;
// How far down the screen the horizon is, as a fraction of its height.
uniform float uHorizon;
// Three patterns of fractal noise, baked by tiled-noise.frag.glsl.
uniform sampler2D uNoise;
const float CELLS = 8.0;
// The heaps of cumulus, drawn by vista-heaps.frag.glsl a few times a
// second, at `uHeapsTime`, into a texture `uHeapsSize` big. In between,
// they're slid along at their drift, so they move smoothly.
uniform sampler2D uHeaps;
uniform vec2 uHeapsSize;
uniform float uHeapsTime;
// No heap reaches higher than this, in screen heights above the horizon.
const float HEAPS_TOP = 0.42;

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

void main() {
  float height = uResolution.y;
  vec2 p = (gl_FragCoord.xy + vec2(0.0, uBelow) - vec2(0.5 * uResolution.x, (1.0 - uHorizon) * height)) / height;
  float y = max(p.y, 0.0);

  vec3 sky = mix(HAZE, ZENITH, pow(clamp(y / 0.75, 0.0, 1.0), 0.65));
  // A warm glow toward the sun, off the top left.
  vec2 sun = vec2(-0.55 * uResolution.x / height, 0.62);
  sky += vec3(0.15, 0.12, 0.07) * exp(-length(p - sun) * 2.0);
  vec3 color = sky;

  // The heaps along the horizon.
  if (y < HEAPS_TOP) {
    float x = p.x - (uTime - uHeapsTime) * 0.004;
    vec2 heap = texture2D(uHeaps, vec2(
      (x * height + 0.5 * uResolution.x) / uHeapsSize.x,
      y * height / uHeapsSize.y
    )).rg;
    if (heap.x > 0.0) {
      vec3 cloud = mix(CLOUD_SHADE, CLOUD_LIT, heap.y);
      // Their feet, near the horizon, dissolve into the haze.
      cloud = mix(cloud, HAZE, 0.2 + 0.5 * exp(-y * 16.0));
      color = mix(color, cloud, heap.x);
    }
  }

  // Overhead clouds, where this pixel's line of sight meets their layer.
  // They thin out to nothing toward the horizon, and the second look,
  // toward the sun for their shading, is only needed where there's cloud.
  if (y > 0.08) {
    float depth = 1.0 / (y + 0.035);
    // The wind blows them across from the left.
    vec2 q = vec2(p.x * depth, depth) * 0.75 - vec2(uTime * 0.045, 0.0);
    float thick = layer(q);
    if (thick > 0.0) {
      float toward = layer(q + vec2(-0.05, 0.08));
      float light = clamp(0.64 + (thick - toward) * 1.6 + 0.2 * y, 0.0, 1.0);
      vec3 cloud = mix(CLOUD_SHADE, CLOUD_LIT, light);
      float amount = thick * smoothstep(0.08, 0.25, y);
      color = mix(color, cloud, amount * 0.95);
    }
  }

  color = mix(color, HAZE, exp(-y * 24.0) * 0.6);
  gl_FragColor = vec4(color, 1.0);
}
