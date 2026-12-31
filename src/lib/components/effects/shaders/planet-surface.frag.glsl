uniform vec2 uSize;

const float PI = 3.14159265;
const float TAU = 6.2831853;
const vec2 RED_SPOT = vec2(1.35, 0.43);
const vec2 RED_SPOT_SIZE = vec2(0.23, 0.086);

float squaredDistanceInRadii(vec2 lonLat, vec2 storm, vec2 radii) {
  float dlon = mod(lonLat.x - storm.x + PI, TAU) - PI;
  vec2 q = vec2(dlon * cos(storm.y) / radii.x, (lonLat.y - storm.y) / radii.y);
  return dot(q, q);
}

vec3 paintStorm(vec3 albedo, float squaredDistance, vec3 tint, float strength) {
  float core = exp(-squaredDistance * 1.4);
  float rim = exp(-(squaredDistance - 1.0) * (squaredDistance - 1.0) * 5.0);
  albedo = mix(albedo, tint, core * strength);
  return albedo * (1.0 - rim * 0.16 * strength);
}

vec3 paintWhiteOvals(vec3 albedo, vec2 lonLat) {
  albedo = paintStorm(
    albedo,
    squaredDistanceInRadii(lonLat, vec2(3.4, 0.2), vec2(0.1, 0.05)),
    vec3(0.97, 0.95, 0.9),
    0.75
  );
  albedo = paintStorm(
    albedo,
    squaredDistanceInRadii(lonLat, vec2(-1.6, 0.68), vec2(0.08, 0.04)),
    vec3(0.96, 0.94, 0.88),
    0.7
  );
  return paintStorm(
    albedo,
    squaredDistanceInRadii(lonLat, vec2(-1.15, 0.68), vec2(0.06, 0.032)),
    vec3(0.96, 0.94, 0.88),
    0.6
  );
}

void main() {
  vec2 map = gl_FragCoord.xy / uSize;
  float lon = map.x * TAU - PI;
  float sineOfLatitude = map.y * 2.0 - 1.0;
  float r = sqrt(max(0.0, 1.0 - sineOfLatitude * sineOfLatitude));
  vec3 onSphere = vec3(cos(lon) * r, sineOfLatitude, sin(lon) * r);

  vec2 inRedSpot = vec2(
    (lon - RED_SPOT.x) / RED_SPOT_SIZE.x,
    (sineOfLatitude - RED_SPOT.y) / RED_SPOT_SIZE.y
  );
  float redSpotDistance = dot(inRedSpot, inRedSpot);
  float twist = 3.8 * exp(-redSpotDistance * 0.72);
  vec2 swirl = mat2(cos(twist), sin(twist), -sin(twist), cos(twist)) * inRedSpot;
  float warp = fbm(onSphere * vec3(3.0, 7.0, 3.0) + 3.1) - 0.5;
  float eddy = fbm(onSphere * 19.0 + warp * 4.0) - 0.5;
  float bentLatitude = sineOfLatitude + (swirl.y - inRedSpot.y) * RED_SPOT_SIZE.y
    + warp * 0.047 + eddy * 0.028;
  float streak = fbm(vec3(onSphere.x * 10.0, bentLatitude * 90.0, onSphere.z * 10.0)) - 0.5;

  float bands = sin(bentLatitude * 20.0 + 0.45) + 0.42 * sin(bentLatitude * 43.0) + streak;
  float filaments = sin(bentLatitude * 132.0 + streak * 3.0 + eddy);
  vec3 cream = vec3(0.95, 0.89, 0.79);
  vec3 ochre = vec3(0.72, 0.52, 0.38);
  vec3 cinnamon = vec3(0.61, 0.43, 0.34);
  vec3 brick = vec3(0.91, 0.49, 0.31);
  vec3 polarHaze = vec3(0.6, 0.6, 0.62);
  vec3 albedo = mix(cream, ochre, smoothstep(-0.45, 0.97, bands) * 0.86);
  albedo = mix(albedo, cinnamon, smoothstep(0.58, 0.92, sin(bentLatitude * 50.0)) * 0.33);
  albedo = paintStorm(albedo, redSpotDistance + eddy * 0.23, brick, 0.94);
  albedo *= 0.94 + 0.32 * streak + 0.15 * eddy + 0.037 * filaments;
  albedo = paintWhiteOvals(albedo, vec2(lon, asin(sineOfLatitude)));
  albedo = mix(albedo, polarHaze, smoothstep(0.72, 0.97, abs(sineOfLatitude)) * 0.6);
  gl_FragColor = vec4(albedo, 1.0);
}
