// Draws a layer kept in a texture onto the canvas, over uBox.

uniform vec4 uBox;
uniform sampler2D uLayer;
uniform float uOpacity;

void main() {
  gl_FragColor = texture2D(uLayer, (gl_FragCoord.xy - uBox.xy) / uBox.zw) * uOpacity;
}
