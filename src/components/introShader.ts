// Opening film: the signature waits out of focus, a flurry of sakura petals rushes across, and where it has passed the
// name is sharp. t is in seconds. res = canvas size, mark = the "Kater1" signature (white on transparent), soft = the
// same picture blurred, markSize = their pixels.
export const INTRO_SKSL = `
uniform float2 res;
uniform float2 markSize;
uniform float t;
uniform shader mark;
uniform shader soft;

const float3 SAKURA = float3(1.0, 0.64, 0.76);
const float3 PALE = float3(1.0, 0.87, 0.91);
const float3 DEEP = float3(0.93, 0.40, 0.60);

float ease(float a, float b, float x) { return smoothstep(a, b, x); }
float rnd(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }

// One sheet of petals, one petal at most in each cell (a petal never leaves its cell, so no neighbours are looked at).
// Returns colour and coverage, premultiplied.
float4 petals(float2 p, float cellSize, float2 drift, float seed, float amount) {
  float turnSheet = seed * 0.73; // each sheet lies at its own angle, so no grid shows through
  float2 moved = p - drift;
  float2 g = float2(cos(turnSheet) * moved.x - sin(turnSheet) * moved.y, sin(turnSheet) * moved.x + cos(turnSheet) * moved.y) / cellSize + seed;
  float2 id = floor(g);
  float h = rnd(id + seed);
  if (h > amount) return float4(0.0);
  float h2 = rnd(id + seed + 17.0);
  float h3 = rnd(id + seed + 41.0);
  float2 q = fract(g) - 0.5 - (float2(h2, h3) - 0.5) * 0.14;
  q.x += sin(t * (1.6 + h2) + h3 * 6.28) * 0.04;
  float a = h3 * 6.28 + t * (h2 - 0.5) * 3.2;
  q = float2(cos(a) * q.x - sin(a) * q.y, sin(a) * q.x + cos(a) * q.y) / (0.30 + 0.09 * h2);
  // the petal turns over as it falls
  float turn = 0.45 + 0.55 * abs(cos(t * (1.3 + h3 * 1.5) + h * 9.0));
  q.x /= turn;
  float y = q.y;
  if (abs(q.x) > 0.95 || abs(y) > 1.1) return float4(0.0); // outside: nothing to work out
  float width = sqrt(max(0.0, 1.0 - y * y)) * (0.60 + 0.22 * y);
  float notch = 0.94 - 0.30 * max(0.0, 1.0 - abs(q.x) * 4.5);
  float aa = 3.0 / (res.x * cellSize * 0.32);
  float cover = ease(-aa, aa, width - abs(q.x)) * ease(-aa, aa, notch - y) * ease(-1.02, -0.96, y);
  if (cover <= 0.0) return float4(0.0);
  float3 c = mix(DEEP, SAKURA, ease(-1.0, -0.1, y));
  c = mix(c, PALE, ease(0.1, 0.9, y));
  c *= 0.86 + 0.14 * turn;
  c += 0.10 * (1.0 - ease(0.0, 0.09, abs(q.x))) * (1.0 - ease(-0.2, 0.7, y));
  return float4(c * cover, cover);
}

float4 over(float4 top, float4 below) { return top + below * (1.0 - top.a); }

// coverage of the signature at p (screen widths from the centre): sharp and blurred
float2 ink(float2 p) {
  float w = 0.89;
  float2 q = p / w * markSize.x + markSize * 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > markSize.x || q.y > markSize.y) return float2(0.0);
  return float2(mark.eval(q).a, soft.eval(q).a);
}

half4 main(float2 xy) {
  float2 p = (xy - res * 0.5) / res.x;
  float3 col = float3(0.0);

  // a warm pink air behind everything
  col += float3(0.16, 0.05, 0.10) * exp(-dot(p, p) * 3.2) * ease(0.0, 0.8, t);

  // the flurry runs from the left edge of the screen to past the right one
  float front = mix(-0.75, 1.5, ease(0.70, 1.40, t));
  float tail = mix(-1.1, 1.0, ease(1.30, 2.40, t));
  float lean = p.x + p.y * 0.25;

  // 1. the signature: out of focus until the flurry reaches it, sharp once it has gone by
  float middle = mix(-0.85, 0.95, ease(0.95, 1.95, t));
  float sharp = 1.0 - ease(middle - 0.18, middle + 0.12, lean);
  float2 a = ink(p);
  float3 tint = mix(float3(1.0, 0.96, 0.97), SAKURA, ease(-0.35, 0.40, p.x + p.y));
  float3 faint = SAKURA * a.y * 0.75 * ease(0.05, 0.60, t);
  float3 clear = col + SAKURA * a.y * 0.45 * (1.0 - a.x);
  clear = mix(clear, tint, a.x);
  col = mix(col + faint, clear, sharp);

  // 2. the flurry: it sweeps in from the left, covers the screen, then blows off to the right
  if (t > 0.7 && t < 2.6) {
    float band = (1.0 - ease(front - 0.35, front, lean)) * ease(tail - 0.30, tail + 0.10, lean);
    if (band > 0.001) {
      float s = t - 0.7;
      float push = ease(1.3, 2.4, t);
      float4 flurry = petals(p, 0.27, float2(0.30 * s + 0.5 * push, 0.16 * s), 3.0, 0.96);
      if (flurry.a < 0.98) flurry = over(flurry, petals(p, 0.19, float2(0.24 * s + 0.4 * push, 0.12 * s), 11.3, 0.95));
      if (flurry.a < 0.98) flurry = over(flurry, petals(p, 0.125, float2(0.20 * s + 0.3 * push, 0.10 * s), 23.7, 0.95));
      if (flurry.a < 0.98) flurry = over(flurry, petals(p, 0.095, float2(0.15 * s + 0.24 * push, 0.08 * s), 37.1, 0.97) * 0.72);
      // a soft pink veil fills the gaps at the height of the flurry
      float veil = 0.55 * ease(0.95, 1.35, t) * (1.0 - ease(1.40, 1.95, t));
      flurry = over(flurry, float4(float3(0.42, 0.17, 0.27) * veil, veil));
      flurry *= band;
      col = flurry.rgb + col * (1.0 - flurry.a);
    }
  }

  // 3. a few petals keep falling behind and past the name
  if (t > 1.9) {
    float s = t - 1.9;
    float4 loose = petals(p, 0.27, float2(0.05 * s, 0.11 * s), 71.3, 0.22) * ease(1.9, 2.4, t);
    col = loose.rgb * 0.9 + col * (1.0 - loose.a * 0.9);
  }

  // 4. the way out: everything drifts out of focus again and dims, then the app fades in over it
  float leave = ease(2.75, 3.20, t);
  if (leave > 0.0) {
    float2 b = ink(p / (1.0 + 0.10 * leave));
    float3 haze = float3(0.16, 0.05, 0.10) * exp(-dot(p, p) * 3.2) + SAKURA * b.y * 0.8;
    col = mix(col, haze * (1.0 - 0.45 * leave), leave);
  }

  return half4(half3(min(col, float3(1.0))), 1.0);
}
`;
export const INTRO_SECONDS = 3.1;
// by now the flurry has gone and little moves: the app is built underneath from here, where a late frame cannot be seen
export const INTRO_SETTLED = 2.3;
