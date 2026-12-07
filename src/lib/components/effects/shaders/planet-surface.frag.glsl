// The noise behind the planet's clouds, baked once into a map of its whole
// surface so planet.frag.glsl can look it up instead of working it out for
// every pixel of every frame. Across the map is longitude; down it is the
// sine of latitude, which spaces rows evenly down the planet's face. Red,
// green and blue hold the warp, streak and eddy noise. hash, noise and fbm
// come from noise.glsl, which is prepended.

uniform vec2 uSize;

void main() {
  vec2 map = gl_FragCoord.xy / uSize;
  float lon = map.x * 6.2831853 - 3.14159265;
  float y = map.y * 2.0 - 1.0;
  float r = sqrt(max(0.0, 1.0 - y * y));
  // A point on the planet in its own frame, as planetColor() works it out.
  vec3 s = vec3(cos(lon) * r, y, sin(lon) * r);

  float warp = fbm(s * vec3(2.0, 4.5, 2.0) + 3.1);
  float streak = fbm(s * vec3(5.0, 24.0, 5.0) + vec3((warp - 0.5) * 2.5));
  // Eddies rolling along the band edges, so the turning is easy to see.
  float eddy = fbm(s * 7.0 + vec3((warp - 0.5) * 3.0, 0.0, (streak - 0.5) * 2.0));
  gl_FragColor = vec4(warp, streak, eddy, 1.0);
}
