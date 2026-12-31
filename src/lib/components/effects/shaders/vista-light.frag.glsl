uniform vec2 uSize;
uniform sampler2D uOverlook;
uniform float uMorning;
uniform float uEvening;

struct Regions {
  float sky;
  float foreground;
  float city;
};

Regions regionsAt(vec2 uv, vec3 photo) {
  float greenery = smoothstep(0.0, 0.08, photo.g - photo.b);
  float tree = smoothstep(0.79, 0.84, uv.x) * smoothstep(0.28, 0.32, uv.y)
    * max(greenery, 1.0 - smoothstep(0.38, 0.75, photo.b));
  float foreground = max(tree, max(greenery, smoothstep(0.56, 0.73, uv.y)));
  return Regions(
    (1.0 - smoothstep(0.44, 0.49, uv.y)) * (1.0 - tree),
    foreground,
    (1.0 - foreground) * smoothstep(0.45, 0.54, uv.y)
  );
}

float marineFog(vec2 uv) {
  float vapor = fbm(vec3(uv * vec2(6.0, 47.0), 4.1));
  float band = (uv.y - 0.59 + 0.025 * sin(uv.x * 12.0)) / 0.052;
  return smoothstep(0.22, 0.83, vapor - 0.16 * band * band);
}

vec3 morningLight(vec2 uv, vec3 photo, Regions regions) {
  vec3 color = photo * vec3(0.78, 0.86, 0.89) + vec3(0.05, 0.058, 0.081);
  vec3 clearSky = mix(vec3(0.49, 0.72, 0.94), vec3(1.0, 0.91, 0.9), uv.y * 1.9);
  color = mix(color, clearSky, regions.sky * 0.80);
  float dawn = exp(-length((uv - vec2(1.04, 0.46)) * vec2(3.1, 5.0)));
  color += vec3(0.28, 0.15, 0.026) * dawn;
  if (regions.city > 0.0 && uMorning > 0.0) {
    color = mix(color, vec3(0.96, 0.96, 1.0), regions.city * marineFog(uv) * 0.84);
  }
  return color;
}

vec3 eveningLight(vec2 uv, vec3 photo, Regions regions) {
  float luminance = dot(photo, vec3(0.2126, 0.7152, 0.0722));
  float highlights = smoothstep(0.39, 0.86, luminance);
  float cloud = smoothstep(0.58, 0.95, photo.r) * regions.sky;
  float horizon = exp(-abs(uv.y - 0.49) * 6.0);
  float dusk = exp(-length((uv - vec2(-0.04, 0.46)) * vec2(2.7, 4.3)));
  vec3 color = photo * vec3(0.86, 0.78, 0.75) + vec3(0.054, 0.035, 0.064);
  color += vec3(0.13, 0.058, -0.026) * cloud;
  color += vec3(0.14, 0.053, -0.017) * horizon * (1.0 - regions.foreground);
  color += vec3(0.30, 0.14, -0.034) * dusk;
  color += vec3(0.34, 0.15, -0.06) * highlights * (0.6 * regions.city + regions.foreground);
  return color * (1.0 - 0.36 * regions.city * (1.0 - highlights));
}

float treeShadows(vec2 uv) {
  float slant = (uMorning - uEvening) * uv.x * 0.24;
  return smoothstep(0.33, 0.65, fbm(vec3(uv.x * 4.0, (uv.y + slant) * 28.0, 1.0)));
}

// Clipping the bright reflections would lose the detail at the horizon.
vec3 rollOffHighlights(vec3 color) {
  vec3 excess = max(color - 0.85, 0.0);
  return min(color, 0.85) + 0.15 * (1.0 - exp(-excess / 0.15));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 photo = texture2D(uOverlook, uv).rgb;
  Regions regions = regionsAt(uv, photo);
  float lawn = smoothstep(0.90, 0.93, uv.y + 0.14 * uv.x);
  float shadow = treeShadows(uv);

  vec3 morning = morningLight(uv, photo, regions);
  morning *= 1.0 - lawn * vec3(0.4, 0.32, 0.14) * (0.4 + shadow);
  vec3 evening = eveningLight(uv, photo, regions);
  evening *= 1.0 - lawn * vec3(0.63, 0.49, 0.18) * shadow;
  evening = rollOffHighlights(evening);

  vec3 color = photo * (1.0 - uMorning - uEvening) + morning * uMorning + evening * uEvening;
  gl_FragColor = vec4(color, regions.sky);
}
