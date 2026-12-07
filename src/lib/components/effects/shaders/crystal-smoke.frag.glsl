// The smoke behind the crystal: a violet plume rising from its top and
// amber smoke billowing out from its middle, over a deep violet sky.

uniform vec2 uResolution;
// Canvas pixels per CSS pixel.
uniform float uScale;
uniform float uTime;
// The crystal's center, in CSS pixels from the canvas's top-left.
uniform vec2 uCenter;
// The crystal's height in CSS pixels; the smoke is laid out in these units.
uniform float uUnit;
// Three patterns of fractal noise, baked by crystal-noise.frag.glsl. The
// texture tiles, and spans CELLS of its coarsest noise cells.
uniform sampler2D uNoise;
const float CELLS = 8.0;

vec3 noiseAt(vec2 p) {
  return texture2D(uNoise, p / CELLS).rgb;
}

// Domain-warped fractal noise, for billowing shapes. Two of the patterns
// bend where the third is read, and they drift different ways over time, so
// the shapes churn rather than slide.
float billows(vec2 p, float t) {
  vec2 warp = noiseAt(p + vec2(t, -0.6 * t)).rg;
  return noiseAt(p + warp * 1.7 + vec2(-0.8 * t, 1.3 * t)).b;
}

// Smoke carried along `flow` (how far it travels each cycle). Two copies
// drift half a cycle apart and each fades out as it jumps back to the
// start, so the smoke streams steadily without stretching.
float streaming(vec2 p, vec2 flow, float t, float cyclesPerSecond) {
  float phase = t * cyclesPerSecond;
  float a = fract(phase);
  float b = fract(phase + 0.5);
  float first = billows(p - flow * a, t * 0.07);
  float second = billows(p - flow * b + vec2(3.7, 1.9), t * 0.07);
  return mix(first, second, abs(a * 2.0 - 1.0));
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  // Crystal heights from its center, y up.
  vec2 p = (css - uCenter) / uUnit * vec2(1.0, -1.0);

  // A deep violet sky, darkest toward the edges.
  vec3 color = mix(
    vec3(0.075, 0.05, 0.17),
    vec3(0.014, 0.016, 0.045),
    smoothstep(0.15, 1.5, length(p * vec2(0.8, 1.0)))
  );

  // The violet plume: from just inside the crystal's top, it rises and
  // spreads, thinning as it goes.
  vec2 v = p - vec2(0.0, 0.28);
  float rise = max(v.y, 0.0);
  float width = 0.3 + rise * 0.85;
  float plumeShape =
    exp(-(v.x * v.x) / (width * width)) *
    smoothstep(-0.35, 0.05, v.y) *
    exp(-rise * 0.55);
  float plumeSmoke = streaming(
    v * vec2(2.4, 1.8),
    vec2(v.x * 0.8, 1.1),
    uTime,
    0.11
  );
  float plume = plumeShape * smoothstep(0.22, 0.72, plumeSmoke);
  vec3 violet = mix(
    vec3(0.26, 0.06, 0.5),
    vec3(0.78, 0.16, 0.95),
    smoothstep(0.15, 0.85, plume)
  );
  color += violet * plume * 1.6;
  // A violet haze over the upper half, and a glow where the plume leaves
  // the crystal.
  color += vec3(0.24, 0.05, 0.38) *
    exp(-(p.x * p.x) / 0.3 - pow(max(p.y - 0.1, 0.0), 2.0) / 0.9) *
    smoothstep(-0.2, 0.3, p.y) * 0.55;
  color += vec3(0.5, 0.08, 0.7) * exp(-dot(v, v) / 0.12) * 0.7;

  // The amber smoke: billowing outward from the crystal's middle, heaviest
  // around and below it.
  vec2 a = p - vec2(0.0, -0.1);
  float distance = length(a);
  vec2 outward = a / max(distance, 0.001);
  float cloudShape =
    exp(-(distance * distance) / 0.75) *
    (0.45 + 0.55 * smoothstep(0.4, -0.5, a.y));
  float cloudSmoke = streaming(a * 2.0, outward * 0.9, uTime + 23.0, 0.08);
  float cloud = cloudShape * smoothstep(0.2, 0.75, cloudSmoke);
  vec3 amber = mix(
    vec3(0.45, 0.15, 0.03),
    vec3(1.0, 0.66, 0.28),
    smoothstep(0.2, 0.85, cloud)
  );
  color += amber * cloud * 1.6;
  // The crystal's warm light, strongest around its middle.
  color += vec3(0.95, 0.46, 0.14) * exp(-(distance * distance) / 0.22) * 0.75;

  // Soften the brightest smoke rather than clipping it.
  color = 1.0 - exp(-color * 1.35);
  gl_FragColor = vec4(color, 1.0);
}
