const float SCALE = 1.45;

// Sink the foot below the skyline on both canvases so the supports
// disappear into the horizon haze. One model unit spans 0.00145 screen heights.
vec2 needlePosition(vec2 fromHorizon) {
  return (fromHorizon + vec2(0.0, 0.038)) / SCALE;
}
