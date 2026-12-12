// A burst of golden light for moving between space and the daytime view:
// a blinding point opens in the middle of the screen, throwing out rays and
// embers, and swells until everything is white. hash, noise and fbm come
// from noise.glsl, which is prepended.

uniform vec2 uResolution;
uniform float uTime;
// How far the burst has grown, from 0 to 1, when it fills the screen.
uniform float uProgress;

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
  float r = length(p);
  vec2 dir = p / max(r, 0.0001);
  float grow = uProgress * uProgress * (1.6 - 0.6 * uProgress);
  float onset = smoothstep(0.0, 0.32, uProgress);

  // The blinding core, opening up.
  float reach = 0.03 + 0.6 * grow * grow;
  float core = exp(-r / reach) * (1.0 + 2.5 * grow);

  // Broad shafts of light, uneven around the circle, and fine streaks
  // racing outward through them. Their patterns come from noise on the
  // unit circle, so there's no seam.
  float shafts = smoothstep(0.25, 0.85, fbm(vec3(dir * 2.2, uTime * 0.3)));
  float streaks = noise(vec3(dir * 40.0, r * 3.0 - uTime * 4.0));
  streaks = pow(streaks, 3.0);
  float falloff = exp(-r / (0.15 + 1.2 * grow));
  float rays = (shafts * 0.9 + streaks * (0.4 + shafts)) * falloff
    * (0.3 + 2.0 * grow);

  // Embers flying outward: a tiny spark in some cells of a polar grid that
  // slides outward over time, each one flickering.
  float embers = 0.0;
  for (int i = 0; i < 3; i++) {
    float layer = float(i);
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
    embers += lit * spark * (0.4 + 0.6 * flicker);
  }
  embers *= smoothstep(0.02, 0.2, r) * smoothstep(0.0, 0.2, grow)
    * (1.0 - smoothstep(0.8, 1.0, grow));

  // A warm glow that floods the whole screen, and finally white.
  float wash = smoothstep(0.1, 0.85, grow) * 0.65 + grow * grow * grow * 2.0;

  float light = onset * (core + rays * 0.8 + embers * 0.85 + wash);
  // Dim light is deep amber, brighter is gold, and the brightest is white.
  vec3 color = 1.0 - exp(-light * vec3(2.2, 1.25, 0.6));
  // It adds its light to what's behind rather than covering it, so over the
  // pale daytime sky it brightens instead of dulling it to brown. (The
  // color isn't scaled down by alpha, which makes the blend partly
  // additive.)
  float alpha = clamp(1.0 - exp(-light * 1.2), 0.0, 1.0);
  gl_FragColor = vec4(color, alpha);
}
