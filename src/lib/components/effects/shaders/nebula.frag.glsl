// The nebula behind every page: billowing violet and blue clouds with lanes
// of dust. hash, noise and fbm come from noise.glsl, which is prepended.

uniform vec2 uResolution;
uniform float uScale;
uniform float uTime;
// How far down the sky the canvas's top edge is, in CSS pixels. It moves
// with scrolling, slowly, for a sense of depth.
uniform float uOffset;
uniform float uIntensity;

void main() {
  // CSS pixels from the canvas's top-left, y down.
  vec2 css = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  vec2 uv = (css + vec2(uTime * 1.5, uOffset)) / 760.0;
  float t = uTime * 0.012;

  // Domain-warped noise gives the billowing, filamentary shapes.
  vec2 q = vec2(
    fbm(vec3(uv * 1.3, t)),
    fbm(vec3(uv * 1.3 + vec2(5.2, 1.3), t * 1.1))
  );
  vec2 r = vec2(
    fbm(vec3(uv * 1.3 + 3.0 * q + vec2(1.7, 9.2), t * 0.8)),
    fbm(vec3(uv * 1.3 + 3.0 * q + vec2(8.3, 2.8), t * 0.9))
  );
  float f = fbm(vec3(uv * 1.7 + 2.4 * r, t * 0.5));

  // Clouds gather in a few broad patches, leaving open dark sky between.
  float patches = smoothstep(0.26, 0.56, fbm(vec3(uv * 0.55 + vec2(3.1, 7.4), t * 0.3)));
  float clouds = smoothstep(0.4, 0.95, f) * patches;
  float cores = pow(smoothstep(0.58, 1.0, f), 2.0) * patches;
  float dust = smoothstep(0.42, 0.78, fbm(vec3(uv * 4.2 + r * 1.6, t * 0.4)));

  vec3 indigo = vec3(0.105, 0.07, 0.25);
  vec3 blue = vec3(0.05, 0.11, 0.27);
  vec3 violet = vec3(0.28, 0.14, 0.42);
  vec3 tint = mix(indigo, blue, smoothstep(0.3, 0.75, q.x));

  vec3 sky = tint * clouds * 1.0 + violet * cores * 0.35;
  // Faint lanes of dust across the brighter clouds.
  sky *= 1.0 - dust * 0.35 * clouds;
  // A faint glow so the darkest voids aren't flat.
  sky += vec3(0.006, 0.006, 0.016) * (0.6 + q.y);

  vec3 base = vec3(0.016, 0.02, 0.043);
  gl_FragColor = vec4(base + sky * uIntensity, 1.0);
}
