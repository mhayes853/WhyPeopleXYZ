// Dims the planet and its belt behind the writing, multiplied into them
// before the sky is drawn behind. The shades fade them out, so the sky shows
// through, and the brightness only darkens them.

uniform vec2 uSize;
uniform float uScale;
// Going down the screen: from where to where they fade, in CSS pixels, and
// how much is left.
uniform vec3 uDown;
// Going left across the screen, the same: they're clear of it on the right.
uniform vec3 uAcross;
uniform float uBrightness;
uniform float uOpacity;

float along(float at, vec3 shade) {
  return clamp((at - shade.x) / max(shade.y - shade.x, 0.001), 0.0, 1.0);
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uScale;
  float left = uOpacity * mix(1.0, uDown.z, along(css.y, uDown))
    * mix(uAcross.z, 1.0, along(css.x, uAcross));
  gl_FragColor = vec4(vec3(left * uBrightness), left);
}
