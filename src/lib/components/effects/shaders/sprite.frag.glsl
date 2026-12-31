// Colors one sprite of a batch, placed by sprite.vert.glsl.

uniform sampler2D uSheet;

varying vec2 vTexel;
varying vec4 vTint;
varying vec2 vFrom;
varying vec2 vHalf;

void main() {
  // How much of this pixel the sprite covers, even when it's thinner than
  // one, so the smallest stars don't blink as they drift between pixels.
  vec2 cover = clamp(vHalf + 0.5 - abs(vFrom), vec2(0.0), min(2.0 * vHalf, 1.0));
  gl_FragColor = texture2D(uSheet, vTexel) * vTint * cover.x * cover.y;
}
