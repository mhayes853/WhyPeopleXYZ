const vec3 HAZE = vec3(0.98, 0.93, 0.91);

// The needle at screen point `q` (in screen heights from the middle of the
// horizon, y up), with its foot at `x`. A tall arch of four legs carries a
// deck and a slender mast, ringed by stations as it climbs out of sight.
// Returns straight color and coverage.
vec4 needle(vec2 q, float x, float pixel) {
  // Drawn at this scale, so the shapes below can be tuned in round numbers.
  const float SCALE = 1.45;
  vec2 d = vec2(q.x - x, q.y + 0.014) / SCALE;
  pixel /= SCALE;
  float ax = abs(d.x);
  if (ax > 0.13 || d.y < -0.004) return vec4(0.0);

  float alpha = 0.0;
  // How much of the part under this pixel faces away from the sun.
  float shade = step(0.0, d.x) * 0.55;

  // The two legs facing us frame a tall opening; between them, the other
  // pair is seen edge on, in the shadow under the deck.
  float t = clamp(d.y / 0.09, 0.0, 1.0);
  float inLegs = step(0.0, d.y) * step(d.y, 0.09);
  float outer = 0.007 + 0.115 * pow(1.0 - t, 2.4);
  float front = smoothstep(pixel, -pixel, ax - outer) * inLegs;
  float opening = (length(vec2(d.x / 0.05, d.y / 0.048)) - 1.0) * 0.045;
  front *= smoothstep(-pixel, pixel, opening);
  float back = smoothstep(pixel, -pixel, ax - (0.004 + 0.032 * pow(1.0 - t, 2.6)))
    * inLegs;
  if (front > 0.0) {
    alpha = front;
    // The inner faces of the arch turn away from the light.
    shade = mix(shade, 0.75, smoothstep(0.015, 0.0, opening) * 0.6);
  } else if (back > 0.0) {
    alpha = back;
    shade = 0.8;
  }

  // The deck, a broad disc seen from a little above, darker underneath.
  vec2 e = vec2(d.x / 0.066, (d.y - 0.05) / 0.007);
  float deck = smoothstep(pixel, -pixel, (length(e) - 1.0) * 0.007);
  if (deck > 0.0) {
    alpha = max(alpha, deck);
    shade = e.y < 0.0 ? 0.85 : mix(0.0, 0.4, step(0.0, d.x) * ax / 0.066);
    // A bright rim where the top meets the edge.
    shade *= smoothstep(0.55, 0.85, abs(length(e) - 0.8) * 4.0 + 0.4);
  }

  // The mast narrows from the deck to a thread.
  float width = 0.0024 + 0.0058 * exp(-(d.y - 0.06) * 12.0);
  float mast = smoothstep(pixel, -pixel * 0.3, ax - width) * step(0.06, d.y);
  if (mast > alpha) {
    alpha = mast;
    shade = step(0.0, d.x) * 0.5;
  }

  // Stations on the way up: a wide one with a hub, then two thinner rings.
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float height = 0.17 + fi * 0.19 + fi * fi * 0.02;
    float radius = 0.032 - fi * 0.009;
    vec2 s = vec2(d.x / radius, (d.y - height) / (radius * 0.2));
    float r = length(s);
    float ring = i == 0
      ? smoothstep(pixel, -pixel, (r - 1.0) * radius * 0.2)
      : smoothstep(pixel, -pixel, abs(r - 0.9) * radius * 0.2 - 0.0009);
    if (i == 0) {
      // The hub around the mast.
      vec2 h = vec2(d.x / 0.007, (d.y - height) / 0.022);
      ring = max(ring, smoothstep(pixel, -pixel, (length(h) - 1.0) * 0.007));
    }
    if (ring > 0.0) {
      alpha = max(alpha, ring);
      shade = s.y < -0.2 ? 0.8 : step(0.0, d.x) * 0.45;
    }
  }

  vec3 lit = vec3(1.0, 0.99, 0.97);
  vec3 dark = vec3(0.47, 0.56, 0.72);
  vec3 color = mix(lit, dark, shade);
  // Far off, it's veiled by a little haze, more so higher up.
  color = mix(color, HAZE, 0.1 + 0.2 * smoothstep(0.0, 0.7, d.y));
  alpha *= mix(1.0, 0.88, smoothstep(0.05, 0.8, d.y));
  return vec4(color, alpha);
}
