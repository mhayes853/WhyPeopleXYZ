const float SCALE = 1.45;
// Below the skyline, so the supports disappear into the horizon's haze.
const float FOOT_DEPTH = 0.038;

vec2 needlePosition(vec2 fromHorizon) {
  return (fromHorizon + vec2(0.0, FOOT_DEPTH)) / SCALE;
}
