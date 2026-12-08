// The daytime sky: a clear, soft blue fading to a pale, hazy horizon, with
// a warm glow toward the sun off the upper left and fair-weather clouds
// drifting across it. The clouds lie on a flat layer overhead, so they
// crowd together and slow down toward the horizon. It stays light enough
// for dark writing to read straight over it.

uniform vec2 uResolution;
uniform float uTime;
// How far down the screen the horizon is, as a fraction of its height.
uniform float uHorizon;
// Three patterns of fractal noise, baked by tiled-noise.frag.glsl.
uniform sampler2D uNoise;
const float CELLS = 8.0;

// Matching HAZE in vista-land.frag.glsl.
const vec3 HAZE = vec3(0.87, 0.92, 0.97);
const vec3 ZENITH = vec3(0.55, 0.73, 0.93);

vec3 noiseAt(vec2 q) {
  return texture2D(uNoise, q / CELLS).rgb;
}

// How thick the cloud is at a point on the cloud layer.
float cloud(vec2 q) {
  vec3 n = noiseAt(q);
  float puffs = n.r * 0.7 + noiseAt(q * 2.3 + n.gb).g * 0.3;
  // Broad gaps of open sky between groups of clouds.
  float groups = smoothstep(0.28, 0.52, noiseAt(q * 0.23 + 3.7).b);
  return smoothstep(0.44, 0.62, puffs) * groups;
}

void main() {
  float height = uResolution.y;
  vec2 p = (gl_FragCoord.xy - vec2(0.5 * uResolution.x, (1.0 - uHorizon) * height)) / height;
  float y = max(p.y, 0.0);

  vec3 sky = mix(HAZE, ZENITH, pow(clamp(y / 0.7, 0.0, 1.0), 0.7));
  // A warm glow toward the sun.
  vec2 sun = vec2(-0.55 * uResolution.x / height, 0.75);
  sky += vec3(0.12, 0.1, 0.06) * exp(-length(p - sun) * 2.4);

  // Where this pixel's line of sight meets the cloud layer.
  float depth = 1.0 / (y + 0.035);
  vec2 q = vec2(p.x * depth, depth) * 0.75 + vec2(uTime * 0.012, 0.0);
  float thick = cloud(q);
  // Lit from above and toward the sun: brighter where the cloud thins out
  // on that side, and soft blue-grey in its own shade.
  float toward = cloud(q + vec2(-0.05, 0.08));
  float light = clamp(0.62 + (thick - toward) * 1.6 + 0.2 * y, 0.0, 1.0);
  vec3 cloudColor = mix(vec3(0.78, 0.84, 0.93), vec3(1.0, 0.995, 0.985), light);
  // Clouds near the horizon dissolve into the haze.
  float amount = thick * smoothstep(0.004, 0.09, y) * 0.9;
  vec3 color = mix(sky, cloudColor, amount);
  color = mix(color, HAZE, exp(-y * 22.0) * 0.5);

  gl_FragColor = vec4(color, 1.0);
}
