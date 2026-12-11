// The gas giant on the home page and the dust of its belt. hash, noise and
// fbm come from noise.glsl, which is prepended.

uniform vec2 uResolution;
uniform float uScale;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uTime;
uniform vec3 uLight;
uniform mat3 uBelt;
uniform vec2 uBeltRadii;
// The cloud noise, baked into a map of the surface by planet-surface.frag.glsl.
uniform sampler2D uSurface;

// How much dust the belt holds at a distance from the planet's center.
float beltDensity(float r) {
  float inner = uBeltRadii.x;
  float outer = uBeltRadii.y;
  float body = smoothstep(inner, inner + 0.18, r)
    * (1.0 - smoothstep(outer - 0.6, outer, r));
  float lanes = 0.45 + 0.55 * noise(vec3(r * 9.0, 0.5, 0.5));
  float fine = 0.7 + 0.3 * noise(vec3(r * 70.0, 2.5, 0.5));
  return body * lanes * fine;
}

// 0 in sunlight, 1 inside the planet's shadow; p is in planet radii.
float planetShadow(vec3 p) {
  float b = dot(p, uLight);
  float h = b * b - (dot(p, p) - 1.0);
  return b < 0.0 ? smoothstep(0.0, 0.04, h) : 0.0;
}

vec4 over(vec4 top, vec4 bottom) {
  return top + bottom * (1.0 - top.a);
}

// How far (squared, in oval radii) a point is from a storm's center.
float storm(float lon, float lat, float lon0, float lat0, float width, float height) {
  float dlon = mod(lon - lon0 + 3.14159265, 6.2831853) - 3.14159265;
  vec2 q = vec2(dlon * cos(lat0) / width, (lat - lat0) / height);
  return dot(q, q);
}

// Paints a storm: a tinted oval with a darker rim.
vec3 paintStorm(vec3 albedo, float d2, vec3 tint, float strength) {
  float core = exp(-d2 * 1.4);
  float rim = exp(-(d2 - 1.0) * (d2 - 1.0) * 5.0);
  albedo = mix(albedo, tint, core * strength);
  return albedo * (1.0 - rim * 0.16 * strength);
}

vec3 planetColor(vec3 n) {
  // Latitude and longitude come from the planet's own frame, whose axis is
  // the belt's normal. It turns once every four minutes or so, with bands at
  // some latitudes running slightly ahead of others.
  vec3 b = vec3(dot(uBelt[0], n), dot(uBelt[1], n), dot(uBelt[2], n));
  float lat = b.y;
  float spin = uTime * 0.025 * (1.0 + 0.06 * sin(lat * 9.0));
  float cs = cos(spin);
  float sn = sin(spin);
  vec3 s = vec3(b.x * cs - b.z * sn, b.y, b.x * sn + b.z * cs);

  float lon = atan(s.z, s.x);
  vec3 clouds = texture2D(uSurface, vec2(lon / 6.2831853 + 0.5, lat * 0.5 + 0.5)).rgb - 0.5;
  float warp = clouds.r;
  float streak = clouds.g;
  float eddy = clouds.b;
  float y = lat + warp * 0.06 + streak * 0.022 + eddy * 0.03;

  // Muted creams and khakis with a few darker belts.
  vec3 cream = vec3(0.9, 0.85, 0.74);
  vec3 khaki = vec3(0.79, 0.7, 0.56);
  vec3 umber = vec3(0.6, 0.5, 0.39);
  vec3 pale = vec3(0.95, 0.93, 0.87);
  vec3 albedo = mix(cream, khaki, smoothstep(-0.4, 0.7, sin(y * 13.0 + 0.6)) * 0.85);
  albedo = mix(albedo, umber, smoothstep(0.6, 0.98, sin(y * 31.0 + 2.1)) * 0.4);
  albedo = mix(albedo, pale, smoothstep(0.45, 1.0, sin(y * 5.5 - 0.4)) * 0.3);
  albedo *= 0.9 + 0.3 * streak + 0.18 * eddy;

  // A few long-lived storms, carried across the face as the planet turns.
  float latAngle = asin(clamp(lat, -1.0, 1.0));
  albedo = paintStorm(albedo, storm(lon, latAngle, 0.9, 0.5, 0.2, 0.085), vec3(0.84, 0.67, 0.5), 0.72);
  albedo = paintStorm(albedo, storm(lon, latAngle, 3.4, 0.2, 0.1, 0.05), vec3(0.97, 0.95, 0.9), 0.75);
  albedo = paintStorm(albedo, storm(lon, latAngle, -1.6, 0.68, 0.08, 0.04), vec3(0.96, 0.94, 0.88), 0.7);
  albedo = paintStorm(albedo, storm(lon, latAngle, -1.15, 0.68, 0.06, 0.032), vec3(0.96, 0.94, 0.88), 0.6);
  // Hazy, greyer poles.
  albedo = mix(albedo, vec3(0.6, 0.6, 0.62), smoothstep(0.72, 0.97, abs(lat)) * 0.6);
  return albedo * albedo;
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  // Planet radii from its center, y up.
  vec2 p = vec2(css.x - uCenter.x, uCenter.y - css.y) / uRadius;
  float d = length(p);
  float aa = 1.5 / (uRadius * uScale);
  vec3 beltNormal = uBelt[1];

  vec4 color = vec4(0.0);

  // A thin atmosphere glowing past the sunlit limb.
  if (d > 1.0 - aa) {
    float h = max(d - 1.0, 0.0);
    float facing = clamp(dot(normalize(vec3(p, 0.0)), uLight) * 0.9 + 0.3, 0.0, 1.0);
    vec3 glow = vec3(0.42, 0.62, 1.0)
      * (exp(-h * 70.0) * 0.5 + exp(-h * 9.0) * 0.06) * facing;
    color = vec4(glow, max(glow.b, 0.0) * 0.8);
  }

  // Where this pixel's line of sight crosses the belt's plane.
  float zBelt = -(beltNormal.x * p.x + beltNormal.y * p.y) / beltNormal.z;
  vec3 q = vec3(p, zBelt);
  float r = length(q);
  vec4 belt = vec4(0.0);
  if (r > uBeltRadii.x && r < uBeltRadii.y) {
    float lit = 1.0 - 0.9 * planetShadow(q);
    vec3 dust = vec3(0.72, 0.66, 0.58)
      * (0.35 + 0.65 * abs(dot(beltNormal, uLight))) * lit;
    float alpha = beltDensity(r) * 0.2;
    belt = vec4(dust * alpha, alpha);
  }

  float zSurface = sqrt(max(0.0, 1.0 - d * d));
  bool beltInFront = d > 1.0 || zBelt > zSurface;
  if (!beltInFront) color = over(belt, color);

  if (d < 1.0 + aa) {
    vec3 n = normalize(vec3(p, zSurface));
    vec3 albedo = planetColor(n);
    float ndl = dot(n, uLight);
    // Sunlight reddens as it grazes the terminator.
    vec3 sun = mix(vec3(1.0, 0.62, 0.42), vec3(1.0, 0.97, 0.92), smoothstep(0.0, 0.35, ndl));
    vec3 lit = albedo * sun * clamp(ndl, 0.0, 1.0) * 1.3;

    // The belt casts a thin, dusty shadow across the planet.
    float toBelt = -dot(beltNormal, n) / dot(beltNormal, uLight);
    if (toBelt > 0.0) {
      lit *= 1.0 - 0.8 * beltDensity(length(n + toBelt * uLight));
    }

    lit *= mix(0.5, 1.0, pow(zSurface, 0.4));
    // A little nebula light on the night side.
    lit += albedo * vec3(0.01, 0.012, 0.026);
    // Atmospheric scattering brightening the sunlit limb.
    float rim = pow(1.0 - zSurface, 3.0);
    lit += vec3(0.32, 0.52, 1.0) * rim * smoothstep(-0.2, 0.55, ndl) * 0.55;

    float alpha = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    color = over(vec4(sqrt(lit) * alpha, alpha), color);
  }

  if (beltInFront) color = over(belt, color);
  gl_FragColor = color;
}
