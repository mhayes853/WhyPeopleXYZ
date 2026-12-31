uniform sampler2D uSheet;

varying vec2 vTexel;
varying vec4 vTint;
varying vec2 vFromCenter;
varying vec2 vHalfSize;

void main() {
  // Counting how much of the pixel is covered keeps the smallest stars from
  // blinking as they drift between pixels.
  vec2 cover = clamp(
    vHalfSize + 0.5 - abs(vFromCenter),
    vec2(0.0),
    min(2.0 * vHalfSize, 1.0)
  );
  gl_FragColor = texture2D(uSheet, vTexel) * vTint * cover.x * cover.y;
}
