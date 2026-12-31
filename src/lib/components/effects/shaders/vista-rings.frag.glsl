uniform float uTime;
uniform vec2 uNeedleFoot;
uniform float uPixelsPerScreenHeight;

const float RAIL_HALF_WIDTH = 0.00195;
const float GLOW_HALF_WIDTH = 0.005;
const vec3 TOWARD_SUN = vec3(-0.55, 0.62, 0.56);
const float PI = 3.14159;
const float TAU = 6.2831853;
const float VIEW_ELEVATION = 0.15;
const float ARCS = 5.0;
const float CABLE_X = 0.018;
const float TOP_STATION = 0.276;
const float MIDDLE_STATION = 0.151;
const float LOWER_STATION = 0.095;

struct Ring {
  float height;
  float radius;
  float tilt;
  float wobbleSpeed;
  float spinSpeed;
  float seed;
};

struct Orbit {
  vec3 normal;
  vec2 longAxis;
  vec3 depthAxis;
  vec2 shortAxis;
  vec2 semiAxes;
};

struct EllipsePoint {
  float angle;
  float distance;
};

vec2 onEllipse(vec2 semiAxes, float angle) {
  return semiAxes * vec2(cos(angle), sin(angle));
}

EllipsePoint bestOfSpreadPoints(vec2 q, vec2 semiAxes, float side) {
  EllipsePoint best = EllipsePoint(0.0, 1e9);
  for (int i = 0; i <= 12; i++) {
    float angle = side * PI * float(i) / 12.0;
    float distance = length(q - onEllipse(semiAxes, angle));
    if (distance < best.distance) best = EllipsePoint(angle, distance);
  }
  return best;
}

// Newton steps keep the band an even width even where the ellipse turns
// sharply, as a ring swings edge on.
EllipsePoint nearestOnHalfEllipse(vec2 q, vec2 semiAxes, float side) {
  float angle = bestOfSpreadPoints(q, semiAxes, side).angle;
  for (int i = 0; i < 3; i++) {
    vec2 e = onEllipse(semiAxes, angle);
    vec2 tangent = semiAxes * vec2(-sin(angle), cos(angle));
    float slope = dot(e - q, tangent);
    float curve = dot(tangent, tangent) - dot(e - q, e);
    if (curve <= 0.0) break;
    angle -= clamp(slope / curve, -0.3, 0.3);
    angle = side > 0.0 ? clamp(angle, 0.0, PI) : clamp(angle, -PI, 0.0);
  }
  return EllipsePoint(angle, length(q - onEllipse(semiAxes, angle)));
}

Orbit orbitInView(Ring ring) {
  float turn = uTime * ring.wobbleSpeed + ring.seed * TAU;
  vec3 n = vec3(
    sin(ring.tilt) * cos(turn),
    cos(ring.tilt),
    sin(ring.tilt) * sin(turn)
  );
  n = vec3(
    n.x,
    n.y * cos(VIEW_ELEVATION) - n.z * sin(VIEW_ELEVATION),
    n.y * sin(VIEW_ELEVATION) + n.z * cos(VIEW_ELEVATION)
  );
  vec2 u = normalize(vec2(-n.y, n.x));
  vec3 v = cross(n, vec3(u, 0.0));
  vec2 perpendicular = vec2(-u.y, u.x);
  vec2 w = perpendicular * sign(dot(v.xy, perpendicular) + 1e-6);
  vec2 semiAxes = vec2(ring.radius, ring.radius * max(length(v.xy), 0.005));
  return Orbit(n, u, v, w, semiAxes);
}

bool outOfReach(Ring ring, vec2 d) {
  float bobbing = 0.001;
  float rise = ring.radius * sin(ring.tilt + VIEW_ELEVATION) + bobbing;
  return abs(d.x) > ring.radius + GLOW_HALF_WIDTH
    || abs(d.y - ring.height) > rise + GLOW_HALF_WIDTH;
}

bool farFromEllipse(vec2 q, vec2 semiAxes) {
  if (abs(q.x) > semiAxes.x + GLOW_HALF_WIDTH) return true;
  if (abs(q.y) > semiAxes.y + GLOW_HALF_WIDTH) return true;
  float leastDistance = abs(length(q / semiAxes) - 1.0) * semiAxes.y;
  return leastDistance > GLOW_HALF_WIDTH;
}

// The far arc can rise above the deck as the ring tilts, so what hides it
// tapers from the station's rim to the narrow mast above.
float besideMast(Ring ring, vec2 d, float pixel) {
  float roof = smoothstep(0.003, 0.010, abs(d.y - ring.height));
  float extent = mix(ring.radius * 0.6, 0.006, roof);
  return smoothstep(extent - pixel, extent + pixel, abs(d.x));
}

vec3 bandMetal(Ring ring, Orbit orbit, vec2 fromCenter, vec3 point, float width, float joint) {
  float lit = dot(normalize(point + orbit.normal * 0.4), normalize(TOWARD_SUN)) * 0.5 + 0.5;
  float bevel = dot(fromCenter - ring.radius * point.xy, TOWARD_SUN.xy) / width;
  vec3 shadedCeramic = vec3(0.04, 0.10, 0.21);
  vec3 sunlitCeramic = vec3(0.86, 0.90, 0.93);
  vec3 ceramic = mix(shadedCeramic, sunlitCeramic, smoothstep(0.1, 0.86, lit + bevel * 0.5));
  vec3 titanium = vec3(0.08, 0.12, 0.19) + 0.26 * lit;
  return mix(ceramic, titanium, joint);
}

vec4 halfRing(
  Ring ring, Orbit orbit, vec2 fromCenter, vec2 q, float side, bool front, float pixel
) {
  EllipsePoint nearest = nearestOnHalfEllipse(q, orbit.semiAxes, side);
  if (nearest.distance >= GLOW_HALF_WIDTH) return vec4(0.0);
  vec3 point = cos(nearest.angle) * vec3(orbit.longAxis, 0.0)
    + sin(nearest.angle) * orbit.depthAxis;

  float turns = (nearest.angle + uTime * ring.spinSpeed) / TAU;
  float alongArc = fract(turns * ARCS);
  float arc = smoothstep(0.0, 0.04, alongArc) * (1.0 - smoothstep(0.88, 0.92, alongArc));
  float joint = 1.0 - smoothstep(0.045, 0.095, abs(alongArc - 0.8));
  float width = RAIL_HALF_WIDTH + joint * 0.001;
  float band = arc
    * (1.0 - smoothstep(width - 1.6 * pixel, width + 1.6 * pixel, nearest.distance));

  float pulse = 0.5 + 0.5 * cos(TAU * (turns * 2.0 + ring.seed) - uTime * 1.4);
  pulse *= pulse;
  float strip = smoothstep(0.05, 0.12, alongArc) * (1.0 - smoothstep(0.64, 0.73, alongArc));
  float marker = 1.0 - smoothstep(0.012, 0.05, abs(alongArc - 0.8));
  float channel = 1.0 - smoothstep(0.0004, 0.0011 + 0.5 * pixel, nearest.distance);

  vec3 stripBlue = mix(vec3(0.03, 0.30, 0.59), vec3(0.32, 0.95, 1.0), pulse);
  vec3 signalRed = vec3(1.0, 0.09, 0.03);
  vec3 hazyBlue = vec3(0.46, 0.58, 0.8);
  vec3 color = bandMetal(ring, orbit, fromCenter, point, width, joint);
  color = mix(color, stripBlue, channel * strip);
  color = mix(color, signalRed, channel * marker);
  if (!front) color = mix(color, hazyBlue, 0.42);

  float glow = (1.0 - smoothstep(0.0, GLOW_HALF_WIDTH, nearest.distance))
    * (strip * pulse + marker);
  glow *= front ? 0.45 : 0.16;
  vec3 glowColor = mix(vec3(0.68, 1.0, 1.0), vec3(1.0, 0.18, 0.07), marker);
  // Color never exceeds the combined alpha, even where two glowing arcs meet
  // edge on.
  float metalAlpha = band * (front ? 0.96 : 0.72) * (1.0 - glow);
  return vec4(color * metalAlpha + glowColor * glow, metalAlpha + glow);
}

void addBehind(inout vec4 nearer, vec4 farther) {
  nearer += (1.0 - nearer.a) * farther;
}

void addRing(inout vec4 color, Ring ring, vec2 d, float pixel) {
  if (outOfReach(ring, d)) return;
  Orbit orbit = orbitInView(ring);
  vec2 center = vec2(0.0, ring.height + 0.001 * sin(uTime * 0.35 + ring.seed * 5.0));
  vec2 fromCenter = d - center;
  vec2 q = vec2(dot(fromCenter, orbit.longAxis), dot(fromCenter, orbit.shortAxis));
  if (farFromEllipse(q, orbit.semiAxes)) return;

  float nearSide = orbit.depthAxis.z >= 0.0 ? 1.0 : -1.0;
  addBehind(color, halfRing(ring, orbit, fromCenter, q, nearSide, true, pixel));
  float visible = besideMast(ring, d, pixel);
  if (visible == 0.0) return;
  addBehind(color, visible * halfRing(ring, orbit, fromCenter, q, -nearSide, false, pixel));
}

vec4 liftCar(vec2 d, float pixel) {
  float side = sign(d.x);
  float height = 0.185 + side * 0.09 * sin(0.11 * uTime);
  vec2 q = abs(vec2(abs(d.x) - CABLE_X, d.y - height));
  float edge = max(q.x - 0.0019, q.y - 0.0045 + 0.45 * q.x);
  float nearestStation = min(
    abs(d.y - MIDDLE_STATION),
    min(abs(d.y - LOWER_STATION), abs(d.y - TOP_STATION))
  );
  float outsideStation = smoothstep(0.003, 0.006, nearestStation);
  float alpha = (1.0 - smoothstep(-pixel, pixel, edge)) * outsideStation;
  vec3 car = mix(vec3(0.12, 0.21, 0.32), vec3(0.84, 0.88, 0.92),
    smoothstep(-0.001, 0.001, side * (CABLE_X - abs(d.x))));
  vec3 orangeStripe = vec3(1.0, 0.45, 0.12);
  car = mix(car, orangeStripe, 1.0 - smoothstep(0.0, 0.0015, q.y));
  return vec4(car * alpha, alpha);
}

bool clearOfEverything(vec2 d) {
  return abs(d.x) > 0.052 + GLOW_HALF_WIDTH || d.y < 0.079 || d.y > 0.295;
}

void main() {
  vec2 d = needlePosition((gl_FragCoord.xy - uNeedleFoot) / uPixelsPerScreenHeight);
  float pixel = 1.0 / (uPixelsPerScreenHeight * SCALE);
  gl_FragColor = vec4(0.0);
  if (clearOfEverything(d)) return;

  vec4 color = vec4(0.0);
  addRing(color, Ring(TOP_STATION, 0.043, 0.10, 0.09, 0.15, 0.6), d, pixel);
  addRing(color, Ring(MIDDLE_STATION, 0.052, 0.085, -0.07, -0.12, 0.2), d, pixel);
  addRing(color, Ring(LOWER_STATION, 0.036, 0.08, 0.08, 0.1, 0.75), d, pixel);
  if (abs(abs(d.x) - CABLE_X) < 0.002 + pixel) addBehind(color, liftCar(d, pixel));
  gl_FragColor = color;
}
