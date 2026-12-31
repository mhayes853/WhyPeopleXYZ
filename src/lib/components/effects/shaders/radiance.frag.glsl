uniform vec2 uSize;
uniform float uTime;
uniform float uProgress;

float blindingCore(float r, float grow) {
  float reach = 0.03 + 0.6 * grow * grow;
  return exp(-r / reach) * (1.0 + 2.5 * grow);
}

// The patterns come from noise on the unit circle, so there's no seam.
float rays(vec2 dir, float r, float grow) {
  float shafts = smoothstep(0.25, 0.85, fbm(vec3(dir * 2.2, uTime * 0.3)));
  float streaks = noise(vec3(dir * 40.0, r * 3.0 - uTime * 4.0));
  streaks = pow(streaks, 3.0);
  float falloff = exp(-r / (0.15 + 1.2 * grow));
  return (shafts * 0.9 + streaks * (0.4 + shafts)) * falloff
    * (0.3 + 2.0 * grow);
}

float emberLayer(vec2 p, float r, float layer) {
  float density = 60.0 + layer * 40.0;
  vec2 polar = vec2(
    atan(p.y, p.x) / 6.2831853 * density,
    log(max(r, 0.001)) * density * 0.16 - uTime * (1.0 + layer * 0.7)
  );
  vec2 cell = floor(polar);
  vec2 inCell = fract(polar) - 0.5;
  float seed = hash(vec3(cell, 3.0 + layer));
  float lit = step(0.6, seed);
  vec2 offset = vec2(hash(vec3(cell, 7.0)), hash(vec3(cell, 11.0))) - 0.5;
  float spark = 1.0 - smoothstep(0.0, 0.16, length(inCell - offset * 0.6));
  float flicker = 0.5 + 0.5 * sin(uTime * 14.0 + seed * 40.0);
  return lit * spark * (0.4 + 0.6 * flicker);
}

float flyingEmbers(vec2 p, float r, float grow) {
  float embers = 0.0;
  for (int i = 0; i < 3; i++) embers += emberLayer(p, r, float(i));
  return embers * (smoothstep(0.02, 0.2, r) * smoothstep(0.0, 0.2, grow)
    * (1.0 - smoothstep(0.8, 1.0, grow)));
}

vec3 amberToGoldToWhite(float light) {
  return 1.0 - exp(-light * vec3(2.2, 1.25, 0.6));
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uSize) / uSize.y;
  float r = length(p);
  vec2 dir = p / max(r, 0.0001);
  float grow = uProgress * uProgress * (1.6 - 0.6 * uProgress);
  float onset = smoothstep(0.0, 0.32, uProgress);
  float wash = smoothstep(0.1, 0.85, grow) * 0.65 + grow * grow * grow * 2.0;

  float light = onset * (blindingCore(r, grow) + rays(dir, r, grow) * 0.8
    + flyingEmbers(p, r, grow) * 0.85 + wash);
  // The color isn't scaled down by alpha, so it adds light to what's behind.
  // Covering the pale daytime sky would dull it to brown.
  float alpha = clamp(1.0 - exp(-light * 1.2), 0.0, 1.0);
  gl_FragColor = vec4(amberToGoldToWhite(light), alpha);
}
