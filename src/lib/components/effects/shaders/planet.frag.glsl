uniform vec2 uSize;
uniform float uPixelRatio;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uTime;
uniform vec3 uLight;
uniform vec2 uBeltRadii;

float dustLane(float x, float seed) {
  vec3 i = vec3(floor(x), seed, 0.5);
  return mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), smoothstep(0.0, 1.0, fract(x)));
}

float beltDensity(float r) {
  float inner = uBeltRadii.x;
  float outer = uBeltRadii.y;
  if (r <= inner || r >= outer) return 0.0;
  float body = smoothstep(inner, inner + 0.18, r)
    * (1.0 - smoothstep(outer - 0.6, outer, r));
  float lanes = 0.45 + 0.55 * dustLane(r * 9.0, 0.5);
  float fine = 0.7 + 0.3 * dustLane(r * 70.0, 2.5);
  return body * lanes * fine;
}

float planetShadow(vec3 inRadii) {
  float towardSun = dot(inRadii, uLight);
  float depth = towardSun * towardSun - (dot(inRadii, inRadii) - 1.0);
  return towardSun < 0.0 ? smoothstep(0.0, 0.04, depth) : 0.0;
}

vec4 over(vec4 top, vec4 bottom) {
  return top + bottom * (1.0 - top.a);
}

vec4 atmosphere(vec2 inRadii, float fromCenter) {
  float altitude = max(fromCenter - 1.0, 0.0);
  float facing = clamp(dot(normalize(vec3(inRadii, 0.0)), uLight) * 0.9 + 0.3, 0.0, 1.0);
  vec3 glow = vec3(0.48, 0.7, 1.0)
    * (exp(-altitude * 95.0) * 0.6 + exp(-altitude * 12.0) * 0.11) * facing;
  return vec4(glow, max(glow.b, 0.0) * 0.8);
}

vec4 dustBelt(vec3 inRadii) {
  float r = length(inRadii);
  if (r <= uBeltRadii.x || r >= uBeltRadii.y) return vec4(0.0);
  float lit = 1.0 - 0.9 * planetShadow(inRadii);
  vec3 dust = vec3(0.72, 0.66, 0.58)
    * (0.35 + 0.65 * abs(dot(uBelt[1], uLight))) * lit;
  float alpha = beltDensity(r) * 0.24;
  return vec4(dust * alpha, alpha);
}

float beltShadow(vec3 normal) {
  float toBelt = -dot(uBelt[1], normal) / dot(uBelt[1], uLight);
  return toBelt > 0.0 ? 0.8 * beltDensity(length(normal + toBelt * uLight)) : 0.0;
}

vec3 surface(vec3 normal) {
  vec3 albedo = planetColor(normal, uTime);
  float facingSun = dot(normal, uLight);
  vec3 sunset = vec3(1.0, 0.62, 0.42);
  vec3 sunlight = mix(sunset, vec3(1.0, 0.97, 0.92), smoothstep(0.0, 0.35, facingSun));
  vec3 lit = albedo * sunlight * clamp(facingSun, 0.0, 1.0) * 1.3;
  lit *= 1.0 - beltShadow(normal);
  lit *= mix(0.38, 1.0, pow(normal.z, 0.48));
  vec3 nebulaLight = vec3(0.01, 0.012, 0.026);
  lit += albedo * nebulaLight;
  float limb = pow(1.0 - normal.z, 3.0);
  lit += vec3(0.32, 0.52, 1.0) * limb * smoothstep(-0.2, 0.55, facingSun) * 0.55;
  return lit;
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uPixelRatio;
  vec2 inRadii = vec2(css.x - uCenter.x, uCenter.y - css.y) / uRadius;
  float fromCenter = length(inRadii);
  float softEdge = 1.5 / (uRadius * uPixelRatio);
  vec3 beltNormal = uBelt[1];

  vec4 color = vec4(0.0);
  if (fromCenter > 1.0 - softEdge) color = atmosphere(inRadii, fromCenter);

  float zBelt = -(beltNormal.x * inRadii.x + beltNormal.y * inRadii.y) / beltNormal.z;
  vec4 belt = dustBelt(vec3(inRadii, zBelt));
  float zSurface = sqrt(max(0.0, 1.0 - fromCenter * fromCenter));
  bool beltInFront = fromCenter > 1.0 || zBelt > zSurface;
  if (!beltInFront) color = over(belt, color);

  if (fromCenter < 1.0 + softEdge) {
    vec3 lit = surface(normalize(vec3(inRadii, zSurface)));
    float alpha = 1.0 - smoothstep(1.0 - softEdge, 1.0 + softEdge, fromCenter);
    color = over(vec4(sqrt(lit) * alpha, alpha), color);
  }

  if (beltInFront) color = over(belt, color);
  gl_FragColor = color;
}
