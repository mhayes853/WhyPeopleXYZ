// Passes through the one triangle that covers the whole viewport.

attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
