uniform vec2 uSize;

float tiledNoise(vec2 x, float period, float seed) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 j = mod(i + 1.0, period);
  i = mod(i, period);
  return mix(
    mix(hash(vec3(i, seed)), hash(vec3(j.x, i.y, seed)), f.x),
    mix(hash(vec3(i.x, j.y, seed)), hash(vec3(j, seed)), f.x),
    f.y
  );
}

float tiledFbm(vec2 uv, float seed) {
  float sum = 0.0;
  float amplitude = 0.5;
  float period = BAKED_NOISE_CELLS;
  for (int i = 0; i < 5; i++) {
    sum += amplitude * tiledNoise(uv * period, period, seed + float(i) * 7.0);
    period *= 2.0;
    amplitude *= 0.5;
  }
  return sum;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  gl_FragColor = vec4(
    tiledFbm(uv, 1.0),
    tiledFbm(uv, 41.0),
    tiledFbm(uv, 83.0),
    1.0
  );
}
