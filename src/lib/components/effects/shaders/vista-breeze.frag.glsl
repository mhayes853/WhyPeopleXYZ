uniform vec2 uSize;
uniform float uTime;

// The view's lookups blend across a texel past each edge.
bool nothingGrowsAt(vec2 p, float rail, float lawn) {
  bool besideTree = p.y < 566.0 && p.x > 109.0 && p.x < 1266.0;
  bool betweenRailAndLawn = p.y >= rail - 5.0 && p.y <= lawn + 7.0;
  return p.y < 291.0 || besideTree || betweenRailAndLawn;
}

vec2 leftBranchWeightAndRim(vec2 p) {
  float reach = mix(28.0, 72.0, smoothstep(510.0, 530.0, p.y));
  return vec2(0.55 + 1.05 * smoothstep(0.0, reach, p.x), 1.0);
}

vec2 treeWeightAndRim(vec2 p, float rail) {
  float tree = smoothstep(1270.0, 1310.0, p.x) * (1.0 - smoothstep(472.0, 671.0, p.y));
  float trunk = (1.0 - smoothstep(6.0, 37.0, abs(p.x - 1479.0)))
    * smoothstep(422.0, 520.0, p.y);
  float tips = smoothstep(5.0, 72.0, rail - p.y) * (1.0 - trunk);
  float crown = 1.0 - smoothstep(314.0, 480.0, p.y);
  return vec2(
    tips * (0.46 + tree * (0.72 + 0.45 * crown)),
    tree * (1.0 - smoothstep(510.0, 550.0, p.y))
  );
}

struct Wind {
  float gust;
  float sway;
  float flutter;
  float glint;
};

Wind windAt(vec2 p, float t) {
  float x = p.x, y = p.y;
  float phase = 1.03 * t - 0.0048 * x + 0.0018 * (y - 820.0)
    + 0.37 * sin(0.022 * y + 0.008 * x - 0.73 * t);
  float wave = 0.5 + 0.5 * sin(phase);
  float gust = 0.12 + 0.88 * wave * wave * wave;
  float sway = sin(0.036 * x - 0.026 * y - 2.43 * t
    + 0.86 * sin(0.019 * x + 0.024 * y - t));
  float flutter = sin(0.166 * x + 0.086 * y - 4.5 * t
    + 1.7 * sin(0.045 * x + 0.08 * y - 1.75 * t));
  float glint = sin(0.38 * x - 0.21 * y + 3.1 * t + sin(0.09 * y + 0.064 * x + 2.7 * t));
  return Wind(gust, sway, flutter, glint);
}

vec3 grassBendAndLight(vec2 p, float t, Wind wind) {
  float x = p.x, y = p.y;
  float ripple = 0.62 * sin(0.021 * x + 0.063 * y - 2.8 * t + 0.8 * wind.sway
    + 1.65 * sin(0.052 * y - 0.012 * x + 0.91 * t)
    + 0.8 * sin(0.042 * x + 0.011 * y - 1.36 * t))
    + 0.38 * cos(0.056 * x - 0.163 * y - 3.4 * t + 0.65 * wind.flutter + 1.2 * wind.sway);
  vec2 bend = wind.gust
    * vec2(0.47 + 0.32 * ripple + 0.24 * wind.flutter, 0.14 * wind.flutter);
  float light = wind.gust * (0.046 + 0.065 * ripple + 0.026 * wind.flutter)
    + (0.28 + 0.72 * wind.gust)
    * (0.029 * wind.flutter + 0.035 * wind.glint + 0.035 * ripple);
  return vec3(bend * LAWN_BEND_SCALE, light);
}

vec3 leafBendAndLight(vec2 p, float t, Wind wind, bool onLeftBranches) {
  float branch = 0.67 * sin(0.013 * p.x + 0.021 * p.y - 1.84 * t)
    + 0.32 * cos(0.041 * p.y + 0.018 * p.x - 1.6 * t);
  vec2 bend = wind.gust * vec2(2.61 + 0.83 * wind.sway + 0.36 * wind.flutter,
    0.38 + 0.58 * wind.sway + 0.34 * wind.flutter)
    + branch * vec2(0.32 + 0.68 * wind.gust, 0.18);
  if (onLeftBranches) bend.y += 0.85 * branch + 0.55 * wind.gust * wind.sway;
  float light = 0.038 * wind.gust + (0.33 + 0.67 * wind.gust)
    * (0.098 * wind.flutter + 0.089 * wind.glint + 0.048 * wind.sway);
  return vec3(bend, light);
}

void main() {
  vec2 p = gl_FragCoord.xy / uSize * PHOTO_SIZE;
  float rail = max(680.0, 774.0 - 0.067 * p.x);
  float lawn = max(774.0, 900.0 - 0.087 * p.x);
  gl_FragColor = vec4(vec3(STILL), 0.0);
  if (nothingGrowsAt(p, rail, lawn)) return;

  bool onGrass = p.y > lawn;
  bool onLeftBranches = p.x < 105.0 && p.y > 470.0 && p.y < 685.0;
  vec2 weightAndRim = onGrass ? vec2(smoothstep(7.0, 34.0, p.y - lawn), 0.0)
    : onLeftBranches ? leftBranchWeightAndRim(p)
    : treeWeightAndRim(p, rail);
  float weight = weightAndRim.x;
  float againstSkyOrCity = weightAndRim.y;

  float t = uTime - 60.0 + 1.9;
  Wind wind = windAt(p, t);
  vec3 bendAndLight = onGrass
    ? grassBendAndLight(p, t, wind)
    : leafBendAndLight(p, t, wind, onLeftBranches);
  gl_FragColor = vec4(
    STILL + weight * bendAndLight / vec3(MAX_BEND, MAX_BEND, MAX_LIGHT_CHANGE),
    0.5 + 0.5 * againstSkyOrCity
  );
}
