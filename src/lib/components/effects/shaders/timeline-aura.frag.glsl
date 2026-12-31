uniform vec2 uSize;
uniform float uPixelRatio;
uniform float uTime;
uniform float uCanvasTop;
uniform float uPlumeStart;
uniform float uPlumeEnd;
uniform float uReadingLine;
uniform float uTimelineBottom;
uniform float uColumnMiddle;
uniform float uColumnWidth;
uniform float uBurstReach;
uniform float uDay;
uniform vec4 uCrystals[MAX_CRYSTALS];
uniform sampler2D uRows;
uniform sampler2D uNoise;

const float MAX_LUMINANCE_BEHIND_WRITING = 0.07;
const vec2 STEP_TOWARD_SUN = vec2(9.0, -15.0);
// Keeps the noise from repeating down the page.
const float LEAN = 0.0013;

struct Crystal {
  vec2 center;
  float toEntryEnd;
  float smokeHeight;
  bool present;
};

struct Smoke {
  float thickness;
  float pattern;
};

Crystal crystalFrom(vec4 slot) {
  return Crystal(slot.xy, slot.z, slot.z * 0.62, slot.w > 0.5);
}

float columnStrength(float y, float belowReadingLine) {
  return mix(
      belowReadingLine,
      1.0,
      smoothstep(uReadingLine + 60.0, uReadingLine - 90.0, y)
    ) *
    smoothstep(uPlumeStart - 70.0, uPlumeStart + 50.0, y) *
    smoothstep(uPlumeEnd + 20.0, uPlumeEnd - 50.0, y);
}

float burstStrength(Crystal crystal, float belowReadingLine, float aboveReadingLine) {
  return mix(
    belowReadingLine,
    aboveReadingLine,
    smoothstep(-20.0, 140.0, uReadingLine - crystal.center.y + 60.0)
  );
}

float clearBeforeTimelineBottom(float y) {
  return smoothstep(uTimelineBottom + 40.0, uTimelineBottom - 90.0, y);
}

float partingBehindEntries(vec2 at) {
  float strength = 1.0;
  for (int i = 0; i < MAX_CRYSTALS; i++) {
    Crystal crystal = crystalFrom(uCrystals[i]);
    if (!crystal.present) continue;
    vec2 fromText = vec2(
      (at.x - crystal.center.x) / (uBurstReach * 0.85),
      (at.y - crystal.center.y - crystal.smokeHeight) / (crystal.toEntryEnd * 0.42)
    );
    strength *= 1.0 - 0.85 * smoothstep(1.15, 0.6, length(fromText));
  }
  return strength;
}

void addNightColumn(
  inout vec3 color, inout float cover, vec2 at, float t, float behindWriting
) {
  float x = at.x - uColumnMiddle;
  if (abs(x) >= uColumnWidth * 7.0) return;
  vec3 drift = bakedNoise(uNoise, vec2(at.y / 260.0, t * 0.8));
  x += (drift.r - 0.48) * uColumnWidth * 0.5;
  float width = uColumnWidth * (0.7 + 0.8 * drift.g);
  vec2 p = vec2(x / uColumnWidth * 0.8 + at.y * LEAN, at.y / 125.0 + uTime * 0.09);
  float smoke = billows(uNoise, p, t);

  float haze = exp(-pow(abs(x) / (width * 2.3), 1.5));
  float core = exp(-(x * x) / (width * width * 0.16));
  float ridge = bakedNoise(
    uNoise,
    vec2(p.x * 0.9 + smoke * 1.5, at.y / 170.0 + t * 1.6)
  ).g;
  float brightThreads = pow(
    clamp(1.0 - abs(2.0 * ridge - 0.96) * 1.2, 0.0, 1.0),
    7.0
  );
  core *= 1.0 - 0.45 * behindWriting;
  brightThreads *= 1.0 - 0.45 * behindWriting;
  float plume =
    haze * (0.16 + 0.62 * smoothstep(0.28, 0.85, smoke)) * (1.0 - 0.3 * behindWriting) +
    core * (0.25 + 0.5 * smoke) +
    brightThreads * haze * 0.55;

  float warmth = smoothstep(
    0.5,
    0.7,
    bakedNoise(uNoise, vec2(at.y / 290.0 + 7.0, t * 0.5)).b
  );
  vec3 violet = mix(
    vec3(0.3, 0.1, 0.72),
    vec3(0.78, 0.24, 0.95),
    smoothstep(0.35, 0.7, smoke)
  );
  vec3 amber = vec3(1.0, 0.62, 0.27);
  vec3 tint = mix(violet, amber, warmth * 0.55);

  float strength = columnStrength(at.y, 0.24) * partingBehindEntries(at);
  color +=
    (tint * plume +
      vec3(1.0, 0.88, 1.0) * core * (core * smoke * 0.4 + brightThreads * 0.35)) *
    strength;
  cover += plume * strength;
}

void addNightBurst(
  inout vec3 color, inout float cover, vec2 at, Crystal crystal, float t
) {
  vec2 from = at - crystal.center;
  float height = crystal.smokeHeight;
  vec2 inEllipse = vec2(from.x / uBurstReach, (from.y - height * 0.9) / (height * 1.3));
  float r = length(inEllipse);
  if (r > 1.65) return;
  float smoke = billows(uNoise, from / 85.0 + crystal.center.y * 0.013, t);
  float cloud =
    smoothstep(1.18, 0.6, r + (0.48 - smoke) * 0.85) *
    (0.2 + 0.75 * smoothstep(0.3, 0.8, smoke));
  float fromText = length(vec2(
    from.x / (uBurstReach * 0.9),
    (from.y - crystal.toEntryEnd * 0.64) / (crystal.toEntryEnd * 0.46)
  ));
  cloud *= 1.0 - 0.8 * smoothstep(1.1, 0.45, fromText);
  vec3 amber = mix(
    vec3(0.5, 0.15, 0.06),
    vec3(1.0, 0.6, 0.26),
    smoothstep(0.32, 0.8, smoke)
  );
  vec3 violet = vec3(0.7, 0.24, 0.95);
  vec3 tint = mix(amber, violet, smoothstep(0.0, -0.8, inEllipse.y) * 0.8);
  float glow = exp(-dot(from, from) / 3600.0);
  float strength = burstStrength(crystal, 0.16, 0.95);
  color += (tint * cloud + vec3(1.0, 0.5, 0.36) * glow * 0.85) * strength;
  cover += (cloud + glow) * strength;
}

vec3 dimToReadable(vec3 light, float behindWriting) {
  vec3 linear = light * light;
  float luminance = dot(linear, vec3(0.21, 0.72, 0.07));
  float readable = min(1.0, sqrt(MAX_LUMINANCE_BEHIND_WRITING / max(luminance, 0.001)));
  return light * mix(1.0, readable, behindWriting);
}

vec4 nightSmoke(vec2 at, float t, float behindWriting) {
  vec3 color = vec3(0.0);
  float cover = 0.0;
  addNightColumn(color, cover, at, t, behindWriting);
  for (int i = 0; i < MAX_CRYSTALS; i++) {
    Crystal crystal = crystalFrom(uCrystals[i]);
    if (crystal.present) addNightBurst(color, cover, at, crystal, t);
  }
  float clearing = clearBeforeTimelineBottom(at.y);
  vec3 light = 1.0 - exp(-color * clearing * 1.2);
  return vec4(
    dimToReadable(light, behindWriting),
    clamp(cover * clearing, 0.0, 1.0) * 0.35
  );
}

Smoke columnAt(vec2 from, vec2 drift, float t) {
  float x = from.x + (drift.x - 0.48) * uColumnWidth * 0.5;
  float width = uColumnWidth * (1.5 + 1.7 * drift.y);
  float pattern = billows(
    uNoise,
    vec2(x / 50.0 + from.y * LEAN, from.y / 105.0 + uTime * 0.08),
    t
  );
  float body = exp(-pow(abs(x) / width, 1.8));
  return Smoke(smoothstep(0.3, 0.95, body * 0.95 + (pattern - 0.5) * 1.1), pattern);
}

Smoke burstAt(vec2 from, Crystal crystal, float t) {
  float height = crystal.smokeHeight;
  float r = length(
    vec2(from.x / uBurstReach, (from.y - height * 0.9) / (height * 1.3))
  );
  float pattern = billows(uNoise, from / 95.0 + crystal.center.y * 0.013, t);
  return Smoke(smoothstep(1.12, 0.72, r + (0.48 - pattern) * 1.15), pattern);
}

float sunlit(Smoke here, Smoke sunward) {
  return clamp(
    0.53 + (here.thickness - sunward.thickness) + (here.pattern - sunward.pattern) * 1.65,
    0.0,
    1.0
  );
}

vec4 dayColumn(vec2 at, float t, float behindWriting) {
  vec2 from = vec2(at.x - uColumnMiddle, at.y);
  if (abs(from.x) >= uColumnWidth * 5.0) return vec4(0.0);
  vec2 drift = bakedNoise(uNoise, vec2(at.y / 260.0, t * 0.8)).rg;
  Smoke here = columnAt(from, drift, t);
  float lit = sunlit(here, columnAt(from + STEP_TOWARD_SUN, drift, t));
  // Lifting the shadows makes the letters stand out, and the smoke still
  // billows.
  lit = mix(lit, 0.45 + 0.55 * lit, behindWriting);
  vec3 color = mix(
    vec3(0.44, 0.27, 0.83),
    vec3(0.72, 0.49, 0.98),
    smoothstep(0.1, 0.6, lit)
  );
  color = mix(color, vec3(0.97, 0.86, 1.0), smoothstep(0.62, 1.0, lit) * 0.85);
  color = mix(color, vec3(0.9, 0.82, 1.0), behindWriting * 0.35);
  float cover =
    here.thickness * (0.86 - 0.08 * behindWriting) * columnStrength(at.y, 0.48);
  return vec4(color, cover);
}

vec4 layDayBurstOver(
  vec4 column, vec2 at, Crystal crystal, float t, float behindWriting
) {
  vec2 from = at - crystal.center;
  float height = crystal.smokeHeight;
  if (abs(from.x) > uBurstReach * 1.75 || abs(from.y - height * 0.9) > height * 2.3) {
    return column;
  }
  Smoke here = burstAt(from, crystal, t);
  float lit = sunlit(here, burstAt(from + STEP_TOWARD_SUN * 1.3, crystal, t));
  float fromText = length(vec2(
    from.x / (uBurstReach * 0.85),
    (from.y - crystal.toEntryEnd * 0.6) / (crystal.toEntryEnd * 0.46)
  ));
  // Following the billows keeps the pale part from showing as a shape.
  float behindText = smoothstep(1.2, 0.55, fromText + (0.48 - here.pattern) * 1.2);
  behindText = max(behindText, behindWriting * 0.6);
  lit = mix(lit, 0.5 + 0.5 * lit, behindText);

  float violetToAmber = smoothstep(0.0, 1.4, from.y / height);
  vec3 shade = mix(vec3(0.47, 0.22, 0.8), vec3(0.86, 0.4, 0.24), violetToAmber);
  vec3 bright = mix(vec3(0.8, 0.48, 0.99), vec3(1.0, 0.66, 0.3), violetToAmber);
  vec3 pale = mix(vec3(0.97, 0.9, 1.0), vec3(1.0, 0.93, 0.86), violetToAmber);
  vec3 tint = mix(shade, bright, smoothstep(0.08, 0.55, lit));
  tint = mix(tint, vec3(1.0, 0.93, 0.86), smoothstep(0.6, 1.0, lit) * 0.8);
  tint = mix(tint, pale, behindText * 0.55);
  float glow = exp(-dot(from, from) / 3000.0);
  tint = mix(tint, vec3(1.0, 0.45, 0.5), glow * 0.7);

  float over = max(here.thickness * mix(0.9, 0.78, behindText), glow * 0.8) *
    burstStrength(crystal, 0.3, 1.0);
  float inReach = step(length(from / vec2(uBurstReach, height * 2.3)), 1.0);
  float under = column.a * (1.0 - 0.9 * behindText * inReach) * (1.0 - over);
  float cover = over + under;
  return vec4(mix(column.rgb, tint, over / max(cover, 0.001)), cover);
}

vec4 daySmoke(vec2 at, float t, float behindWriting) {
  vec4 smoke = dayColumn(at, t, behindWriting);
  for (int i = 0; i < MAX_CRYSTALS; i++) {
    Crystal crystal = crystalFrom(uCrystals[i]);
    if (crystal.present) smoke = layDayBurstOver(smoke, at, crystal, t, behindWriting);
  }
  smoke.a *= clearBeforeTimelineBottom(at.y);
  return smoke;
}

float howFarBehindWriting(float x, float row) {
  vec3 writing = texture2D(uRows, vec2(0.25, row)).rgb;
  vec2 sides = writing.rg * uSize.x / uPixelRatio;
  return writing.b *
    smoothstep(sides.x - 60.0, sides.x - 5.0, x) *
    smoothstep(sides.y + 60.0, sides.y + 5.0, x);
}

float haloAround(vec4 noteDot, vec2 at, float reach) {
  float dotX = (noteDot.r * 256.0 + noteDot.g) / 257.0 * uSize.x / uPixelRatio;
  float belowDot = (noteDot.b * 2.0 - 1.0) * HALO_REACH;
  float near = max(0.0, 1.0 - length(vec2(at.x - dotX, belowDot)) / reach);
  return near * near * smoothstep(uReadingLine + 10.0, uReadingLine - 50.0, at.y);
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uPixelRatio;
  vec2 at = vec2(css.x, css.y + uCanvasTop);
  float t = uTime * 0.05;
  float row = css.y * uPixelRatio / uSize.y;
  float behindWriting = howFarBehindWriting(css.x, row);

  vec4 noteDot = texture2D(uRows, vec2(0.75, row));
  bool hasDot = noteDot.a > 0.25;
  bool isCheck = noteDot.a > 0.75;
  float halo = hasDot ? haloAround(noteDot, at, isCheck ? HALO_REACH : 13.0) : 0.0;

  // A check needs a darker halo at night and a paler one by day to show against.
  if (uDay > 0.5) {
    vec3 haloColor = isCheck ? vec3(0.7, 0.48, 1.0) : vec3(0.49, 0.27, 0.92);
    vec4 smoke = daySmoke(at, t, behindWriting);
    float glow = min(halo * 1.1, 0.75);
    gl_FragColor =
      vec4(smoke.rgb * smoke.a, smoke.a) * (1.0 - glow) +
      vec4(haloColor * glow, glow);
  } else {
    vec3 haloColor = isCheck ? vec3(0.5, 0.2, 1.0) : vec3(0.84, 0.7, 1.0);
    vec4 smoke = nightSmoke(at, t, behindWriting);
    smoke.rgb += (1.0 - smoke.rgb) * haloColor * min(halo * 1.5, 1.0);
    gl_FragColor = vec4(smoke.rgb, max(smoke.a, halo));
  }
}
