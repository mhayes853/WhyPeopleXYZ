uniform sampler2D uView;
uniform sampler2D uOverlook;
uniform sampler2D uBreeze;
uniform float uWind;
uniform vec2 uResolution;
uniform float uTowerX;
uniform float uTime;
uniform float uHorizon;
uniform float uPlanet;

// Only the sunlit face adds light through the blue air. The unlit side
// disappears into the sky, as does the whole disc near the horizon.
vec3 daylightPlanet(vec3 sky, vec2 p, float aspect) {
  float radius = min(0.32, aspect * 0.36);
  vec2 center = vec2(0.35 * aspect, 0.385 - radius);
  vec2 q = (p - center) / radius;
  float d2 = dot(q, q);
  float aa = 2.0 / (radius * uResolution.y);
  if (d2 >= 1.0 + aa || p.y <= 0.035) return sky;
  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - d2)));
  float sun = max(0.0, dot(n, vec3(-0.68, 0.65, 0.34)));
  float air = smoothstep(0.035, 0.31, p.y);
  float mask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d2);
  // Open on the same face as at night, then turn slowly in the distance.
  vec3 surface = planetColor(n, 250.0 + (uTime - 60.0) * 0.16);
  vec3 reflected = surface * sqrt(sun) + vec3(0.32, 0.42, 0.6) * sun * pow(1.0 - n.z, 3.0);
  return sky + reflected * vec3(0.59, 0.51, 0.29) * air * mask;
}

// Let the clouds travel slowly rightward. Two overlapping stretches
// of their journey let the wind keep blowing across a finite picture.
vec3 drift(vec2 uv) {
  float phase = fract((uTime - 60.0) / 48.0);
  float wind = 0.095 * (1.0 - smoothstep(0.16, 0.43, uv.y));
  // Let the high clouds pass above the tree, pinning only the sky
  // near the canopy and the edges of the picture.
  float right = mix(1.0, 0.81, smoothstep(0.16, 0.30, uv.y));
  wind *= smoothstep(0.0, 0.15, uv.x) * (1.0 - smoothstep(right - 0.15, right, uv.x));
  vec2 a = uv - vec2(phase * wind, 0.0);
  vec2 b = uv + vec2((1.0 - phase) * wind, 0.0);
  return mix(texture2D(uView, a).rgb, texture2D(uView, b).rgb, smoothstep(0.0, 1.0, phase));
}

// Bend the greenery and return the change in reflected light. The wind
// itself comes from vista-breeze.frag.glsl, which explains its channels.
// This runs for every pixel, so it only does what needs the photograph's
// full detail.
float breeze(inout vec2 uv) {
  float light = 0.0;
  vec4 wind = texture2D(uBreeze, uv);
  if (wind.a > 0.0) {
    // Use the unlit greens to keep the city still even at sunset.
    vec3 c = texture2D(uOverlook, uv).rgb;
    float green = smoothstep(0.02, 0.22, c.g - c.b);
    float rim = 2.0 * wind.a - 1.0;
    vec3 bend = uWind * max(rim, green) * (wind.rgb - 128.0 / 255.0)
      * vec3(16.0 / 1586.0, 16.0 / 992.0, 0.9);
    light = bend.z;
    if (uv.y > 0.782) {
      // The lawn, whose bend is stored at a finer scale.
      uv -= bend.xy / 6.0;
      light *= 0.32 + 0.68 * smoothstep(0.28, 0.75, c.g);
    } else {
      vec2 moved = uv - bend.xy;
      if (rim > 0.0) {
        // Check both ends of the motion so leaves can cover and uncover
        // the sky on the right and the blue buildings on the left.
        vec3 leaf = texture2D(uOverlook, moved).rgb;
        float background = uv.x < 0.5
          ? 1.0 - smoothstep(0.0, 0.04, max(c.g - c.b, leaf.g - leaf.b))
          : smoothstep(0.42, 0.75, min(c.b, leaf.b));
        green = smoothstep(0.02, 0.22, leaf.g - leaf.b);
        c = leaf;
        moved = mix(moved, uv, background);
      }
      uv = moved;
      light *= green * smoothstep(0.15, 0.55, c.g);
    }
  }
  return light;
}

void main() {
  vec2 screen = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2((screen.x - 0.5) * aspect, screen.y - (1.0 - uHorizon));
  float tower = (uTowerX - 0.5) * aspect;

  // Match the sea to the needle's foot. Crop on narrow displays, keeping
  // the same patch of open water behind the mast when it moves left.
  float span = min(1.0, aspect / (1.6 * 1.08));
  float left = clamp(0.55 - uTowerX * span, 0.0, 1.0 - span);
  vec2 uv = vec2(left + screen.x * span, 0.5 - p.y / 1.08);
  float shimmer = 0.0;
  // Nothing grows above the crown of the tree.
  if (uWind > 0.0 && uv.y > 0.297) shimmer = breeze(uv);
  vec4 view = texture2D(uView, uv);
  vec3 color = uv.y < 0.43 ? drift(uv) : view.rgb;
  color *= 1.0 + shimmer;
  // The disc never reaches the left half of the screen.
  if (view.a > 0.0 && p.x > -0.02 * aspect && p.y > 0.035) {
    vec3 planet = daylightPlanet(vec3(0.0), p, aspect);
    color += (1.0 - color) * min(1.82 * planet, vec3(1.0)) * view.a * uPlanet;
  }

  float foot = p.y + 0.014;
  // Leave out the needle where it can't be seen: above its legs, only the
  // mast and its narrow stations are left. Testing for it here rather than
  // inside `needle` saves about a third of the whole frame.
  float reach = foot < 0.135 ? 0.5 : 0.048 + 8.0 / uResolution.y;
  if (foot > -0.02 && abs(p.x - tower) < reach) {
    // A soft contact shadow where the legs meet the water.
    vec2 shadow = vec2((p.x - tower) / 0.165, foot / 0.006);
    color = mix(color, vec3(0.32, 0.43, 0.58), 0.22 * exp(-dot(shadow, shadow)));
    vec4 spire = needle(p, tower, 1.55 / uResolution.y);
    color = mix(color, spire.rgb, spire.a * mix(0.57, 1.0, smoothstep(0.0, 0.075, foot)));
  }
  gl_FragColor = vec4(color, 1.0);
}
