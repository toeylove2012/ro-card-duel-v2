// Real-Time WebGL2 / PixiJS GLSL Fragment Shader for Hearthstone-Style Animated Golden Cards
// Animates static WebP card artwork (UV wave flow + metallic gold foil specular sweep + elemental glow) at 60fps
export const GOLDEN_CARD_FRAGMENT_SHADER = `
precision mediump float;
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform float uTime;
uniform vec2 uTilt;       // Pointer or device gyroscope tilt (-1..1)
uniform vec3 uElemTint;   // RO Element tint (Fire/Water/Wind/Holy/Shadow)

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec2 uv = vTextureCoord;
  // 1. Subtle breathing & flowing UV displacement inside artwork (keeps edges anchored)
  float edgeMask = sin(uv.x * 3.14159) * sin(uv.y * 3.14159);
  float wave = noise(uv * 5.0 + vec2(uTime * 0.45, -uTime * 0.65)) - 0.5;
  vec2 animUv = uv + vec2(wave * 0.012, wave * 0.016) * edgeMask;

  vec4 tex = texture2D(uSampler, animUv);

  // 2. Diagonal metallic gold foil sweep driven by time + pointer tilt
  float diag = uv.x * 1.1 + uv.y * 0.65 + uTilt.x * 0.35;
  float sweep = smoothstep(0.42, 0.50, fract(diag - uTime * 0.22)) *
                (1.0 - smoothstep(0.50, 0.58, fract(diag - uTime * 0.22)));
  vec3 goldColor = vec3(1.0, 0.84, 0.32);

  // 3. Rising golden/elemental sparkles
  float spark = smoothstep(0.92, 0.99, noise(uv * 22.0 + vec2(0.0, uTime * 1.6)));
  vec3 finalRgb = tex.rgb * vec3(1.05, 1.0, 0.88)
                + goldColor * (sweep * 0.42 + spark * 0.55)
                + uElemTint * (spark * 0.28 + (1.0 - edgeMask) * 0.14);

  gl_FragColor = vec4(finalRgb, tex.a);
}
`;
