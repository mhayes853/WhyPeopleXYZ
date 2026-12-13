// The gas giant and its belt by night. The shared planet-color.glsl
// supplies the cloud map and the orientation of the belt.

uniform vec2 uResolution;
uniform float uScale;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uTime;
uniform vec3 uLight;
uniform vec2 uBeltRadii;

// Dust varies only with radius, so interpolate just two points per lane.
float lane(float x, float seed) {
  vec3 i = vec3(floor(x), seed, 0.5);
  return mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), smoothstep(0.0, 1.0, fract(x)));
}

// How much dust the belt holds at a distance from the planet's center.
float beltDensity(float r) {
  float inner = uBeltRadii.x;
  float outer = uBeltRadii.y;
  if (r <= inner || r >= outer) return 0.0;
  float body = smoothstep(inner, inner + 0.18, r)
    * (1.0 - smoothstep(outer - 0.6, outer, r));
  float lanes = 0.45 + 0.55 * lane(r * 9.0, 0.5);
  float fine = 0.7 + 0.3 * lane(r * 70.0, 2.5);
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
    vec3 glow = vec3(0.48, 0.7, 1.0)
      * (exp(-h * 95.0) * 0.6 + exp(-h * 12.0) * 0.11) * facing;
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
    float alpha = beltDensity(r) * 0.24;
    belt = vec4(dust * alpha, alpha);
  }

  float zSurface = sqrt(max(0.0, 1.0 - d * d));
  bool beltInFront = d > 1.0 || zBelt > zSurface;
  if (!beltInFront) color = over(belt, color);

  if (d < 1.0 + aa) {
    vec3 n = normalize(vec3(p, zSurface));
    vec3 albedo = planetColor(n, uTime);
    float ndl = dot(n, uLight);
    // Sunlight reddens as it grazes the terminator.
    vec3 sun = mix(vec3(1.0, 0.62, 0.42), vec3(1.0, 0.97, 0.92), smoothstep(0.0, 0.35, ndl));
    vec3 lit = albedo * sun * clamp(ndl, 0.0, 1.0) * 1.3;

    // The belt casts a thin, dusty shadow across the planet.
    float toBelt = -dot(beltNormal, n) / dot(beltNormal, uLight);
    if (toBelt > 0.0) {
      lit *= 1.0 - 0.8 * beltDensity(length(n + toBelt * uLight));
    }

    lit *= mix(0.38, 1.0, pow(zSurface, 0.48));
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
