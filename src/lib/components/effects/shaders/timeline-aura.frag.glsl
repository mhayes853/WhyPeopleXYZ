// The smoke that runs straight down the home page's timeline: the violet
// plume from crystal-smoke.frag.glsl, drawn out into a long column that
// gathers into amber smoke around the crystal of each essay. Above the
// reading line it's bright; below it's faint. Everything outside the smoke is
// transparent.
//
// At night the smoke glows, so it's drawn as light added to a dark sky. By
// day that can't show, so it's drawn as thicker smoke that the sun shines on,
// pale on the side facing the sun and deep on the other.

uniform vec2 uResolution;
// Canvas pixels per CSS pixel.
uniform float uScale;
uniform float uTime;
// How far down the timeline the canvas starts, in CSS pixels. All heights
// below are measured from the timeline's top.
uniform float uTop;
// Where the plume starts, where it ends, the reading line, and the
// timeline's bottom.
uniform vec4 uSpan;
// The column's middle, and its width, in CSS pixels.
uniform float uMiddle;
uniform float uWidth;
// How far the smoke around a crystal reaches to either side.
uniform float uReach;
// 1 by day and 0 at night.
uniform float uDay;
// The crystals near the canvas: x, y, how far down the essay's text runs,
// and 1 if the slot is in use.
const int CORES = 6;
uniform vec4 uCores[CORES];
// Two texels per row of the canvas, from the top. The first has the left and
// right of the writing on that row, as fractions of the canvas's width, and
// how much the smoke's bright middle should dim behind it. The second has
// the note's dot, if one is near: how far across it is, split over red and
// green, how far below this row in blue, and in alpha, 1 if it's a check and
// a half if not.
uniform sampler2D uRows;
// The farthest a halo reaches. Matches the constant of the same name in
// TimelineAura.svelte.
const float HALO = 21.0;
// Three patterns of fractal noise, baked by tiled-noise.frag.glsl.
uniform sampler2D uNoise;
const float CELLS = 8.0;
// The brightest the smoke gets behind writing at night, as a luminance.
const float READABLE = 0.07;
// From any bit of smoke by day, a step toward the sun, in CSS pixels. Where
// the smoke is thinner over there, this side of it catches the light.
const vec2 SUN = vec2(9.0, -15.0);

vec3 noiseAt(vec2 p) {
  return texture2D(uNoise, p / CELLS).rgb;
}

// The same churning, domain-warped noise as crystal-smoke.frag.glsl.
float billows(vec2 p, float t) {
  vec2 warp = noiseAt(p + vec2(t, -0.6 * t)).rg;
  return noiseAt(p + warp * 1.7 + vec2(-0.8 * t, 1.3 * t)).b;
}

// How bright the column is at a height: faint past the reading line, and
// gone at the timeline's ends.
float strengthAt(float y, float faint) {
  return mix(faint, 1.0, smoothstep(uSpan.z + 60.0, uSpan.z - 90.0, y)) *
    smoothstep(uSpan.x - 70.0, uSpan.x + 50.0, y) *
    smoothstep(uSpan.y + 20.0, uSpan.y - 50.0, y);
}

// All of the smoke clears before whatever follows the timeline.
float foot(float y) {
  return smoothstep(uSpan.w + 40.0, uSpan.w - 90.0, y);
}

// The smoke at night, as light and how much of the sky it hides. `behind` is
// how far this is behind some writing.
vec4 night(vec2 css, float y, float t, float behind) {
  vec3 color = vec3(0.0);
  float cover = 0.0;

  float x = css.x - uMiddle;
  if (abs(x) < uWidth * 7.0) {
    // The column barely wavers, but swells and thins along the way.
    vec3 drift = noiseAt(vec2(y / 260.0, t * 0.8));
    x += (drift.r - 0.48) * uWidth * 0.5;
    float width = uWidth * (0.7 + 0.8 * drift.g);
    // Leaning a little sideways, so the noise doesn't repeat down the page.
    vec2 p = vec2(x / uWidth * 0.8 + y * 0.0013, y / 125.0 + uTime * 0.09);
    float smoke = billows(p, t);

    float haze = exp(-pow(abs(x) / (width * 2.3), 1.5));
    float core = exp(-(x * x) / (width * width * 0.16));
    // Bright threads, where a second pattern crosses its middle.
    float ridge = noiseAt(vec2(p.x * 0.9 + smoke * 1.5, y / 170.0 + t * 1.6)).g;
    float threads = pow(
      clamp(1.0 - abs(2.0 * ridge - 0.96) * 1.2, 0.0, 1.0),
      7.0
    );
    core *= 1.0 - 0.45 * behind;
    threads *= 1.0 - 0.45 * behind;

    float plume =
      haze * (0.16 + 0.62 * smoothstep(0.28, 0.85, smoke)) * (1.0 - 0.3 * behind) +
      core * (0.25 + 0.5 * smoke) +
      threads * haze * 0.55;

    // Violet, warming to amber in places.
    float warmth = smoothstep(
      0.5,
      0.7,
      noiseAt(vec2(y / 290.0 + 7.0, t * 0.5)).b
    );
    vec3 tint = mix(
      mix(vec3(0.3, 0.1, 0.72), vec3(0.78, 0.24, 0.95), smoothstep(0.35, 0.7, smoke)),
      vec3(1.0, 0.62, 0.27),
      warmth * 0.55
    );

    float strength = strengthAt(y, 0.24);
    // It parts behind an essay's text.
    for (int i = 0; i < CORES; i++) {
      vec4 crystal = uCores[i];
      if (crystal.w < 0.5) continue;
      vec2 fromText = vec2(
        (css.x - crystal.x) / (uReach * 0.85),
        (y - crystal.y - crystal.z * 0.62) / (crystal.z * 0.42)
      );
      strength *= 1.0 - 0.85 * smoothstep(1.15, 0.6, length(fromText));
    }

    color +=
      (tint * plume +
        vec3(1.0, 0.88, 1.0) * core * (core * smoke * 0.4 + threads * 0.35)) *
      strength;
    cover += plume * strength;
  }

  // Amber smoke billowing around each crystal, violet toward its top, and
  // thin over the text below so that stays easy to read.
  for (int i = 0; i < CORES; i++) {
    vec4 crystal = uCores[i];
    if (crystal.w < 0.5) continue;
    vec2 from = vec2(css.x - crystal.x, y - crystal.y);
    float height = crystal.z * 0.62;
    vec2 e = vec2(from.x / uReach, (from.y - height * 0.9) / (height * 1.3));
    float r = length(e);
    if (r > 1.65) continue;
    float smoke = billows(from / 85.0 + crystal.y * 0.013, t);
    float cloud =
      smoothstep(1.18, 0.6, r + (0.48 - smoke) * 0.85) *
      (0.2 + 0.75 * smoothstep(0.3, 0.8, smoke));
    float text = length(
      vec2(from.x / (uReach * 0.9), (from.y - crystal.z * 0.64) / (crystal.z * 0.46))
    );
    cloud *= 1.0 - 0.8 * smoothstep(1.1, 0.45, text);
    vec3 amber = mix(
      vec3(0.5, 0.15, 0.06),
      vec3(1.0, 0.6, 0.26),
      smoothstep(0.32, 0.8, smoke)
    );
    amber = mix(amber, vec3(0.7, 0.24, 0.95), smoothstep(0.0, -0.8, e.y) * 0.8);
    float glow = exp(-dot(from, from) / 3600.0);
    float lit = mix(0.16, 0.95, smoothstep(-20.0, 140.0, uSpan.z - crystal.y + 60.0));
    color += (amber * cloud + vec3(1.0, 0.5, 0.36) * glow * 0.85) * lit;
    cover += (cloud + glow) * lit;
  }

  // Mostly added light, softened rather than clipped where it's brightest.
  vec3 light = 1.0 - exp(-color * foot(y) * 1.2);
  // Its luminance, near enough, taking the screen's gamma as 2.
  float luminance = dot(light * light, vec3(0.21, 0.72, 0.07));
  light *= mix(1.0, min(1.0, sqrt(READABLE / max(luminance, 0.001))), behind);
  return vec4(light, clamp(cover * foot(y), 0.0, 1.0) * 0.35);
}

// How thick the column is by day in `x`, and the pattern it's made of in `y`,
// at a point measured from its middle and the timeline's top.
vec2 columnAt(vec2 from, vec2 drift, float t) {
  float x = from.x + (drift.x - 0.48) * uWidth * 0.5;
  float width = uWidth * (1.5 + 1.7 * drift.y);
  float smoke = billows(
    vec2(x / 50.0 + from.y * 0.0013, from.y / 105.0 + uTime * 0.08),
    t
  );
  float body = exp(-pow(abs(x) / width, 1.8));
  return vec2(smoothstep(0.3, 0.95, body * 0.95 + (smoke - 0.5) * 1.1), smoke);
}

// The same for the smoke around a crystal, at a point measured from it.
vec2 burstAt(vec2 from, vec4 crystal, float t) {
  float height = crystal.z * 0.62;
  float r = length(
    vec2(from.x / uReach, (from.y - height * 0.9) / (height * 1.3))
  );
  float smoke = billows(from / 95.0 + crystal.y * 0.013, t);
  return vec2(smoothstep(1.12, 0.72, r + (0.48 - smoke) * 1.15), smoke);
}

// How much sun the smoke catches, from what `columnAt` or `burstAt` says of
// it and of the smoke a step toward the sun.
float sunlit(vec2 here, vec2 sunward) {
  return clamp(0.53 + (here.x - sunward.x) + (here.y - sunward.y) * 1.65, 0.0, 1.0);
}

// The smoke by day, as its color and how much of the sky it hides.
vec4 day(vec2 css, float y, float t, float behind) {
  vec3 color = vec3(0.0);
  float cover = 0.0;

  vec2 from = vec2(css.x - uMiddle, y);
  if (abs(from.x) < uWidth * 5.0) {
    vec2 drift = noiseAt(vec2(y / 260.0, t * 0.8)).rg;
    vec2 here = columnAt(from, drift, t);
    float lit = sunlit(here, columnAt(from + SUN, drift, t));
    // Behind writing its shadows lift, so the letters stand out but the
    // smoke still billows.
    lit = mix(lit, 0.45 + 0.55 * lit, behind);
    color = mix(vec3(0.44, 0.27, 0.83), vec3(0.72, 0.49, 0.98), smoothstep(0.1, 0.6, lit));
    color = mix(color, vec3(0.97, 0.86, 1.0), smoothstep(0.62, 1.0, lit) * 0.85);
    color = mix(color, vec3(0.9, 0.82, 1.0), behind * 0.35);
    cover = here.x * (0.86 - 0.08 * behind) * strengthAt(y, 0.48);
  }

  // Around each crystal the smoke turns from violet at the top to amber at
  // the bottom, and is pale behind the text.
  for (int i = 0; i < CORES; i++) {
    vec4 crystal = uCores[i];
    if (crystal.w < 0.5) continue;
    vec2 from = vec2(css.x - crystal.x, y - crystal.y);
    float height = crystal.z * 0.62;
    if (abs(from.x) > uReach * 1.75 || abs(from.y - height * 0.9) > height * 2.3) {
      continue;
    }
    vec2 here = burstAt(from, crystal, t);
    float lit = sunlit(here, burstAt(from + SUN * 1.3, crystal, t));
    // Its edge follows the billows, so it doesn't show as a shape.
    float text = smoothstep(
      1.2,
      0.55,
      length(
        vec2(from.x / (uReach * 0.85), (from.y - crystal.z * 0.6) / (crystal.z * 0.46))
      ) + (0.48 - here.y) * 1.2
    );
    text = max(text, behind * 0.6);
    lit = mix(lit, 0.5 + 0.5 * lit, text);
    float down = smoothstep(0.0, 1.4, from.y / height);
    vec3 shade = mix(vec3(0.47, 0.22, 0.8), vec3(0.86, 0.4, 0.24), down);
    vec3 bright = mix(vec3(0.8, 0.48, 0.99), vec3(1.0, 0.66, 0.3), down);
    vec3 tint = mix(shade, bright, smoothstep(0.08, 0.55, lit));
    tint = mix(tint, vec3(1.0, 0.93, 0.86), smoothstep(0.6, 1.0, lit) * 0.8);
    tint = mix(tint, mix(vec3(0.97, 0.9, 1.0), vec3(1.0, 0.93, 0.86), down), text * 0.55);
    float glow = exp(-dot(from, from) / 3000.0);
    tint = mix(tint, vec3(1.0, 0.45, 0.5), glow * 0.7);
    float over = max(here.x * mix(0.9, 0.78, text), glow * 0.8) *
      mix(0.3, 1.0, smoothstep(-20.0, 140.0, uSpan.z - crystal.y + 60.0));

    // Laid over the column, which parts behind the text.
    cover *= 1.0 - 0.9 * text * step(length(from / vec2(uReach, height * 2.3)), 1.0);
    float under = cover * (1.0 - over);
    cover = over + under;
    color = mix(color, tint, over / max(cover, 0.001));
  }
  return vec4(color, cover * foot(y));
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  float y = css.y + uTop;
  float t = uTime * 0.05;

  // How far this is behind some writing.
  float row = css.y * uScale / uResolution.y;
  vec3 writing = texture2D(uRows, vec2(0.25, row)).rgb;
  vec2 sides = writing.rg * uResolution.x / uScale;
  float behind = writing.b *
    smoothstep(sides.x - 60.0, sides.x - 5.0, css.x) *
    smoothstep(sides.y + 60.0, sides.y + 5.0, css.x);

  // The halo around a note's dot, once it's above the reading line.
  vec4 mark = texture2D(uRows, vec2(0.75, row));
  float halo = 0.0;
  vec3 haloNight = vec3(0.84, 0.7, 1.0);
  vec3 haloDay = vec3(0.49, 0.27, 0.92);
  if (mark.a > 0.25) {
    float dotX = (mark.r * 256.0 + mark.g) / 257.0 * uResolution.x / uScale;
    float dotY = (mark.b * 2.0 - 1.0) * HALO;
    float reach = 13.0;
    // Darker at night and paler by day, for a check to show against.
    if (mark.a > 0.75) {
      reach = HALO;
      haloNight = vec3(0.5, 0.2, 1.0);
      haloDay = vec3(0.7, 0.48, 1.0);
    }
    float near = max(0.0, 1.0 - length(vec2(css.x - dotX, dotY)) / reach);
    halo = near * near * smoothstep(uSpan.z + 10.0, uSpan.z - 50.0, y);
  }

  // The canvas blends as premultiplied color.
  if (uDay > 0.5) {
    vec4 smoke = day(css, y, t, behind);
    float glow = min(halo * 1.1, 0.75);
    gl_FragColor =
      vec4(smoke.rgb * smoke.a, smoke.a) * (1.0 - glow) +
      vec4(haloDay * glow, glow);
  } else {
    vec4 smoke = night(css, y, t, behind);
    smoke.rgb += (1.0 - smoke.rgb) * haloNight * min(halo * 1.5, 1.0);
    gl_FragColor = vec4(smoke.rgb, max(smoke.a, halo));
  }
}
