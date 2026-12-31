// The tower itself, drawn over the view and under its rings.
uniform sampler2D uElevator;
uniform vec2 uLight; // morning, evening
// Where the needle's foot is, in pixels, and how many make one screen height.
uniform vec2 uFoot;
uniform float uHeight;

void main() {
  vec2 local = (gl_FragCoord.xy - uFoot) / uHeight;
  vec2 d = needlePosition(local);
  // Sample before branching so mip selection stays continuous across
  // transparent edges. The render spans 360 units, 346 above the piers.
  vec2 st = vec2(0.5, 0.0) + vec2(d.x, 0.346 - d.y) / 0.36;
  vec4 steel = texture2D(uElevator, st);
  gl_FragColor = vec4(0.0);
  if (steel.a == 0.0 || local.y <= 0.0) return;
  // Blue air in the shadows, with copper light catching the cladding
  // at dusk. Keep the finely spaced stays premultiplied throughout.
  steel.rgb *= vec3(0.85, 0.89, 0.93) + vec3(-0.06, 0.0, 0.06) * uLight.x
    + vec3(0.24, 0.03, -0.14) * uLight.y;
  steel.rgb += vec3(0.015, 0.055, 0.115) * steel.a;
  // Let the photograph show through the lower trusses, losing the
  // wide outer supports first and the entire platform at the skyline.
  float haze = 0.038 * smoothstep(0.028, 0.1, abs(d.x));
  gl_FragColor = steel * 0.93 * smoothstep(0.0, 0.096, local.y - haze);
}
