uniform vec2 uSize;
uniform float uPixelRatio;
uniform vec3 uDown;
uniform vec3 uAcross;
uniform float uBrightness;
uniform float uOpacity;

float progressThrough(vec3 shade, float at) {
  float start = shade.x;
  float end = shade.y;
  return clamp((at - start) / max(end - start, 0.001), 0.0, 1.0);
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uPixelRatio;
  float lowestDown = uDown.z;
  float lowestAcross = uAcross.z;
  float opacity = uOpacity * mix(1.0, lowestDown, progressThrough(uDown, css.y))
    * mix(lowestAcross, 1.0, progressThrough(uAcross, css.x));
  // The sky is drawn behind this later, so it shows through what's faded out.
  gl_FragColor = vec4(vec3(opacity * uBrightness), opacity);
}
