uniform sampler2D uView;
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
  vec4 view = texture2D(uView, uv);
  vec3 color = view.rgb;
  if (uv.y < 0.43) color = drift(uv);
  if (view.a > 0.0) {
    vec3 planet = daylightPlanet(vec3(0.0), p, aspect);
    color += (1.0 - color) * min(1.82 * planet, vec3(1.0)) * view.a * uPlanet;
  }

  float foot = p.y + 0.014;
  // A soft contact shadow where the legs meet the water.
  vec2 shadow = vec2((p.x - tower) / 0.165, foot / 0.006);
  color = mix(color, vec3(0.32, 0.43, 0.58), 0.22 * exp(-dot(shadow, shadow)));
  vec4 spire = needle(p, tower, 1.55 / uResolution.y);
  color = mix(color, spire.rgb, spire.a * mix(0.57, 1.0, smoothstep(0.0, 0.075, foot)));
  gl_FragColor = vec4(color, 1.0);
}
