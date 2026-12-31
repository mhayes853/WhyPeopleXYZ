// Places one sprite of a batch. Each is a rectangle in CSS pixels from the
// canvas's top left, turned to any angle. It's drawn half a pixel larger all
// around, so that sprite.frag.glsl can soften its edges.

// Which corner this is, from -1 to 1. The rest is the same for all four.
attribute vec2 aCorner;
// The middle, and the way from there to the middle of the right side.
attribute vec4 aPlace;
// The part of the sheet to show: its left and top, and its size.
attribute vec4 aCell;
// What to multiply its color by.
attribute vec4 aTint;
// Half its height.
attribute float aHeight;

uniform vec2 uSize;
// Canvas pixels per CSS pixel.
uniform float uScale;

varying vec2 vTexel;
varying vec4 vTint;
// Where this is from the sprite's middle, and half the sprite's size, both
// along its own sides in canvas pixels.
varying vec2 vFrom;
varying vec2 vHalf;

void main() {
  float width = max(length(aPlace.zw), 0.0001);
  vec2 along = aPlace.zw / width;
  vHalf = vec2(width, aHeight) * uScale;
  vFrom = aCorner * (vHalf + 0.5);
  vTexel = aCell.xy + aCell.zw * (0.5 + 0.5 * vFrom / vHalf);
  vTint = aTint;
  vec2 at = aPlace.xy * uScale + along * vFrom.x
    + vec2(-along.y, along.x) * vFrom.y;
  gl_Position = vec4(vec2(2.0, -2.0) * at / uSize + vec2(-1.0, 1.0), 0.0, 1.0);
}
