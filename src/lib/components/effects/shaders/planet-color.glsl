// Shared by the night planet and its daylight view through the atmosphere.
uniform mat3 uBelt;
uniform sampler2D uSurface;

// Neighboring belts drift at slightly different speeds.
// Use the sine of latitude directly to match the baked map.
vec3 planetColor(vec3 n, float seconds) {
  vec3 b = vec3(dot(uBelt[0], n), dot(uBelt[1], n), dot(uBelt[2], n));
  float spin = seconds * 0.025 * (1.0 + 0.008 * cos(b.y * 12.0));
  float lon = atan(b.z, b.x) + spin;
  vec3 color = texture2D(uSurface, vec2(lon / 6.2831853 + 0.5, b.y * 0.5 + 0.5)).rgb;
  return color * color;
}
