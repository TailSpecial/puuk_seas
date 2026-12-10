import Foundation

// Runtime-compiled Metal Shading Language source for Puuk ambient backgrounds.
// Keeping the source inline avoids static-framework CocoaPod metallib packaging
// issues; AmbientMetalLibrary compiles it off the main thread and caches one
// pipeline state per mode.
//
// Each mode is compiled as its own library (shared prelude + its fragment), so
// a compile error in one background cannot take the other backgrounds down.
enum AmbientShaders {
  static let vertexFunctionName = "ambient_vertex"
  static let lavaFragmentFunctionName = "lava_fragment"
  static let silkFragmentFunctionName = "silk_fragment"
  static let wavesFragmentFunctionName = "waves_fragment"

  static func source(for mode: AmbientMode) -> String {
    switch mode {
    case .lava: return prelude + lava
    case .silk: return prelude + silk
    case .waves: return prelude + waves
    }
  }

  static let prelude: String = #"""
#include <metal_stdlib>
using namespace metal;

// Layout must match AmbientUniforms in AmbientRenderer.swift (112 bytes, 7 x float4):
//   offset   0: resPlay    = (widthPx, heightPx, play, 0)
//   offset  16: motion     = (time, energy, pulse, beatAge)
//   offset  32: primary    = (r, g, b, 1)
//   offset  48: highlight  = (r, g, b, 1)
//   offset  64: deep       = (r, g, b, 1)
//   offset  80: adjacent   = (r, g, b, 1)
//   offset  96: base       = (r, g, b, 1)
struct AmbientUniforms {
  float4 resPlay;
  float4 motion;
  float4 primary;
  float4 highlight;
  float4 deep;
  float4 adjacent;
  float4 base;
};

struct VertexOut {
  float4 position [[position]];
};

constant float2 kFullscreenTriangle[3] = {
  float2(-1.0f, -1.0f),
  float2( 3.0f, -1.0f),
  float2(-1.0f,  3.0f)
};

vertex VertexOut ambient_vertex(uint vid [[vertex_id]]) {
  VertexOut out;
  out.position = float4(kFullscreenTriangle[vid], 0.0f, 1.0f);
  return out;
}

static inline float glsl_mod(float x, float y) {
  return x - y * floor(x / y);
}

static inline float puuk_hash(float2 p) {
  return fract(sin(dot(p, float2(127.1f, 311.7f))) * 43758.5453f);
}

static inline float puuk_noise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  float2 u = f * f * (3.0f - 2.0f * f);
  return mix(
    mix(puuk_hash(i), puuk_hash(i + float2(1.0f, 0.0f)), u.x),
    mix(puuk_hash(i + float2(0.0f, 1.0f)), puuk_hash(i + float2(1.0f, 1.0f)), u.x),
    u.y
  );
}

static inline float puuk_fbm(float2 p) {
  float v = 0.0f;
  float a = 0.5f;
  for (int i = 0; i < 5; i++) {
    v += a * puuk_noise(p);
    p = p * 2.02f + float2(1.7f, 9.2f);
    a *= 0.5f;
  }
  return v;
}

static inline float3 puuk_finish(float3 c, float2 vUv, float2 fragCoord, float uTime) {
  // MSL smoothstep is undefined when edge0 >= edge1; 1 - smoothstep(0.3, 1.3, d)
  // is algebraically identical to GLSL smoothstep(1.3, 0.3, d).
  float dist = length((vUv - float2(0.5f, 0.42f)) * float2(1.0f, 1.15f));
  float vig = 1.0f - smoothstep(0.3f, 1.3f, dist);
  c *= mix(0.5f, 1.0f, vig);
  c *= mix(1.0f, 0.35f, smoothstep(0.62f, 1.0f, vUv.y));
  c += (puuk_hash(fragCoord + float2(fract(uTime * 7.0f))) - 0.5f) / 255.0f;
  return clamp(c, float3(0.0f), float3(1.0f));
}
"""#

  static let lava: String = #"""

static inline float3 puuk_ball_col(int i, constant AmbientUniforms &u) {
  if (i == 0) return u.primary.rgb;
  if (i == 1) return u.highlight.rgb;
  if (i == 2) return u.adjacent.rgb;
  if (i == 3) return u.deep.rgb * 1.6f;
  if (i == 4) return u.primary.rgb * 0.85f;
  return u.adjacent.rgb * 0.8f;
}

fragment float4 lava_fragment(VertexOut in [[stage_in]],
                              constant AmbientUniforms &u [[buffer(0)]]) {
  float2 res = max(u.resPlay.xy, float2(1.0f));
  float2 vUv = in.position.xy / res;
  float a = res.x / res.y;
  float2 p = float2(vUv.x * a, vUv.y);
  float t = u.motion.x;
  float energy = u.motion.y;
  float pulse = u.motion.z;

  float f = 0.0f;
  float3 cs = float3(0.0f);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float2 ctr = float2(
      (0.5f + 0.4f * sin(t * (0.11f + 0.03f * fi) + fi * 2.1f)) * a,
      0.4f + 0.32f * sin(t * (0.09f + 0.025f * fi) + fi * 1.3f)
    );
    float r = (0.12f + 0.03f * glsl_mod(fi, 3.0f)) * (1.0f + 0.2f * energy + 0.16f * pulse);
    float d = length(p - ctr);
    float k = (r * r) / (d * d + 0.0001f);
    f += k;
    cs += puuk_ball_col(i, u) * k;
  }

  float3 bcol = cs / max(f, 0.0001f);
  float body = smoothstep(0.7f, 1.4f, f);
  float rim = smoothstep(1.0f, 1.2f, f) - smoothstep(1.5f, 2.6f, f);
  float3 bg = mix(u.base.rgb * 1.2f, float3(0.0f), smoothstep(0.15f, 1.0f, vUv.y));
  float3 col = mix(bg, bcol * (0.72f + 0.35f * energy), body * 0.9f);
  col += bcol * smoothstep(0.15f, 0.8f, f) * 0.2f;
  col += u.highlight.rgb * rim * 0.14f;
  return float4(puuk_finish(col, vUv, in.position.xy, t), 1.0f);
}
"""#

  static let silk: String = #"""

fragment float4 silk_fragment(VertexOut in [[stage_in]],
                              constant AmbientUniforms &u [[buffer(0)]]) {
  float2 res = max(u.resPlay.xy, float2(1.0f));
  float2 vUv = in.position.xy / res;
  float a = res.x / res.y;
  float2 p = float2(vUv.x * a, vUv.y) * 1.7f;
  float t = u.motion.x;
  float energy = u.motion.y;
  float pulse = u.motion.z;

  float2 w1 = float2(
    puuk_fbm(p + float2(0.0f, t * 0.06f)),
    puuk_fbm(p + float2(5.2f, 1.3f) - float2(t * 0.05f))
  );
  float2 w2 = float2(
    puuk_fbm(p + 3.0f * w1 + float2(1.7f, 9.2f) + float2(t * 0.04f)),
    puuk_fbm(p + 3.0f * w1 + float2(8.3f, 2.8f))
  );
  float f = puuk_fbm(p + 3.5f * w2);

  float3 col = mix(u.base.rgb, u.deep.rgb, smoothstep(0.1f, 0.6f, f));
  col = mix(col, u.primary.rgb, smoothstep(0.35f, 0.9f, length(w1)) * 0.75f);
  col = mix(col, u.adjacent.rgb, 0.35f * smoothstep(0.4f, 0.9f, w2.x));
  col = mix(col, u.highlight.rgb, smoothstep(0.55f, 0.95f, f) * (0.3f + 0.4f * energy + 0.35f * pulse));
  return float4(puuk_finish(col, vUv, in.position.xy, t), 1.0f);
}
"""#

  // Layered sine waves with two glowing crest lines, after the approved
  // 390x844 "Waves" sketch. Lengths are in points (the drawable is 1x) and
  // scale with the view height; one wave period spans the view width.
  static let waves: String = #"""

constant float kTwoPi = 6.2831853f;

// Signed vertical distance from a drifting sine crest, divided by the slope
// term so strokes keep an even thickness on steep parts of the wave.
static inline float puuk_wave_dist(float2 frag, float width, float baseY, float amp,
                                   float cycles, float phase) {
  float k = kTwoPi / width;
  float arg = k * frag.x + kTwoPi * cycles + phase;
  float slope = amp * k * cos(arg);
  return (frag.y - (baseY + amp * sin(arg))) / sqrt(1.0f + slope * slope);
}

// 0 above the crest, 1 below it, with a one-point soft edge.
static inline float puuk_wave_fill(float d) {
  return smoothstep(-1.0f, 1.0f, d);
}

// Bright stroke plus a soft halo around a crest line.
static inline float puuk_wave_line(float d, float halfWidth, float glowRadius) {
  float ad = abs(d);
  float core = 1.0f - smoothstep(halfWidth - 0.5f, halfWidth + 0.75f, ad);
  float halo = exp(-(ad * ad) / (2.0f * glowRadius * glowRadius));
  return core + 0.55f * halo;
}

fragment float4 waves_fragment(VertexOut in [[stage_in]],
                               constant AmbientUniforms &u [[buffer(0)]]) {
  float2 res = max(u.resPlay.xy, float2(1.0f));
  float2 frag = in.position.xy;
  float2 vUv = frag / res;
  float t = u.motion.x;
  float energy = u.motion.y;
  float pulse = u.motion.z;
  float play = u.resPlay.z;

  float s = res.y / 844.0f;
  float swell = 1.0f + 0.35f * energy + 0.45f * pulse;
  float glow = mix(0.75f, 1.0f, play) * (0.85f + 0.35f * energy + 0.5f * pulse);

  // A band of the cover colour behind the waves, fading to the dark base.
  float band = smoothstep(0.0f, 0.38f, vUv.y) * (1.0f - smoothstep(0.38f, 0.7f, vUv.y));
  float3 col = mix(u.base.rgb, u.primary.rgb, 0.22f * band);

  // Three filled swells drifting in alternate directions and slowly bobbing.
  float bob1 = 7.0f * s * sin(t * kTwoPi / 4.05f);
  float bob2 = -7.0f * s * sin(t * kTwoPi / 4.95f + 1.1f);
  float bob3 = 7.0f * s * sin(t * kTwoPi / 3.6f + 2.3f);
  float d1 = puuk_wave_dist(frag, res.x, 289.0f * s + bob1, 30.0f * s * swell, t * 0.139f, 0.0f);
  float d2 = puuk_wave_dist(frag, res.x, 315.0f * s + bob2, 25.0f * s * swell, -t * 0.106f, 1.3f);
  float d3 = puuk_wave_dist(frag, res.x, 349.0f * s + bob3, 22.0f * s * swell, t * 0.185f, 2.4f);
  col = mix(col, u.primary.rgb, 0.30f * glow * puuk_wave_fill(d1));
  col = mix(col, u.adjacent.rgb, 0.34f * glow * puuk_wave_fill(d2));
  float3 floorCol = mix(u.base.rgb * 0.6f, u.primary.rgb, 0.22f);
  col = mix(col, floorCol, puuk_wave_fill(d3));

  // Two glowing crest lines on top; the second one is inverted and fainter.
  float3 lineCol1 = mix(u.highlight.rgb, float3(1.0f), 0.25f);
  float3 lineCol2 = mix(u.highlight.rgb, float3(1.0f), 0.4f);
  float d4 = puuk_wave_dist(frag, res.x, 300.0f * s, 25.0f * s * swell, -t * 0.171f, 0.6f);
  float d5 = puuk_wave_dist(frag, res.x, 322.0f * s, 20.0f * s * swell, t * 0.123f, 3.34f);
  float l1 = puuk_wave_line(d4, 1.0f, 5.0f);
  float l2 = puuk_wave_line(d5, 0.75f, 3.5f) * 0.6f;
  col += (lineCol1 * l1 + lineCol2 * l2) * glow;
  col += u.primary.rgb * (exp(-(d4 * d4) / 800.0f) * 0.12f + exp(-(d5 * d5) / 450.0f) * 0.06f) * glow;

  return float4(puuk_finish(col, vUv, frag, t), 1.0f);
}
"""#
}
