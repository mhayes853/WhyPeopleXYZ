float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amplitude * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    amplitude *= 0.5;
  }
  return sum;
}

const float BAKED_NOISE_CELLS = 8.0;

vec3 bakedNoise(sampler2D baked, vec2 p) {
  return texture2D(baked, p / BAKED_NOISE_CELLS).rgb;
}

// The two patterns that bend the third drift different ways, so the shapes churn
// rather than slide.
float billows(sampler2D baked, vec2 p, float t) {
  vec2 warp = bakedNoise(baked, p + vec2(t, -0.6 * t)).rg;
  return bakedNoise(baked, p + warp * 1.7 + vec2(-0.8 * t, 1.3 * t)).b;
}
