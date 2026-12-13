// The heaps of cumulus along the horizon, for vista-sky.frag.glsl. They
// drift and change slowly, so they're drawn into a texture a few times a
// second rather than every time the sky is: how much of each pixel they
// cover, and how lit it is.
//
// The texture spans the screen's width and reaches from the horizon up to
// HEAPS_TOP (in vista-sky.frag.glsl), one texel to each of the sky's
// pixels.

uniform vec2 uSize;
// The size of the whole screen in the sky's pixels.
uniform vec2 uResolution;
uniform float uTime;
// Three patterns of fractal noise, baked by tiled-noise.frag.glsl.
uniform sampler2D uNoise;
const float CELLS = 8.0;

vec3 noiseAt(vec2 q) {
  return texture2D(uNoise, q / CELLS).rgb;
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
    // Too far off for any of its domes to reach.
    if (abs(p.x - x) > 3.2 * WIDTH) continue;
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
      float edge = length(q * vec2(0.9, 1.05)) - r * (1.0 + 0.47 * billow);
      float inside = 1.0 - smoothstep(-0.003, 0.003, edge);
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
  vec2 p = vec2(gl_FragCoord.x - 0.5 * uResolution.x, gl_FragCoord.y) / height;
  // Far off, so drifting slowly.
  vec2 heap = heaps(vec2(p.x - uTime * 0.004, p.y), uTime);
  gl_FragColor = vec4(heap.x, smoothstep(0.33, 0.82, heap.y), 0.0, 1.0);
}
