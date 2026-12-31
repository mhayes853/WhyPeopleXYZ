attribute vec2 aCorner;
attribute vec2 aCenter;
attribute vec2 aHalfWidth;
attribute vec4 aSheetCell;
attribute vec4 aTint;
attribute float aHalfHeight;

uniform vec2 uSize;
uniform float uPixelRatio;

varying vec2 vTexel;
varying vec4 vTint;
varying vec2 vFromCenter;
varying vec2 vHalfSize;

void main() {
  float halfWidth = max(length(aHalfWidth), 0.0001);
  vec2 along = aHalfWidth / halfWidth;
  vHalfSize = vec2(halfWidth, aHalfHeight) * uPixelRatio;
  // Half a pixel larger all around, so its edges have room to be softened.
  vFromCenter = aCorner * (vHalfSize + 0.5);
  vTexel = aSheetCell.xy + aSheetCell.zw * (0.5 + 0.5 * vFromCenter / vHalfSize);
  vTint = aTint;
  vec2 at = aCenter * uPixelRatio + along * vFromCenter.x
    + vec2(-along.y, along.x) * vFromCenter.y;
  gl_Position = vec4(vec2(2.0, -2.0) * at / uSize + vec2(-1.0, 1.0), 0.0, 1.0);
}
