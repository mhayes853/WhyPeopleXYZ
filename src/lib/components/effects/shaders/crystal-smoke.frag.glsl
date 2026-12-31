uniform vec2 uSize;
uniform float uPixelRatio;
uniform float uTime;
uniform vec2 uCrystalCenter;
uniform float uCrystalHeight;
uniform sampler2D uNoise;

// Two copies drift half a cycle apart, and each fades out as it jumps back to
// the start, so the smoke streams steadily without stretching.
float streaming(vec2 p, vec2 flowPerCycle, float t, float cyclesPerSecond) {
  float phase = t * cyclesPerSecond;
  float a = fract(phase);
  float b = fract(phase + 0.5);
  float first = billows(uNoise, p - flowPerCycle * a, t * 0.07);
  float second = billows(uNoise, p - flowPerCycle * b + vec2(3.7, 1.9), t * 0.07);
  return mix(first, second, abs(a * 2.0 - 1.0));
}

vec3 sky(vec2 p) {
  return mix(
    vec3(0.075, 0.05, 0.17),
    vec3(0.014, 0.016, 0.045),
    smoothstep(0.15, 1.5, length(p * vec2(0.8, 1.0)))
  );
}

vec3 violetPlume(vec2 fromCrystalTop) {
  vec2 v = fromCrystalTop;
  float rise = max(v.y, 0.0);
  float width = 0.3 + rise * 0.85;
  float shape =
    exp(-(v.x * v.x) / (width * width)) *
    smoothstep(-0.35, 0.05, v.y) *
    exp(-rise * 0.55);
  float smoke = streaming(v * vec2(2.4, 1.8), vec2(v.x * 0.8, 1.1), uTime, 0.11);
  float plume = shape * smoothstep(0.22, 0.72, smoke);
  vec3 violet = mix(
    vec3(0.26, 0.06, 0.5),
    vec3(0.78, 0.16, 0.95),
    smoothstep(0.15, 0.85, plume)
  );
  return violet * plume * 1.6;
}

vec3 violetHaze(vec2 p) {
  return vec3(0.24, 0.05, 0.38) *
    exp(-(p.x * p.x) / 0.3 - pow(max(p.y - 0.1, 0.0), 2.0) / 0.9) *
    smoothstep(-0.2, 0.3, p.y) * 0.55;
}

vec3 amberSmoke(vec2 fromCrystalMiddle) {
  vec2 a = fromCrystalMiddle;
  float distance = length(a);
  vec2 outward = a / max(distance, 0.001);
  float shape =
    exp(-(distance * distance) / 0.75) *
    (0.45 + 0.55 * smoothstep(0.4, -0.5, a.y));
  float smoke = streaming(a * 2.0, outward * 0.9, uTime + 23.0, 0.08);
  float cloud = shape * smoothstep(0.2, 0.75, smoke);
  vec3 amber = mix(
    vec3(0.45, 0.15, 0.03),
    vec3(1.0, 0.66, 0.28),
    smoothstep(0.2, 0.85, cloud)
  );
  return amber * cloud * 1.6;
}

vec3 glow(vec3 color, vec2 from, float squaredReach) {
  return color * exp(-dot(from, from) / squaredReach);
}

vec3 softenHighlights(vec3 color) {
  return 1.0 - exp(-color * 1.35);
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uPixelRatio;
  vec2 inCrystalHeights = (css - uCrystalCenter) / uCrystalHeight * vec2(1.0, -1.0);
  vec2 fromCrystalTop = inCrystalHeights - vec2(0.0, 0.28);
  vec2 fromCrystalMiddle = inCrystalHeights - vec2(0.0, -0.1);

  vec3 color = sky(inCrystalHeights);
  color += violetPlume(fromCrystalTop);
  color += violetHaze(inCrystalHeights);
  color += glow(vec3(0.5, 0.08, 0.7), fromCrystalTop, 0.12) * 0.7;
  color += amberSmoke(fromCrystalMiddle);
  color += glow(vec3(0.95, 0.46, 0.14), fromCrystalMiddle, 0.22) * 0.75;
  gl_FragColor = vec4(softenHighlights(color), 1.0);
}
