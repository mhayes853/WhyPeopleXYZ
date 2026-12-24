// The wind across the overlook, drawn small before each frame. Its waves are
// much wider than a pixel, so the view can look them up instead of working
// them out for every leaf. Works in pixels of the original photograph so the
// same gust survives a crop.
//
// Red and green hold how far the greenery bends, blue the change in the light
// it reflects, each with zero at 128. Alpha is zero where nothing moves and
// climbs from a half to one where leaves stand against the sky or the city.
uniform vec2 uSize;
uniform float uTime;

const float STILL = 128.0 / 255.0;

void main() {
  vec2 p = gl_FragCoord.xy / uSize * vec2(1586.0, 992.0);
  float x = p.x, y = p.y;
  float rail = max(680.0, 774.0 - 0.067 * x);
  float lawn = max(774.0, 900.0 - 0.087 * x);
  gl_FragColor = vec4(vec3(STILL), 0.0);
  // Reach a texel past the edges, which the view's lookups blend across.
  if (y < 291.0 || (y < 566.0 && x > 109.0 && x < 1266.0)
      || (y >= rail - 5.0 && y <= lawn + 7.0)) return;

  bool grass = y > lawn;
  bool leftBranches = x < 105.0 && y > 470.0 && y < 685.0;
  float weight;
  float rim = 0.0;
  if (grass) {
    weight = smoothstep(7.0, 34.0, y - lawn);
  } else if (leftBranches) {
    // The near branches enter from the left. Give their tips the most
    // travel, including the shorter sprig above the buildings.
    float reach = mix(28.0, 72.0, smoothstep(510.0, 530.0, y));
    weight = 0.55 + 1.05 * smoothstep(0.0, reach, x);
    rim = 1.0;
  } else {
    float tree = smoothstep(1270.0, 1310.0, x) * (1.0 - smoothstep(472.0, 671.0, y));
    float trunk = (1.0 - smoothstep(6.0, 37.0, abs(x - 1479.0)))
      * smoothstep(422.0, 520.0, y);
    float tips = smoothstep(5.0, 72.0, rail - y) * (1.0 - trunk);
    float crown = 1.0 - smoothstep(314.0, 480.0, y);
    rim = tree * (1.0 - smoothstep(510.0, 550.0, y));
    weight = tips * (0.46 + tree * (0.72 + 0.45 * crown));
  }

  // A broad gust travels with the clouds. Shorter waves let nearby
  // branches catch the wind and settle at slightly different times.
  float t = uTime - 60.0 + 1.9;
  float phase = 1.03 * t - 0.0048 * x + 0.0018 * (y - 820.0)
    + 0.37 * sin(0.022 * y + 0.008 * x - 0.73 * t);
  float wave = 0.5 + 0.5 * sin(phase);
  float gust = 0.12 + 0.88 * wave * wave * wave;
  float sway = sin(0.036 * x - 0.026 * y - 2.43 * t
    + 0.86 * sin(0.019 * x + 0.024 * y - t));
  float flutter = sin(0.166 * x + 0.086 * y - 4.5 * t
    + 1.7 * sin(0.045 * x + 0.08 * y - 1.75 * t));
  float glint = sin(0.38 * x - 0.21 * y + 3.1 * t + sin(0.09 * y + 0.064 * x + 2.7 * t));
  vec2 bend;
  float light;
  if (grass) {
    // Short grass mostly changes brightness as the blades turn.
    float ripple = 0.62 * sin(0.021 * x + 0.063 * y - 2.8 * t + 0.8 * sway
      + 1.65 * sin(0.052 * y - 0.012 * x + 0.91 * t)
      + 0.8 * sin(0.042 * x + 0.011 * y - 1.36 * t))
      + 0.38 * cos(0.056 * x - 0.163 * y - 3.4 * t + 0.65 * flutter + 1.2 * sway);
    bend = gust * vec2(0.47 + 0.32 * ripple + 0.24 * flutter, 0.14 * flutter);
    // Blades travel so little that they need a finer scale in the texture.
    bend *= 6.0;
    light = gust * (0.046 + 0.065 * ripple + 0.026 * flutter)
      + (0.28 + 0.72 * gust) * (0.029 * flutter + 0.035 * glint + 0.035 * ripple);
  } else {
    float branch = 0.67 * sin(0.013 * x + 0.021 * y - 1.84 * t)
      + 0.32 * cos(0.041 * y + 0.018 * x - 1.6 * t);
    bend = gust * vec2(2.61 + 0.83 * sway + 0.36 * flutter,
      0.38 + 0.58 * sway + 0.34 * flutter)
      + branch * vec2(0.32 + 0.68 * gust, 0.18);
    if (leftBranches) bend.y += 0.85 * branch + 0.55 * gust * sway;
    light = 0.038 * gust
      + (0.33 + 0.67 * gust) * (0.098 * flutter + 0.089 * glint + 0.048 * sway);
  }
  gl_FragColor = vec4(
    STILL + weight * vec3(bend / 16.0, light / 0.9),
    0.5 + 0.5 * rim
  );
}
