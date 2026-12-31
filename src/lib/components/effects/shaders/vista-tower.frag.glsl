uniform sampler2D uElevator;
uniform float uMorning;
uniform float uEvening;
uniform vec2 uNeedleFoot;
uniform float uPixelsPerScreenHeight;

const float MODEL_SIZE = 0.36;
const float MODEL_TOP = 0.346;

void main() {
  vec2 fromHorizon = (gl_FragCoord.xy - uNeedleFoot) / uPixelsPerScreenHeight;
  vec2 d = needlePosition(fromHorizon);
  // Sampled before branching, so the choice of mipmap stays continuous across
  // transparent edges.
  vec4 steel = texture2D(
    uElevator,
    vec2(0.5, 0.0) + vec2(d.x, MODEL_TOP - d.y) / MODEL_SIZE
  );
  gl_FragColor = vec4(0.0);
  if (steel.a == 0.0 || fromHorizon.y <= 0.0) return;
  steel.rgb *= vec3(0.85, 0.89, 0.93) + vec3(-0.06, 0.0, 0.06) * uMorning
    + vec3(0.24, 0.03, -0.14) * uEvening;
  vec3 blueAir = vec3(0.015, 0.055, 0.115);
  steel.rgb += blueAir * steel.a;
  float hazeOverOuterSupports = 0.038 * smoothstep(0.028, 0.1, abs(d.x));
  gl_FragColor = steel * 0.93
    * smoothstep(0.0, 0.096, fromHorizon.y - hazeOverOuterSupports);
}
