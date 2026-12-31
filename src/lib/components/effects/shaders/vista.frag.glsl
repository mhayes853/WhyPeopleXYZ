uniform sampler2D uView;
uniform sampler2D uOverlook;
uniform sampler2D uBreeze;
uniform float uWind;
uniform vec2 uSize;
uniform float uTowerX;
uniform float uTime;
uniform float uCloudTime;
uniform float uTravel;
uniform float uZoom;
uniform float uNeedleScale;
uniform float uHorizon;
uniform float uVisibleFraction;
uniform float uPlanet;

const float PHOTO_ASPECT = 1.6;
const float OVERSCAN = 1.08;
const float SKYLINE_TOP = 0.035;
const float TREE_TOP = 0.297;
const float LAWN_TOP = 0.782;
const float CLOUD_CYCLE_SECONDS = 48.0;

vec3 daylightPlanet(vec2 p, float aspect) {
  float radius = min(0.32, aspect * 0.36);
  vec2 center = vec2(0.35 * aspect, 0.385 - radius + 0.01734 * uTravel);
  vec2 q = (p - center) / radius;
  float d2 = dot(q, q);
  float softEdge = 2.0 / (radius * uSize.y);
  if (d2 >= 1.0 + softEdge || p.y <= SKYLINE_TOP) return vec3(0.0);
  vec3 normal = vec3(q, sqrt(max(0.0, 1.0 - d2)));
  float sun = max(0.0, dot(normal, vec3(-0.68, 0.65, 0.34)));
  float clearAir = smoothstep(SKYLINE_TOP, 0.31, p.y);
  float mask = 1.0 - smoothstep(1.0 - softEdge, 1.0 + softEdge, d2);
  // The same face as at night to begin with.
  vec3 surface = planetColor(normal, 250.0 + (uTime - 60.0) * 0.16);
  vec3 reflected = surface * sqrt(sun)
    + vec3(0.32, 0.42, 0.6) * sun * pow(1.0 - normal.z, 3.0);
  return reflected * vec3(0.59, 0.51, 0.29) * clearAir * mask;
}

// Fading between two overlapping stretches of the clouds' journey lets the wind
// keep blowing across a finite picture.
vec3 driftingClouds(vec2 uv) {
  float phase = fract(uCloudTime / CLOUD_CYCLE_SECONDS);
  float wind = 0.095 * (1.0 - smoothstep(0.16, 0.43, uv.y));
  float treeEdge = mix(1.0, 0.81, smoothstep(0.16, 0.30, uv.y));
  wind *= smoothstep(0.0, 0.15, uv.x)
    * (1.0 - smoothstep(treeEdge - 0.15, treeEdge, uv.x));
  vec2 a = uv - vec2(phase * wind, 0.0);
  vec2 b = uv + vec2((1.0 - phase) * wind, 0.0);
  return mix(
    texture2D(uView, a).rgb,
    texture2D(uView, b).rgb,
    smoothstep(0.0, 1.0, phase)
  );
}

float greenness(vec3 color) {
  return smoothstep(0.02, 0.22, color.g - color.b);
}

// Looking at both ends of the motion lets leaves cover and uncover the sky on
// the right and the blue buildings on the left.
float backgroundAt(vec2 uv, vec3 before, vec3 after) {
  return uv.x < 0.5
    ? 1.0 - smoothstep(0.0, 0.04, max(before.g - before.b, after.g - after.b))
    : smoothstep(0.42, 0.75, min(before.b, after.b));
}

float bendGreenery(inout vec2 uv) {
  vec4 wind = texture2D(uBreeze, uv);
  if (wind.a == 0.0) return 0.0;
  // The photograph before it's relit, since a sunset tints the city too.
  vec3 color = texture2D(uOverlook, uv).rgb;
  float green = greenness(color);
  float rim = 2.0 * wind.a - 1.0;
  vec3 bendAndLight = uWind * max(rim, green) * (wind.rgb - STILL)
    * vec3(MAX_BEND / PHOTO_SIZE, MAX_LIGHT_CHANGE);
  vec2 bend = bendAndLight.xy;
  float light = bendAndLight.z;
  if (uv.y > LAWN_TOP) {
    uv -= bend / LAWN_BEND_SCALE;
    return light * (0.32 + 0.68 * smoothstep(0.28, 0.75, color.g));
  }
  vec2 moved = uv - bend;
  if (rim > 0.0) {
    vec3 leaf = texture2D(uOverlook, moved).rgb;
    moved = mix(moved, uv, backgroundAt(uv, color, leaf));
    green = greenness(leaf);
    color = leaf;
  }
  uv = moved;
  return light * (green * smoothstep(0.15, 0.55, color.g));
}

vec2 photoPosition(float screenX, float aboveHorizon, float aspect) {
  float span = min(1.0, aspect / (PHOTO_ASPECT * OVERSCAN));
  float mast = 0.5 + (uTowerX - 0.5) / uNeedleScale;
  // Keeps the same patch of open water behind the mast wherever it stands.
  float left = clamp(0.55 - mast * span, 0.0, 1.0 - span);
  return vec2(left + 0.5 * span, 0.5)
    + vec2((screenX - 0.5) * span, -aboveHorizon * uVisibleFraction / OVERSCAN) / uZoom;
}

void main() {
  vec2 screen = gl_FragCoord.xy / uSize;
  float aspect = uSize.x / uSize.y;
  vec2 p = vec2((screen.x - 0.5) * aspect, screen.y - (1.0 - uHorizon));
  vec2 uv = photoPosition(screen.x, p.y, aspect);

  float shimmer = 0.0;
  if (uWind > 0.0 && uv.y > TREE_TOP) shimmer = bendGreenery(uv);
  vec4 view = texture2D(uView, uv);
  vec3 color = uv.y < 0.43 ? driftingClouds(uv) : view.rgb;
  color *= 1.0 + shimmer;

  float skyVisible = view.a;
  bool planetInReach = p.x > -0.02 * aspect && p.y > SKYLINE_TOP;
  if (skyVisible > 0.0 && planetInReach) {
    vec3 planet = daylightPlanet(p - vec2(0.0, 0.026 * (1.0 - uTravel)), aspect);
    color += (1.0 - color) * min(1.82 * planet, vec3(1.0)) * skyVisible * uPlanet;
  }
  gl_FragColor = vec4(color, 1.0);
}
