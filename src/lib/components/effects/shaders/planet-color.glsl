uniform mat3 uBelt;
uniform sampler2D uSurface;

vec3 planetColor(vec3 normal, float seconds) {
  vec3 onAxes = vec3(dot(uBelt[0], normal), dot(uBelt[1], normal), dot(uBelt[2], normal));
  float sineOfLatitude = onAxes.y;
  float cloudBandSpeed = 1.0 + 0.008 * cos(sineOfLatitude * 12.0);
  float longitude = atan(onAxes.z, onAxes.x) + seconds * 0.025 * cloudBandSpeed;
  vec2 onMap = vec2(longitude / 6.2831853 + 0.5, sineOfLatitude * 0.5 + 0.5);
  vec3 color = texture2D(uSurface, onMap).rgb;
  return color * color;
}
