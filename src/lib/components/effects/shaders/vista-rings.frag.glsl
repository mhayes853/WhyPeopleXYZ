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
const vec3 HAZE = vec3(0.98, 0.93, 0.91);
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
  float rim = 0.0019 + 2.0 * pixel;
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
  // A rough distance to the ellipse first, to leave out most of what's
  // inside it before the careful search below. It's generous, since it's
  // rough near the ends of a ring seen edge on.
  vec2 e = q / axes;
  float rough = (length(e) - 1.0) / max(length(e / axes), 1e-4) * length(e);
  if (abs(rough) > rim + 0.004) return;

  // The half of the ring nearer to us, then the far half, which the mast
  // hides where it stands in front.
  for (int h = 0; h < 2; h++) {
    bool front = h == 0;
    float side = (front ? 1.0 : -1.0) * (v.z >= 0.0 ? 1.0 : -1.0);
    vec2 hit = nearest(q, axes, side);
    const float THICK = 0.0019;
    // Feather the moving rings to match the softened mast behind them.
    float band = 1.0 - smoothstep(THICK - 1.8 * pixel, THICK + 1.8 * pixel, hit.y);
    if (band <= 0.0) continue;
    if (!front && abs(d.x) < mastWidth(d.y)) continue;
    float theta = hit.x;
    vec3 point = cos(theta) * vec3(u, 0.0) + sin(theta) * v;

    // Gaps in the band, turning with the lights.
    float segment = fract((theta + uTime * spin) / TAU * 5.0);
    band *= smoothstep(0.0, 0.025, segment) * smoothstep(0.9, 0.875, segment);
    // A light at one end of each arc.
    float light = exp(-pow((segment - 0.86) * 30.0, 2.0)) * 0.9;

    // Shaded as a thin hoop, lit from the upper left.
    float lit = dot(normalize(point + n * 0.4), normalize(SUN)) * 0.5 + 0.5;
    vec3 color = mix(vec3(0.5, 0.59, 0.75), vec3(1.0, 0.99, 0.97), smoothstep(0.2, 0.85, lit));
    color = mix(color, vec3(0.85, 0.97, 1.0), light);
    // The far half is in the shade of the mast, and everything is a
    // little veiled by haze, like the needle.
    if (!front) color = mix(color, vec3(0.6, 0.68, 0.82), 0.25);
    color = mix(color, HAZE, 0.12 + 0.2 * smoothstep(0.0, 0.7, d.y));
    float alpha = band * (front ? 0.96 : 0.85);
    acc.rgb += (1.0 - acc.a) * color * alpha;
    acc.a += (1.0 - acc.a) * alpha;
  }
}

void main() {
  vec2 d = (gl_FragCoord.xy - uFoot) / uHeight;
  d = vec2(d.x, d.y + 0.014) / SCALE;
  float pixel = 1.0 / (uHeight * SCALE);
  vec4 acc = vec4(0.0);
  // Most of the canvas is clear of every ring.
  if (abs(d.x) > 0.058 || d.y < 0.08) {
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
