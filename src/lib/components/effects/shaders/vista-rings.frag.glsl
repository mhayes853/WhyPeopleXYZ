// The rings orbiting the space needle's mast, drawn over the still picture
// of the ground on a small canvas around the needle. Each ring is tilted
// and slowly wobbles around the mast as its tilt turns, while lights run
// around it between gaps in the band. Where a ring passes behind the mast,
// the mast hides it.

uniform vec2 uResolution;
uniform float uTime;
// Where the needle's foot is on this canvas, in its pixels.
uniform vec2 uFoot;
// How many of this canvas's pixels make one screen height.
uniform float uHeight;

// Matching the needle in vista-land.frag.glsl.
const float SCALE = 1.45;
// Half-widths in needle units. The light spills just past the housings.
const float RAIL = 0.00265;
const float HALO = 0.006;
const vec3 SUN = vec3(-0.55, 0.62, 0.56);
const float TAU = 6.2831853;
// How far above the rings the view is, in radians: a little, as for the
// needle's deck and stations.
const float ELEVATION = 0.18;

// How wide the mast is at height `y`, as in vista-land.frag.glsl.
float mastWidth(float y) {
  return 0.0024 + 0.0058 * exp(-(y - 0.06) * 12.0);
}

// The nearest point to `q` on one half of an ellipse with semi-axes
// `axes`: the half above its long axis when `side` is 1, below when -1.
// The best of a few points spread along the half is refined by Newton
// steps, so the band keeps an even width even where the ellipse turns
// sharply, as a ring swings edge on. Returns the angle of the point and
// how far away it is.
vec2 nearest(vec2 q, vec2 axes, float side) {
  float theta = 0.0;
  float best = 1e9;
  for (int i = 0; i <= 12; i++) {
    float t = side * 3.14159 * float(i) / 12.0;
    float far = length(q - axes * vec2(cos(t), sin(t)));
    if (far < best) {
      best = far;
      theta = t;
    }
  }
  for (int i = 0; i < 3; i++) {
    vec2 e = axes * vec2(cos(theta), sin(theta));
    vec2 de = axes * vec2(-sin(theta), cos(theta));
    float slope = dot(e - q, de);
    float curve = dot(de, de) - dot(e - q, e);
    if (curve <= 0.0) break;
    theta -= clamp(slope / curve, -0.3, 0.3);
    theta = side > 0.0 ? clamp(theta, 0.0, 3.14159) : clamp(theta, -3.14159, 0.0);
  }
  return vec2(theta, length(q - axes * vec2(cos(theta), sin(theta))));
}

// Adds a ring around the mast at `height`, `radius` wide, tilted by
// `tilt`, its tilt turning at `wobble` radians a second and its lights
// running around at `spin`. `d` is the point in needle units, `pixel` the
// size of a pixel in them. Accumulates premultiplied color into `acc`,
// front to back.
void ring(inout vec4 acc, vec2 d, float pixel, float height, float radius,
    float tilt, float wobble, float spin, float seed) {
  // However it's turned, the ring stays within its radius of the mast, and
  // rises and falls by no more than its radius times the sine of its tilt
  // and the view's, plus its bobbing.
  float rim = HALO;
  if (abs(d.x) > radius + rim
      || abs(d.y - height) > radius * sin(tilt + ELEVATION) + 0.006 + rim) return;
  float turn = uTime * wobble + seed * TAU;
  // The ring's axis, leaning by `tilt` and turning around the mast, then
  // seen from a little above.
  vec3 n = vec3(sin(tilt) * cos(turn), cos(tilt), sin(tilt) * sin(turn));
  n = vec3(n.x, n.y * cos(ELEVATION) - n.z * sin(ELEVATION),
    n.y * sin(ELEVATION) + n.z * cos(ELEVATION));
  // Seen from afar, the ring is an ellipse: as wide as the ring across
  // the axis, and narrowed along it.
  vec2 u = normalize(vec2(-n.y, n.x));
  vec3 v = cross(n, vec3(u, 0.0));
  vec2 w = vec2(-u.y, u.x) * sign(dot(v.xy, vec2(-u.y, u.x)) + 1e-6);
  vec2 axes = vec2(radius, radius * max(length(v.xy), 0.005));

  vec2 c = vec2(0.0, height + 0.006 * sin(uTime * 0.35 + seed * 5.0));
  vec2 q = vec2(dot(d - c, u), dot(d - c, w));
  // Quick way out for points far from the ring.
  if (abs(q.x) > axes.x + rim || abs(q.y) > axes.y + rim) return;
  // Scaling a unit circle by the shorter axis gives a lower bound on
  // distance. This keeps the middle of nearly edge-on rings intact.
  if (abs(length(q / axes) - 1.0) * axes.y > rim) return;

  // The half of the ring nearer to us, then the far half, which the mast
  // hides where it stands in front.
  for (int h = 0; h < 2; h++) {
    bool front = h == 0;
    float side = (front ? 1.0 : -1.0) * (v.z >= 0.0 ? 1.0 : -1.0);
    vec2 hit = nearest(q, axes, side);
    if (hit.y >= HALO) continue;
    if (!front && abs(d.x) < mastWidth(d.y)) continue;
    float theta = hit.x;
    vec3 point = cos(theta) * vec3(u, 0.0) + sin(theta) * v;

    // Five ceramic arcs, each ending in a raised titanium coupling. The
    // trim and the light channel travel with the arc, even as it tilts.
    float orbit = (theta + uTime * spin) / TAU;
    float segment = fract(orbit * 5.0);
    float arc = smoothstep(0.0, 0.04, segment) * (1.0 - smoothstep(0.88, 0.92, segment));
    float joint = 1.0 - smoothstep(0.045, 0.095, abs(segment - 0.8));
    float width = RAIL + joint * 0.001;
    float band = arc * (1.0 - smoothstep(width - 1.6 * pixel, width + 1.6 * pixel, hit.y));

    // Round the rim toward the sun. The back arcs pick up more blue sky.
    float lit = dot(normalize(point + n * 0.4), normalize(SUN)) * 0.5 + 0.5;
    float bevel = dot(d - c - radius * point.xy, SUN.xy) / width;
    vec3 metal = mix(vec3(0.28, 0.39, 0.6), vec3(1.0, 0.99, 0.96),
      smoothstep(0.1, 0.86, lit + bevel * 0.5));
    metal = mix(metal, vec3(0.19, 0.29, 0.51) + 0.26 * lit, joint);

    // A white-blue pulse sweeps through the recessed strip. Each coupling
    // has a small warm marker, distinct from the light running through it.
    float pulse = 0.5 + 0.5 * cos(TAU * (orbit * 2.0 + seed) - uTime * 1.4);
    pulse *= pulse;
    float strip = smoothstep(0.05, 0.12, segment) * (1.0 - smoothstep(0.64, 0.73, segment));
    float marker = 1.0 - smoothstep(0.012, 0.05, abs(segment - 0.8));
    float channel = 1.0 - smoothstep(0.00055, 0.0017 + 0.5 * pixel, hit.y);
    vec3 blue = mix(vec3(0.06, 0.38, 0.86), vec3(0.55, 1.0, 1.0), pulse);
    vec3 amber = vec3(1.0, 0.66, 0.29);
    vec3 color = mix(metal, blue, channel * strip);
    color = mix(color, amber, channel * marker);
    if (!front) color = mix(color, vec3(0.46, 0.58, 0.8), 0.42);

    // Composite the halo over the metal, then the sky. Keep RGB within
    // the combined alpha even where two glowing arcs meet edge on.
    float glow = (1.0 - smoothstep(0.0, HALO, hit.y)) * (strip * pulse + marker);
    glow *= front ? 0.55 : 0.18;
    vec3 light = mix(vec3(0.68, 1.0, 1.0), vec3(1.0, 0.88, 0.6), marker);
    float metalAlpha = band * (front ? 0.96 : 0.72) * (1.0 - glow);
    float alpha = metalAlpha + glow;
    acc.rgb += (1.0 - acc.a) * (color * metalAlpha + light * glow);
    acc.a += (1.0 - acc.a) * alpha;
  }
}

void main() {
  vec2 d = (gl_FragCoord.xy - uFoot) / uHeight;
  d = vec2(d.x, d.y + 0.014) / SCALE;
  float pixel = 1.0 / (uHeight * SCALE);
  vec4 acc = vec4(0.0);
  // Most of the canvas is clear of every ring.
  if (abs(d.x) > 0.052 + HALO || d.y < 0.079) {
    gl_FragColor = acc;
    return;
  }
  // From the top down, so higher rings pass in front of lower ones where
  // they cross.
  ring(acc, d, pixel, 0.305, 0.03, 0.38, 0.5, 0.45, 0.6);
  ring(acc, d, pixel, 0.235, 0.042, 0.3, -0.32, -0.3, 0.2);
  ring(acc, d, pixel, 0.112, 0.052, 0.22, 0.22, 0.2, 0.75);
  gl_FragColor = acc;
}
