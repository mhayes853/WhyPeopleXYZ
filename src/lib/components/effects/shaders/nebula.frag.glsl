// Drift through three channels of baked fractal noise at different depths.
// The tilt keeps the dust lanes running diagonally behind the stars.
uniform sampler2D uNoise;
uniform vec2 uResolution;
uniform float uScale;
uniform float uTime;
uniform float uOffset;
uniform float uIntensity;

vec3 cloud(vec2 p) {
  return texture2D(uNoise, p / 8.0).rgb;
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  vec2 uv = (css + vec2(uTime * 1.5, uOffset)) / 760.0;
  uv.y += uv.x * 0.38;
  float t = uTime * 0.004;
  vec3 field = cloud(uv * 1.2 + vec2(2.7, 1.3));
  vec3 warp = cloud(uv * 2.1 + 1.7 * field.rg + vec2(0.0, t));
  vec3 gas = cloud(uv * vec2(2.7, 4.8) + warp.gb * 1.6 - t);
  float dust = cloud(uv * 8.0 + 2.2 * gas.rb + t).g;

  float body = smoothstep(0.28, 0.76, field.g * 0.68 + warp.r * 0.32);
  float folds = smoothstep(0.32, 0.85, gas.r + (warp.b - 0.5) * 0.48);
  float lanes = smoothstep(0.43, 0.7, dust * 0.4 + gas.b * 0.6);
  vec3 tint = mix(vec3(0.14, 0.074, 0.27), vec3(0.045, 0.16, 0.31), smoothstep(0.28, 0.7, field.r));
  vec3 glow = tint * (0.16 + folds * 0.85) + vec3(0.22, 0.13, 0.18) * folds * folds * folds;
  glow *= 0.82 * body * (1.0 - 0.72 * lanes);
  gl_FragColor = vec4(vec3(0.018, 0.022, 0.052) + glow * uIntensity, 1.0);
}
