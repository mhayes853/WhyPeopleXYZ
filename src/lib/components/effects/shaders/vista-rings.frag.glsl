// The rings orbiting the space needle's mast, drawn over the still picture
// of the ground on a small canvas around the needle. Each ring is tilted
// and slowly wobbles around the mast as its tilt turns, while lights run
// around it between gaps in the band. Where a ring passes behind the mast,
// the mast hides it.

uniform float uTime;
// Where the needle's foot is on this canvas, in its pixels.
uniform vec2 uFoot;
// How many of this canvas's pixels make one screen height.
uniform float uHeight;

// Half-widths in needle units. The light spills just past the housings.
const float RAIL = 0.00195;
const float HALO = 0.005;
const vec3 SUN = vec3(-0.55, 0.62, 0.56);
const float TAU = 6.2831853;
// The rings are seen from just above the station decks.
const float ELEVATION = 0.15;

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
      || abs(d.y - height) > radius * sin(tilt + ELEVATION) + 0.001 + rim) return;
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

  vec2 c = vec2(0.0, height + 0.001 * sin(uTime * 0.35 + seed * 5.0));
  vec2 q = vec2(dot(d - c, u), dot(d - c, w));
  // Quick way out for points far from the ring.
  if (abs(q.x) > axes.x + rim || abs(q.y) > axes.y + rim) return;
  // Scaling a unit circle by the shorter axis gives a lower bound on
  // distance. This keeps the middle of nearly edge-on rings intact.
  if (abs(length(q / axes) - 1.0) * axes.y > rim) return;

  // The far arc can rise above the deck as the ring tilts. Taper the
  // occlusion from the station rim to the narrow mast above it.
  for (int h = 0; h < 2; h++) {
    bool front = h == 0;
    float visible = 1.0;
    if (!front) {
      float roof = smoothstep(0.003, 0.010, abs(d.y - height));
      float extent = mix(radius * 0.6, 0.006, roof);
      visible = smoothstep(extent - pixel, extent + pixel, abs(d.x));
      if (visible == 0.0) continue;
    }
    float side = (front ? 1.0 : -1.0) * (v.z >= 0.0 ? 1.0 : -1.0);
    vec2 hit = nearest(q, axes, side);
    if (hit.y >= HALO) continue;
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
    vec3 metal = mix(vec3(0.04, 0.10, 0.21), vec3(0.86, 0.90, 0.93),
      smoothstep(0.1, 0.86, lit + bevel * 0.5));
    metal = mix(metal, vec3(0.08, 0.12, 0.19) + 0.26 * lit, joint);

    // A white-blue pulse sweeps through the recessed strip. Each coupling
    // has a red navigation light, distinct from the light running through it.
    float pulse = 0.5 + 0.5 * cos(TAU * (orbit * 2.0 + seed) - uTime * 1.4);
    pulse *= pulse;
    float strip = smoothstep(0.05, 0.12, segment) * (1.0 - smoothstep(0.64, 0.73, segment));
    float marker = 1.0 - smoothstep(0.012, 0.05, abs(segment - 0.8));
    float channel = 1.0 - smoothstep(0.0004, 0.0011 + 0.5 * pixel, hit.y);
    vec3 blue = mix(vec3(0.03, 0.30, 0.59), vec3(0.32, 0.95, 1.0), pulse);
    vec3 signalRed = vec3(1.0, 0.09, 0.03);
    vec3 color = mix(metal, blue, channel * strip);
    color = mix(color, signalRed, channel * marker);
    if (!front) color = mix(color, vec3(0.46, 0.58, 0.8), 0.42);

    // Composite the halo over the metal, then the sky. Keep RGB within
    // the combined alpha even where two glowing arcs meet edge on.
    float glow = (1.0 - smoothstep(0.0, HALO, hit.y)) * (strip * pulse + marker);
    glow *= front ? 0.45 : 0.16;
    vec3 light = mix(vec3(0.68, 1.0, 1.0), vec3(1.0, 0.18, 0.07), marker);
    float metalAlpha = band * (front ? 0.96 : 0.72) * (1.0 - glow);
    float alpha = metalAlpha + glow;
    float coverage = (1.0 - acc.a) * visible;
    acc.rgb += coverage * (color * metalAlpha + light * glow);
    acc.a += coverage * alpha;
  }
}

// A pair of counterbalanced lifts on the two outboard cables. The cars
// disappear into the station housings as they pass through each deck.
vec4 lift(vec2 d, float pixel) {
  float side = sign(d.x);
  float height = 0.185 + side * 0.09 * sin(0.11 * uTime);
  vec2 q = abs(vec2(abs(d.x) - 0.018, d.y - height));
  float edge = max(q.x - 0.0019, q.y - 0.0045 + 0.45 * q.x);
  float station = min(abs(d.y - 0.151), min(abs(d.y - 0.095), abs(d.y - 0.276)));
  float alpha = (1.0 - smoothstep(-pixel, pixel, edge)) * smoothstep(0.003, 0.006, station);
  vec3 car = mix(vec3(0.12, 0.21, 0.32), vec3(0.84, 0.88, 0.92),
    smoothstep(-0.001, 0.001, side * (0.018 - abs(d.x))));
  car = mix(car, vec3(1.0, 0.45, 0.12), 1.0 - smoothstep(0.0, 0.0015, q.y));
  return vec4(car * alpha, alpha);
}

void main() {
  vec2 d = needlePosition((gl_FragCoord.xy - uFoot) / uHeight);
  float pixel = 1.0 / (uHeight * SCALE);
  vec4 acc = vec4(0.0);
  // Most of the canvas is clear of every ring.
  if (abs(d.x) > 0.052 + HALO || d.y < 0.079 || d.y > 0.295) {
    gl_FragColor = acc;
    return;
  }
  // The three collars turn independently at the rendered station heights.
  ring(acc, d, pixel, 0.276, 0.043, 0.10, 0.09, 0.15, 0.6);
  ring(acc, d, pixel, 0.151, 0.052, 0.085, -0.07, -0.12, 0.2);
  ring(acc, d, pixel, 0.095, 0.036, 0.08, 0.08, 0.1, 0.75);
  if (abs(abs(d.x) - 0.018) < 0.002 + pixel) {
    acc += (1.0 - acc.a) * lift(d, pixel);
  }
  gl_FragColor = acc;
}
