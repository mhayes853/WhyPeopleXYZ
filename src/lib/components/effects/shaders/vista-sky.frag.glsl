// The sky over the vista, just after sunset: night overhead, deepening to
// a dim rose glow along the horizon, where the sun went down off to the
// left. Long clouds drift across it, lit from below, and the first stars
// come out above them. It stays dark enough for the page's writing to read
// straight over it.

uniform vec2 uResolution;
uniform float uTime;
// How far down the screen the horizon is, as a fraction of its height.
uniform float uHorizon;
// Three patterns of fractal noise, baked by tiled-noise.frag.glsl.
uniform sampler2D uNoise;
const float CELLS = 8.0;

// Matching GLOW in vista-land.frag.glsl.
const vec3 GLOW = vec3(0.2, 0.12, 0.15);
const vec3 DUSK = vec3(0.07, 0.065, 0.15);
const vec3 NIGHT = vec3(0.016, 0.02, 0.05);

vec3 noiseAt(vec2 q) {
  return texture2D(uNoise, q / CELLS).rgb;
}

// How thick the cloud is at a point on the cloud layer: long streaks, in
// loose bands.
float cloud(vec2 q) {
  q *= vec2(0.35, 1.0);
  vec3 n = noiseAt(q);
  float streaks = n.r * 0.7 + noiseAt(q * 2.3 + n.gb).g * 0.3;
  float bands = smoothstep(0.3, 0.55, noiseAt(q * 0.23 + 3.7).b);
  return smoothstep(0.46, 0.66, streaks) * bands;
}

float hash2(vec2 q) {
  return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  float height = uResolution.y;
  vec2 p = (gl_FragCoord.xy - vec2(0.5 * uResolution.x, (1.0 - uHorizon) * height)) / height;
  float y = max(p.y, 0.0);

  vec3 sky = mix(GLOW, DUSK, smoothstep(0.0, 0.25, y));
  sky = mix(sky, NIGHT, smoothstep(0.15, 0.8, y));
  // Brighter where the sun went down.
  vec2 sunset = vec2(-0.4 * uResolution.x / height, -0.05);
  sky += vec3(0.06, 0.028, 0.02) * exp(-length((p - sunset) * vec2(0.6, 2.5)) * 2.0);

  // Stars, fading in higher up, each twinkling a little: a few of the cells
  // of a grid hold one, somewhere inside.
  vec2 grid = gl_FragCoord.xy / 7.0;
  vec2 cell = floor(grid);
  float star = hash2(cell);
  vec2 at = vec2(hash2(cell + 17.0), hash2(cell + 31.0)) * 0.6 + 0.2;
  float point = smoothstep(1.1, 0.2, length(fract(grid) - at) * 7.0);
  float twinkle = 0.6 + 0.4 * sin(uTime * (1.0 + 2.0 * fract(star * 91.0)) + star * 60.0);
  vec3 stars = vec3(0.75, 0.8, 1.0) * step(0.96, star) * point * twinkle
    * smoothstep(0.25, 0.75, y) * mix(0.45, 1.0, fract(star * 37.0));

  // Where this pixel's line of sight meets the cloud layer.
  float depth = 1.0 / (y + 0.035);
  vec2 q = vec2(p.x * depth, depth) * 0.75 + vec2(uTime * 0.012, 0.0);
  float thick = cloud(q);
  // Lit from below by the sunset: brighter on their undersides, and
  // nearer the horizon.
  float under = cloud(q + vec2(0.0, -0.12));
  float light = clamp(0.5 + (thick - under) * 1.4, 0.0, 1.0)
    * exp(-y * 2.5);
  vec3 cloudColor = mix(vec3(0.05, 0.05, 0.1), vec3(0.3, 0.17, 0.18), light);
  float amount = thick * smoothstep(0.004, 0.08, y) * 0.9;
  vec3 color = mix(sky + stars, cloudColor, amount);

  gl_FragColor = vec4(color, 1.0);
}
