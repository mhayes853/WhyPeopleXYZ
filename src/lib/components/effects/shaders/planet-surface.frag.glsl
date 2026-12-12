// Bake the full color map once. The cloud bands and storms turn together,
// so neither sky needs to shade their fine structure on each frame.
uniform vec2 uSize;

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

void main() {
  vec2 map = gl_FragCoord.xy / uSize;
  float lon = map.x * 6.2831853 - 3.14159265;
  float lat = map.y * 2.0 - 1.0;
  float r = sqrt(max(0.0, 1.0 - lat * lat));
  vec3 s = vec3(cos(lon) * r, lat, sin(lon) * r);

  // Bend the jet streams around the largest vortex. Work in local
  // elliptical coordinates so the eye and the surrounding bands agree.
  vec2 q = vec2((lon - 1.35) / 0.23, (lat - 0.43) / 0.086);
  float d = dot(q, q);
  float twist = 3.8 * exp(-d * 0.72);
  vec2 swirl = mat2(cos(twist), sin(twist), -sin(twist), cos(twist)) * q;
  float warp = fbm(s * vec3(3.0, 7.0, 3.0) + 3.1) - 0.5;
  float eddy = fbm(s * 19.0 + warp * 4.0) - 0.5;
  float y = lat + (swirl.y - q.y) * 0.086 + warp * 0.047 + eddy * 0.028;
  float streak = fbm(vec3(s.x * 10.0, y * 90.0, s.z * 10.0)) - 0.5;

  // Pale ammonia clouds over cinnamon belts, with thin filaments along
  // the boundaries and a few long-lived white ovals.
  float bands = sin(y * 20.0 + 0.45) + 0.42 * sin(y * 43.0) + streak;
  float filaments = sin(y * 132.0 + streak * 3.0 + eddy);
  vec3 cream = vec3(0.95, 0.89, 0.79);
  vec3 ochre = vec3(0.72, 0.52, 0.38);
  vec3 albedo = mix(cream, ochre, smoothstep(-0.45, 0.97, bands) * 0.86);
  albedo = mix(albedo, vec3(0.61, 0.43, 0.34), smoothstep(0.58, 0.92, sin(y * 50.0)) * 0.33);
  albedo = paintStorm(albedo, d + eddy * 0.23, vec3(0.91, 0.49, 0.31), 0.94);
  albedo *= 0.94 + 0.32 * streak + 0.15 * eddy + 0.037 * filaments;
  float latAngle = asin(lat);
  albedo = paintStorm(albedo, storm(lon, latAngle, 3.4, 0.2, 0.1, 0.05), vec3(0.97, 0.95, 0.9), 0.75);
  albedo = paintStorm(albedo, storm(lon, latAngle, -1.6, 0.68, 0.08, 0.04), vec3(0.96, 0.94, 0.88), 0.7);
  albedo = paintStorm(albedo, storm(lon, latAngle, -1.15, 0.68, 0.06, 0.032), vec3(0.96, 0.94, 0.88), 0.6);
  // Hazy, greyer poles.
  albedo = mix(albedo, vec3(0.6, 0.6, 0.62), smoothstep(0.72, 0.97, abs(lat)) * 0.6);
  gl_FragColor = vec4(albedo, 1.0);
}
