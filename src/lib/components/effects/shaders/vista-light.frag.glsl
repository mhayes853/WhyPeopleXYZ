// Relight the fixed photograph in image coordinates, once per change of
// light. The alpha channel records where sky is visible for the planet.
uniform vec2 uSize;
uniform sampler2D uOverlook;
uniform vec2 uLight; // morning, evening. Both zero at midday.

void main() {
  // The source image has its origin at the top left.
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = texture2D(uOverlook, uv).rgb;
  float x = uv.x, y = uv.y;
  float value = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float morning = uLight.x, evening = uLight.y;

  // Separate the distant blue city from the leafy hillside. Only the
  // large tree on the right breaks the skyline this far above the bay.
  float green = smoothstep(0.0, 0.08, c.g - c.b);
  float tree = smoothstep(0.79, 0.84, x) * smoothstep(0.28, 0.32, y)
    * max(green, 1.0 - smoothstep(0.38, 0.75, c.b));
  float sky = (1.0 - smoothstep(0.44, 0.49, y)) * (1.0 - tree);
  float foreground = max(tree, max(green, smoothstep(0.56, 0.73, y)));
  float city = (1.0 - foreground) * smoothstep(0.45, 0.54, y);

  // Low light from opposite sides of the bay, reflected on the water.
  float dawn = exp(-length((uv - vec2(1.04, 0.46)) * vec2(3.1, 5.0)));
  float dusk = exp(-length((uv - vec2(-0.04, 0.46)) * vec2(2.7, 4.3)));
  float horizon = exp(-abs(y - 0.49) * 6.0);
  float cloud = smoothstep(0.58, 0.95, c.r) * sky;
  float sunlit = smoothstep(0.39, 0.86, value);
  vec3 early = c * vec3(0.78, 0.86, 0.89) + vec3(0.05, 0.058, 0.081);
  // Thin the bank of white clouds at daybreak.
  vec3 blue = mix(vec3(0.49, 0.72, 0.94), vec3(1.0, 0.91, 0.9), y * 1.9);
  early = mix(early, blue, sky * 0.80);
  early += vec3(0.28, 0.15, 0.026) * dawn;

  // A low, broken band of marine fog. The roofs rise above it and the
  // bushes and railing in front remain clear.
  if (city > 0.0 && morning > 0.0) {
    float vapor = fbm(vec3(uv * vec2(6.0, 47.0), 4.1));
    float band = (y - 0.59 + 0.025 * sin(x * 12.0)) / 0.052;
    float fog = smoothstep(0.22, 0.83, vapor - 0.16 * band * band);
    early = mix(early, vec3(0.96, 0.96, 1.0), city * fog * 0.84);
  }

  // Keep cool shadows under warm clouds and pick out the highlights on
  // the towers, leaves and grass as the sun drops.
  vec3 late = c * vec3(0.86, 0.78, 0.75) + vec3(0.054, 0.035, 0.064);
  late += vec3(0.13, 0.058, -0.026) * cloud;
  late += vec3(0.14, 0.053, -0.017) * horizon * (1.0 - foreground);
  late += vec3(0.30, 0.14, -0.034) * dusk;
  late += vec3(0.34, 0.15, -0.06) * sunlit * (0.6 * city + foreground);
  late *= 1.0 - 0.36 * city * (1.0 - sunlit);

  // Long, diffuse tree shadows across the lawn. Their direction changes
  // with the side of the overlook catching the low light.
  float lawn = smoothstep(0.90, 0.93, y + 0.14 * x);
  float shadow = smoothstep(0.33, 0.65,
    fbm(vec3(x * 4.0, (y + (morning - evening) * x * 0.24) * 28.0, 1.0)));
  early *= 1.0 - lawn * vec3(0.4, 0.32, 0.14) * (0.4 + shadow);
  late *= 1.0 - lawn * vec3(0.63, 0.49, 0.18) * shadow;

  // Roll off bright reflections gradually to keep detail at the horizon.
  vec3 excess = max(late - 0.85, 0.0);
  late = min(late, 0.85) + 0.15 * (1.0 - exp(-excess / 0.15));

  vec3 color = c * (1.0 - morning - evening) + early * morning + late * evening;
  gl_FragColor = vec4(color, sky);
}
