uniform sampler2D uNoise;
uniform vec2 uSize;
uniform float uPixelRatio;
uniform float uTime;
uniform float uOffset;
uniform float uIntensity;

const float DUST_LANE_SLOPE = 0.38;

void main() {
  vec2 css = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uPixelRatio;
  vec2 uv = (css + vec2(uTime * 1.5, uOffset)) / 760.0;
  uv.y += uv.x * DUST_LANE_SLOPE;
  float t = uTime * 0.004;
  vec3 field = bakedNoise(uNoise, uv * 1.2 + vec2(2.7, 1.3));
  vec3 warp = bakedNoise(uNoise, uv * 2.1 + 1.7 * field.rg + vec2(0.0, t));
  vec3 gas = bakedNoise(uNoise, uv * vec2(2.7, 4.8) + warp.gb * 1.6 - t);
  float dust = bakedNoise(uNoise, uv * 8.0 + 2.2 * gas.rb + t).g;

  float body = smoothstep(0.28, 0.76, field.g * 0.68 + warp.r * 0.32);
  float folds = smoothstep(0.32, 0.85, gas.r + (warp.b - 0.5) * 0.48);
  float lanes = smoothstep(0.43, 0.7, dust * 0.4 + gas.b * 0.6);
  vec3 violet = vec3(0.14, 0.074, 0.27);
  vec3 blue = vec3(0.045, 0.16, 0.31);
  vec3 tint = mix(violet, blue, smoothstep(0.28, 0.7, field.r));
  vec3 glow = tint * (0.16 + folds * 0.85) + vec3(0.22, 0.13, 0.18) * folds * folds * folds;
  glow *= 0.82 * body * (1.0 - 0.72 * lanes);
  vec3 deepSpace = vec3(0.018, 0.022, 0.052);
  gl_FragColor = vec4(deepSpace + glow * uIntensity, 1.0);
}
