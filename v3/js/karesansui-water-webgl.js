/**
 * GOSHU KOHSAN v3 — UNIFIED WEBGL2 KARESANSUI 3D QUARTZ SAND,
 * RECESSED STREAM & BAMBOO-SHADOW SANCTUARY POND ENGINE (#version 300 es)
 */

const FULLSCREEN_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const KOI_MESH_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aSpineUV; // x = station [0..1] snout->tail, y = side [-1..1]

uniform vec2 uViewport;
uniform float uScrollY;
uniform vec2 uSpinePts[42];    // Document pixel coordinates along 42 vertebral stations
uniform float uHalfWidth;      // Fish half-width in CSS px
uniform float uSpriteCol;      // [0, 1, 2, 3] column in koi-sheet.webp
uniform float uShadowPass;     // 1.0 = benthic shadow pass, 0.0 = lit dorsal body pass
uniform vec2 uShadowOffset;    // Directional sun shadow offset on streambed (px)
uniform float uBodyRoll;       // Banking roll angle during turns [-1..1]
uniform float uDepthScale;     // Individual fish scale factor

out vec2 vTexUv;
out vec2 vLocalUv;
out vec2 vDocPos;
out float vRollLight;

void main() {
  float s = clamp(aSpineUV.x, 0.0, 1.0);
  float side = aSpineUV.y;

  float fIdx = s * 41.0;
  int i0 = clamp(int(floor(fIdx)), 0, 41);
  int i1 = clamp(i0 + 1, 0, 41);
  float frac = fIdx - float(i0);

  vec2 center = mix(uSpinePts[i0], uSpinePts[i1], frac);

  int t0 = max(0, i0 - 1);
  int t1 = min(41, i0 + 2);
  vec2 tang = uSpinePts[t1] - uSpinePts[t0];
  float tLen = length(tang);
  vec2 dir = tLen > 1e-4 ? (tang / tLen) : vec2(0.0, -1.0);
  vec2 perp = vec2(-dir.y, dir.x);

  float bankWidth = 1.0 - abs(uBodyRoll) * 0.08 * (1.0 - abs(s - 0.4));
  float w = uHalfWidth * uDepthScale * bankWidth;
  if (uShadowPass > 0.5) {
    w *= 1.07;
  }

  vec2 worldPos = center + perp * (side * w);
  if (uShadowPass > 0.5) {
    worldPos += uShadowOffset;
  }

  vec2 screenPx = vec2(worldPos.x, worldPos.y - uScrollY);
  vec2 ndc = vec2(
    (screenPx.x / uViewport.x) * 2.0 - 1.0,
    1.0 - (screenPx.y / uViewport.y) * 2.0
  );

  gl_Position = vec4(ndc, 0.0, 1.0);

  float cellU = clamp(0.5 + side * 0.47, 0.008, 0.992);
  float atlasU = (uSpriteCol + cellU) * 0.25;
  float atlasV = mix(0.042, 0.958, s);

  vTexUv = vec2(atlasU, atlasV);
  vLocalUv = vec2(s, side);
  vDocPos = worldPos;

  vec2 sun2D = normalize(vec2(-0.62, -0.53));
  float sideSun = dot(perp * side, sun2D);
  vRollLight = sideSun * 0.14 + uBodyRoll * side * 0.10;
}
`;

const KOI_MESH_FRAG = `#version 300 es
precision highp float;

in vec2 vTexUv;
in vec2 vLocalUv;
in vec2 vDocPos;
in float vRollLight;

uniform sampler2D uKoiTex;
uniform float uShadowPass;
uniform float uTime;
uniform float uOpacity;

out vec4 fragColor;

float causticPattern(vec2 p, float t) {
  vec2 uv = p * 0.022;
  float a = sin(uv.x * 2.7 + t * 1.6 + cos(uv.y * 2.3 - t * 1.2));
  float b = cos(uv.x * 2.1 - uv.y * 2.9 + t * 1.35);
  float c = 1.0 - abs(a + b) * 0.5;
  return pow(clamp(c, 0.0, 1.0), 4.5);
}

void main() {
  vec4 tex = texture(uKoiTex, vTexUv);
  if (tex.a < 0.015) discard;

  if (uShadowPass > 0.5) {
    float core = smoothstep(0.02, 0.72, tex.a);
    float shAlpha = core * 0.35 * uOpacity;
    vec3 shCol = vec3(0.014, 0.072, 0.080);
    fragColor = vec4(shCol * shAlpha, shAlpha);
    return;
  }

  float side = vLocalUv.y;
  float trunkMask = smoothstep(0.95, 0.30, abs(side));
  float clampedSide = clamp(side * 1.15, -1.0, 1.0);
  float dorsalDome = sqrt(max(0.0, 1.0 - clampedSide * clampedSide));

  vec3 rgb = tex.rgb;
  rgb *= (0.91 + 0.13 * dorsalDome + vRollLight);
  rgb = mix(rgb, rgb * vec3(0.88, 0.98, 0.99), 0.17);

  float caus = causticPattern(vDocPos, uTime);
  rgb += vec3(0.92, 0.99, 1.0) * caus * 0.15 * trunkMask;

  float sheen = pow(max(0.0, dorsalDome + vRollLight * 1.4), 7.0) * trunkMask;
  rgb += vec3(1.0, 0.99, 0.96) * sheen * 0.09;

  float outA = tex.a * uOpacity;
  fragColor = vec4(rgb * outA, outA);
}
`;

const WORLD_COMPOSITE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSandGrainTex;
uniform sampler2D uPebbleTex;
uniform sampler2D uPondTex;
uniform sampler2D uKoiFboTex;
uniform sampler2D uStreamLut;

uniform vec2 uViewport;
uniform float uDocWidth;
uniform float uScrollY;
uniform float uTime;

uniform float uStreamStartY;
uniform float uStreamEndY;
uniform vec4 uHeadwaters;     // (cx, cy, hw, hh)
uniform float uHeadRadius;
uniform vec4 uPondRect;       // (left, top, right, bottom)
uniform vec2 uPondTexAspect;  // (texWidth / texHeight, 1.0)

// 5 ZLD architectural units: (cx, cy, hw, hh), negative hh => circle radius = abs(hh)
uniform vec4 uZldBoxes[5];

// Calm troweled sand reading zones under typography & project cards
uniform int uCalmCount;
uniform vec4 uCalmZones[20];

// Interactive circular dispersive ripples: (docX, docY, birthTime, amplitude)
uniform vec4 uRipples[20];
// Floating golden bio-nutrient granules: (docX, docY, lifeRemaining, seed)
uniform vec4 uGranules[8];

const vec3 SUN_DIR = normalize(vec3(-0.62, -0.53, 0.58));

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  // Quintic C2 smooth interpolation prevents C0 normal-map derivative grid lines!
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.55 * vnoise(p);
  p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03;
  v += 0.30 * vnoise(p);
  p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.05;
  v += 0.15 * vnoise(p);
  return v;
}

float sdRoundBox(vec2 p, vec2 c, vec2 b, float r) {
  vec2 q = abs(p - c) - max(vec2(0.0), b - vec2(r));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

vec4 sampleStreamSpline(float docY) {
  float v = clamp((docY - uStreamStartY) / max(1.0, uStreamEndY - uStreamStartY), 0.0, 1.0);
  vec4 raw = texture(uStreamLut, vec2(v, 0.5));
  return vec4(
    raw.r * uDocWidth,
    (raw.g / 2.5) * uDocWidth,
    raw.b,
    raw.a * 2.0 - 1.0
  );
}

float evalUpperWaterSDF(vec2 docPos, out float outRiffle, out vec2 outFlowDir) {
  float dHead = sdRoundBox(
    docPos,
    uHeadwaters.xy,
    max(vec2(16.0), uHeadwaters.zw - vec2(6.0)),
    uHeadRadius
  );

  vec4 cSample = sampleStreamSpline(docPos.y);
  outRiffle = cSample.z;
  outFlowDir = normalize(vec2(cSample.w, 0.76));

  float dStream = 1e5;
  if (docPos.y >= uStreamStartY - 220.0 && docPos.y <= uStreamEndY + 240.0) {
    float stepY = 34.0;
    float baseY = docPos.y - 6.0 * stepY;
    vec4 prevS = sampleStreamSpline(baseY);
    vec2 prevP = vec2(prevS.x, clamp(baseY, uStreamStartY, uStreamEndY));
    float prevR = prevS.y;

    for (int i = 1; i <= 12; i++) {
      float y = baseY + float(i) * stepY;
      vec4 curS = sampleStreamSpline(y);
      vec2 curP = vec2(curS.x, clamp(y, uStreamStartY, uStreamEndY));
      float curR = curS.y;

      vec2 pa = docPos - prevP;
      vec2 ba = curP - prevP;
      float ba2 = dot(ba, ba);
      float h = ba2 > 1e-3 ? clamp(dot(pa, ba) / ba2, 0.0, 1.0) : 0.0;
      float r = mix(prevR, curR, h);
      float d = length(pa - ba * h) - r;
      if (d < dStream) {
        dStream = d;
        outRiffle = curS.z;
      }
      prevP = curP;
      prevR = curR;
    }
  }

  // Smooth C-infinity trigonometric shoreline micro-undulation (zero grid artifacts in 3D sand normals)
  float bankOrganic = sin(docPos.y * 0.041 + docPos.x * 0.019) * 1.8
                    + cos(docPos.y * 0.083 - docPos.x * 0.037) * 0.9;
  return smin(dHead, dStream, 32.0) + bankOrganic;
}

float evalZldObstacleSDF(vec2 p) {
  float dMin = 1e5;
  for (int i = 0; i < 5; i++) {
    vec4 b = uZldBoxes[i];
    if (b.z <= 1.0) continue;
    float d;
    if (b.w < 0.0) {
      d = length(p - b.xy) - abs(b.w);
    } else {
      d = sdRoundBox(p, b.xy, b.zw, 14.0);
    }
    dMin = min(dMin, d);
  }
  return dMin;
}

float evalCalmSandMask(vec2 p) {
  float dMin = 1e5;
  for (int i = 0; i < 20; i++) {
    if (i >= uCalmCount) break;
    vec4 z = uCalmZones[i];
    float d = sdRoundBox(p, z.xy, z.zw, 26.0);
    dMin = min(dMin, d);
  }
  return 1.0 - smoothstep(-14.0, 38.0, dMin);
}

float rakeProfile(float phaseRad) {
  float c = 0.5 + 0.5 * cos(phaseRad);
  return pow(c, 1.38);
}

float evalRakeHeight(vec2 p, float dObstacle, float calmMask) {
  const float PITCH = 13.5;
  const float TAU = 6.2831853;

  // 1. Concentric Marumon ring ridges around ZLD concrete tanks & stream shoreline
  float maruPhase = (dObstacle / PITCH) * TAU;
  float maruEnv = smoothstep(1.0, 9.0, dObstacle) * (1.0 - smoothstep(68.0, 118.0, dObstacle));
  float hMaru = rakeProfile(maruPhase);

  // 2. Full-courtyard Samon meandering wave garden ridges
  float swayA = 58.0 * sin(p.y * 0.0068 + 0.7) + 27.0 * cos(p.y * 0.0145 - p.x * 0.0028);
  float swayB = 22.0 * sin(p.y * 0.023 + p.x * 0.0052);
  float waveCoord = p.x + swayA + swayB;

  float ribbonCycle = mod(waveCoord, PITCH * 10.0) / (PITCH * 10.0);
  float ribbonGate = smoothstep(0.02, 0.11, ribbonCycle) * (1.0 - smoothstep(0.73, 0.85, ribbonCycle));
  float hSamon = mix(
    0.42 + 0.16 * rakeProfile((waveCoord / (PITCH * 2.0)) * TAU),
    rakeProfile((waveCoord / PITCH) * TAU),
    ribbonGate
  );

  float hMacro = mix(hSamon, hMaru, maruEnv);
  float amp = mix(1.0, 0.13, calmMask);
  return hMacro * amp;
}

vec3 renderKaresansuiSand(vec2 docPos, float wSdf) {
  float dZld = evalZldObstacleSDF(docPos);
  float dObs = min(max(0.0, wSdf), max(0.0, dZld));
  float calmMask = evalCalmSandMask(docPos);

  vec3 g1 = texture(uSandGrainTex, docPos / 236.0).rgb;
  vec2 rotUv = mat2(0.866, -0.5, 0.5, 0.866) * (docPos / 137.0) + vec2(0.37, 0.61);
  vec3 g2 = texture(uSandGrainTex, rotUv).rgb;
  vec3 mineralAlbedo = mix(g1, g2, 0.42);
  mineralAlbedo = clamp(mineralAlbedo * 1.055 + vec3(0.022, 0.020, 0.016), 0.0, 1.0);

  const float EPS = 1.45;
  float hC = evalRakeHeight(docPos, dObs, calmMask);

  float tmpR, tmpR2;
  vec2 tmpF, tmpF2;
  float wSdfX = evalUpperWaterSDF(docPos + vec2(EPS, 0.0), tmpR, tmpF);
  float wSdfY = evalUpperWaterSDF(docPos + vec2(0.0, EPS), tmpR2, tmpF2);
  float dObsX = min(max(0.0, wSdfX), max(0.0, evalZldObstacleSDF(docPos + vec2(EPS, 0.0))));
  float dObsY = min(max(0.0, wSdfY), max(0.0, evalZldObstacleSDF(docPos + vec2(0.0, EPS))));

  float gX = dot(texture(uSandGrainTex, (docPos + vec2(EPS, 0.0)) / 236.0).rgb, vec3(0.3333));
  float gY = dot(texture(uSandGrainTex, (docPos + vec2(0.0, EPS)) / 236.0).rgb, vec3(0.3333));

  float totC = hC + (dot(g1, vec3(0.3333)) - 0.88) * 0.44;
  float totX = evalRakeHeight(docPos + vec2(EPS, 0.0), dObsX, calmMask) + (gX - 0.88) * 0.44;
  float totY = evalRakeHeight(docPos + vec2(0.0, EPS), dObsY, calmMask) + (gY - 0.88) * 0.44;

  // Raised sand-and-stone shoulder lip right at the recessed stream rim
  float bankLipC = exp(-pow(max(0.0, wSdf - 4.5) / 5.5, 2.0)) * 0.55;
  float bankLipX = exp(-pow(max(0.0, wSdfX - 4.5) / 5.5, 2.0)) * 0.55;
  float bankLipY = exp(-pow(max(0.0, wSdfY - 4.5) / 5.5, 2.0)) * 0.55;

  float dhdx = ((totX + bankLipX) - (totC + bankLipC)) / EPS;
  float dhdy = ((totY + bankLipY) - (totC + bankLipC)) / EPS;

  vec3 N = normalize(vec3(-dhdx * 2.55, -dhdy * 2.55, 1.0));
  float ndotl = clamp(dot(N, SUN_DIR), 0.0, 1.0);
  float sunDelta = ndotl - SUN_DIR.z;

  float grooveDepth = (1.0 - hC) * mix(1.0, 0.14, calmMask);
  vec3 sunlitQuartz = mineralAlbedo * (1.0 + max(0.0, sunDelta) * 0.42);
  vec3 troughShadowTone = mineralAlbedo * vec3(0.71, 0.70, 0.68);

  float shadeMix = clamp(-sunDelta * 1.45 + grooveDepth * 0.34, 0.0, 0.92);
  vec3 sandCol = mix(sunlitQuartz, troughShadowTone, shadeMix);

  float sparkleNoise = hash21(floor(docPos * 0.85));
  float crystalGlint = step(0.986, sparkleNoise) * max(0.0, ndotl - 0.52) * 0.24;
  sandCol += vec3(1.0, 0.99, 0.96) * crystalGlint;

  // Damp mineral darkening along the immediate stream embankment
  float dampRim = 1.0 - smoothstep(0.0, 13.5, max(0.0, wSdf));
  sandCol *= mix(1.0, 0.77, dampRim * 0.82);

  // Soft oblique NW-to-SE architectural drop shadow cast by the 5 raised ZLD concrete units
  float dZldSun = evalZldObstacleSDF(docPos - vec2(17.0, 14.5));
  float zldCastShadow = (1.0 - smoothstep(-2.0, 13.0, dZldSun)) * smoothstep(-2.0, 4.0, dZld);
  sandCol *= mix(1.0, 0.76, zldCastShadow);

  return sandCol;
}

vec3 evalWaterSurfaceNormal(vec2 docPos, vec2 flowDir, float riffle, out float outRippleH) {
  float t = uTime;
  vec2 p1 = docPos * 0.026 - flowDir * (t * (1.35 + riffle * 0.9));
  vec2 p2 = mat2(0.8, -0.6, 0.6, 0.8) * (docPos * 0.054) - flowDir * (t * 2.05) + vec2(t * 0.35, -t * 0.28);

  float h0 = fbm2(p1);
  float hX = fbm2(p1 + vec2(0.07, 0.0)) * 0.65 + vnoise(p2 + vec2(0.11, 0.0)) * 0.35;
  float hY = fbm2(p1 + vec2(0.0, 0.07)) * 0.65 + vnoise(p2 + vec2(0.0, 0.11)) * 0.35;
  float hBase = h0 * 0.65 + vnoise(p2) * 0.35;

  float amp = 0.24 + riffle * 0.22;
  vec2 grad = vec2(hX - hBase, hY - hBase) * (amp * 9.0);

  float ripSum = 0.0;
  for (int i = 0; i < 20; i++) {
    vec4 rp = uRipples[i];
    if (rp.w <= 0.001) continue;
    float age = t - rp.z;
    if (age < 0.0 || age > 3.2) continue;
    vec2 d = docPos - rp.xy;
    float r = length(d);
    float front = age * 118.0;
    float env = exp(-abs(r - front) * 0.036) * exp(-age * 1.18) * rp.w;
    if (env > 0.001 && r > 1.0) {
      float phase = (r - front) * 0.21;
      ripSum += sin(phase) * env;
      grad += (d / r) * (cos(phase) * env * 0.38);
    }
  }

  outRippleH = ripSum;
  return normalize(vec3(-grad.x, -grad.y, 1.0));
}

float evalSolarCaustics(vec2 p, float t) {
  vec2 uv1 = p * 0.017 + vec2(-t * 0.32, -t * 0.48);
  vec2 uv2 = mat2(0.72, -0.69, 0.69, 0.72) * (p * 0.023) + vec2(t * 0.27, -t * 0.39);
  float w1 = abs(sin(uv1.x * 3.1 + cos(uv1.y * 2.8)) + cos(uv1.y * 3.3 - sin(uv1.x * 2.5)));
  float w2 = abs(cos(uv2.x * 2.9 - sin(uv2.y * 3.1)) + sin(uv2.y * 2.7 + cos(uv2.x * 3.0)));
  float ridge = 1.0 - clamp(min(w1, w2) * 0.68, 0.0, 1.0);
  return pow(ridge, 3.6);
}

void main() {
  vec2 screenPx = vec2(vUv.x * uViewport.x, (1.0 - vUv.y) * uViewport.y);
  vec2 docPos = vec2(screenPx.x, screenPx.y + uScrollY);

  float riffle = 0.0;
  vec2 flowDir = vec2(0.0, 1.0);
  float wSdf = evalUpperWaterSDF(docPos, riffle, flowDir);

  float pondMix = 0.0;
  vec3 pondBaseRgb = vec3(0.05, 0.22, 0.22);
  vec2 pondUv = vec2(0.5);
  float bambooCanopy = 0.0;
  float bambooShadow = 0.0;
  float pondMossRim = 0.0;

  if (docPos.y > uPondRect.y - 110.0) {
    // Extend pond UV vertical mapping 115px above uPondRect.y so organic boulder shoreline
    // always samples real mossy boulders inside [0.05..0.22] and NEVER hits clamp-to-edge streaking!
    float pondMapTop = uPondRect.y - 115.0;
    float pondW = max(1.0, uPondRect.z - uPondRect.x);
    float pondH = max(1.0, uPondRect.w - pondMapTop);
    vec2 rawPuv = vec2((docPos.x - uPondRect.x) / pondW, (docPos.y - pondMapTop) / pondH);

    float boxAspect = pondW / pondH;
    float imgAspect = max(0.5, uPondTexAspect.x);
    vec2 coverScale = boxAspect > imgAspect
      ? vec2(1.0, imgAspect / boxAspect)
      : vec2(boxAspect / imgAspect, 1.0);
    // Anchor top edge (v=0) cleanly so mossy top boulders sit right at the shoreline threshold
    pondUv = clamp(vec2((rawPuv.x - 0.5) * coverScale.x + 0.5, rawPuv.y * coverScale.y + 0.015), 0.004, 0.996);

    pondBaseRgb = texture(uPondTex, pondUv).rgb;

    // Organic boulder-sculpted shoreline transition (strictly inside valid pondUv > 0.04!)
    float boulderNoise = (fbm2(docPos * 0.017) - 0.5) * 52.0 + (vnoise(docPos * 0.052) - 0.5) * 18.0;
    float stoneDarkness = (0.54 - dot(pondBaseRgb, vec3(0.333))) * 34.0;
    // Across the open stream mouth (wSdf < 0), transition deeper down inside the pond water so stream cascades OVER the threshold seamlessly!
    float inMouth = 1.0 - smoothstep(-28.0, 36.0, wSdf);
    float bankShoreY = uPondRect.y + 16.0 + boulderNoise - stoneDarkness;
    float mouthCascadeY = uPondRect.y + 88.0 + boulderNoise * 0.35;
    float organicTopY = mix(bankShoreY, mouthCascadeY, inMouth);

    pondMix = smoothstep(organicTopY - 24.0, organicTopY + 34.0, docPos.y);

    // Overhanging vibrant green bamboo leaves at upper-right and lower-right corners
    float urZone = smoothstep(0.53, 0.64, pondUv.x) * (1.0 - smoothstep(0.42, 0.58, pondUv.y));
    float lrZone = smoothstep(0.72, 0.82, pondUv.x) * smoothstep(0.75, 0.87, pondUv.y);
    float bambooRegion = clamp(urZone + lrZone, 0.0, 1.0);

    float greenExcess = pondBaseRgb.g - max(pondBaseRgb.r * 0.90, pondBaseRgb.b * 1.04);
    bambooCanopy = pondMix * bambooRegion * smoothstep(0.042, 0.135, greenExcess);

    vec2 sunOffUv = vec2(22.0 / pondW, 18.0 / pondH) * coverScale;
    vec2 shUv = clamp(pondUv - sunOffUv, 0.002, 0.998);
    vec3 shSample = texture(uPondTex, shUv).rgb;
    float shGreen = shSample.g - max(shSample.r * 0.90, shSample.b * 1.04);
    float shRegion = smoothstep(0.51, 0.63, shUv.x) * (1.0 - smoothstep(0.45, 0.61, shUv.y))
                   + smoothstep(0.70, 0.81, shUv.x) * smoothstep(0.73, 0.86, shUv.y);
    bambooShadow = pondMix * clamp(shRegion, 0.0, 1.0) * smoothstep(0.045, 0.14, shGreen) * (1.0 - bambooCanopy);

    float outerBorder = (1.0 - smoothstep(0.06, 0.22, pondUv.y))
                      + (1.0 - smoothstep(0.04, 0.16, pondUv.x))
                      + smoothstep(0.84, 0.96, pondUv.x);
    float mossHue = pondBaseRgb.g - pondBaseRgb.b;
    pondMossRim = clamp(outerBorder, 0.0, 1.0) * smoothstep(-0.02, 0.09, mossHue) * (1.0 - bambooCanopy);
  }

  vec3 finalRgb = vec3(0.92, 0.90, 0.86);
  if (pondMix < 0.998 && wSdf > -4.0) {
    finalRgb = renderKaresansuiSand(docPos, wSdf);
    float mossEdgeDamp = pondMix * (1.0 - pondMix) * 4.0;
    finalRgb *= mix(1.0, 0.72, mossEdgeDamp * 0.65);
  }

  float inStreamWater = 1.0 - smoothstep(-2.2, 1.4, wSdf);
  float waterPresence = max(inStreamWater, pondMix);

  if (waterPresence > 0.002) {
    float rippleH = 0.0;
    float localRiffle = mix(riffle, 0.10, pondMix);
    vec2 localFlow = mix(flowDir, normalize(vec2(-0.25, 0.35)), pondMix);
    vec3 waterN = evalWaterSurfaceNormal(docPos, localFlow, localRiffle, rippleH);

    float openWaterMask = mix(1.0, clamp(1.0 - pondMossRim * 0.88 - bambooCanopy, 0.0, 1.0), pondMix);
    vec2 refrPx = waterN.xy * (16.0 + localRiffle * 8.0) * openWaterMask;

    vec3 streamCol = vec3(0.0);
    if (pondMix < 0.995) {
      float depthNorm = clamp(-wSdf / 54.0, 0.0, 1.0);
      vec2 pebUv = (docPos + refrPx * (0.55 + 0.45 * depthNorm)) / 270.0;
      vec3 pebbles = texture(uPebbleTex, pebUv).rgb;

      float innerSlope = 1.0 - smoothstep(0.0, 13.5, -wSdf);
      vec3 wetBankStone = mix(pebbles * 0.82, vec3(0.32, 0.33, 0.31), innerSlope * 0.68);

      float dRtmp;
      vec2 dFtmp;
      float wSdfSunBed = evalUpperWaterSDF(docPos - vec2(19.0, 16.0), dRtmp, dFtmp);
      float bankBedShadow = smoothstep(-5.0, 6.0, wSdfSunBed);

      vec3 shallowTint = wetBankStone * vec3(0.84, 0.96, 0.97) + vec3(0.015, 0.045, 0.048);
      vec3 deepEmerald = wetBankStone * vec3(0.30, 0.64, 0.68) + vec3(0.018, 0.125, 0.142);
      streamCol = mix(shallowTint, deepEmerald, smoothstep(0.0, 0.92, depthNorm));

      streamCol *= mix(1.0, 0.64, bankBedShadow * 0.88);
      float seSunSlope = innerSlope * (1.0 - bankBedShadow);
      streamCol += vec3(0.10, 0.11, 0.09) * seSunSlope;

      float caus = evalSolarCaustics(docPos + refrPx * 0.6, uTime);
      streamCol += vec3(0.76, 0.98, 1.0) * caus * (0.19 * (0.35 + 0.65 * depthNorm)) * (1.0 - bankBedShadow * 0.65);

      float cascadeZone = smoothstep(0.68, 0.96, riffle);
      if (cascadeZone > 0.01) {
        float foamN = fbm2(docPos * vec2(0.065, 0.032) - flowDir * uTime * 3.1);
        float foamLace = smoothstep(0.58, 0.84, foamN + rippleH * 0.2) * cascadeZone * smoothstep(4.0, 22.0, -wSdf);
        streamCol = mix(streamCol, vec3(0.92, 0.98, 0.99), foamLace * 0.52);
      }
    }

    vec3 pondCol = pondBaseRgb;
    if (pondMix > 0.005) {
      vec2 windPx = vec2(
        sin(uTime * 1.35 + docPos.y * 0.018) * 2.6,
        cos(uTime * 1.10 + docPos.x * 0.015) * 1.8
      ) * bambooCanopy;

      float pondW = max(1.0, uPondRect.z - uPondRect.x);
      float pondH = max(1.0, uPondRect.w - uPondRect.y);
      vec2 sampleOffset = ((refrPx * openWaterMask) + windPx) / vec2(pondW, pondH);
      pondCol = texture(uPondTex, clamp(pondUv + sampleOffset, 0.002, 0.998)).rgb;

      float pCaus = evalSolarCaustics(docPos + refrPx * 0.45, uTime * 0.85);
      pondCol += vec3(0.68, 0.96, 0.98) * pCaus * 0.105 * openWaterMask * (1.0 - bambooShadow * 0.6);
      pondCol *= mix(1.0, 0.79, bambooShadow);
    }

    vec3 waterRgb = mix(streamCol, pondCol, pondMix);

    // Submerged Photographic Koi Layer (refracted gently & occluded underneath overhanging bamboo leaves!)
    vec2 koiUv = clamp((screenPx + refrPx * 0.36 * openWaterMask) / uViewport, 0.001, 0.999);
    vec4 koiSample = texture(uKoiFboTex, vec2(koiUv.x, 1.0 - koiUv.y));

    float koiVis = openWaterMask * (1.0 - bambooCanopy * 0.94);
    vec3 koiLitRgb = koiSample.rgb * mix(1.0, 0.77, bambooShadow) * koiVis;
    float koiA = koiSample.a * koiVis;

    waterRgb = waterRgb * (1.0 - koiA) + koiLitRgb;

    // Floating Golden Bio-Nutrient Granules
    for (int g = 0; g < 8; g++) {
      vec4 gr = uGranules[g];
      if (gr.z <= 0.001) continue;
      float distG = length(docPos - gr.xy + refrPx * 0.14);
      if (distG < 7.5) {
        float core = 1.0 - smoothstep(1.2, 3.6, distG);
        float halo = (1.0 - smoothstep(2.5, 7.5, distG)) * 0.35;
        float pulse = 0.85 + 0.15 * sin(uTime * 5.0 + gr.w * 6.28);
        waterRgb = mix(waterRgb, vec3(1.0, 0.84, 0.44) * pulse, clamp(core + halo, 0.0, 1.0) * openWaterMask);
      }
    }

    vec3 halfVec = normalize(SUN_DIR + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(0.0, dot(waterN, halfVec)), 42.0) * openWaterMask * (1.0 - bambooShadow * 0.7);
    waterRgb += vec3(0.95, 0.99, 1.0) * (spec * 0.34 + max(0.0, rippleH) * 0.14 * openWaterMask);

    float meniscus = exp(-pow((wSdf + 1.4) / 1.6, 2.0)) * (1.0 - pondMix);
    waterRgb += vec3(0.55, 0.76, 0.76) * meniscus * 0.28;

    float alphaWater = clamp(max(inStreamWater, pondMix), 0.0, 1.0);
    finalRgb = mix(finalRgb, waterRgb, alphaWater);
  }

  fragColor = vec4(finalRgb, 1.0);
}
`;

function compileShader(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile error: ${info}`);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error: ${info}`);
  }
  return prog;
}

export class KaresansuiWaterEngine {
  constructor(canvas, topology) {
    this.canvas = canvas;
    this.topology = topology;
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });

    if (!this.gl) {
      throw new Error('WebGL2 unavailable');
    }

    this.dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    this.cssWidth = 1440;
    this.cssHeight = 810;
    this.pondAspect = 16 / 9;

    // 20-slot ring buffer for dispersive surface ripples
    this.maxRipples = 20;
    this.rippleCursor = 0;
    this.rippleBuffer = new Float32Array(this.maxRipples * 4);

    // Pre-allocated uniform upload buffers
    this.zldBoxBuffer = new Float32Array(5 * 4);
    this.calmZoneBuffer = new Float32Array(20 * 4);
    this.granuleBuffer = new Float32Array(8 * 4);
    this.spineUploadBuf = new Float32Array(42 * 2);

    this._initGL();
  }

  _initGL() {
    const gl = this.gl;

    this.koiProg = linkProgram(gl, KOI_MESH_VERT, KOI_MESH_FRAG);
    this.worldProg = linkProgram(gl, FULLSCREEN_VERT, WORLD_COMPOSITE_FRAG);

    // Cache uniform locations
    this.uKoi = {
      viewport: gl.getUniformLocation(this.koiProg, 'uViewport'),
      scrollY: gl.getUniformLocation(this.koiProg, 'uScrollY'),
      spinePts: gl.getUniformLocation(this.koiProg, 'uSpinePts[0]'),
      halfWidth: gl.getUniformLocation(this.koiProg, 'uHalfWidth'),
      spriteCol: gl.getUniformLocation(this.koiProg, 'uSpriteCol'),
      shadowPass: gl.getUniformLocation(this.koiProg, 'uShadowPass'),
      shadowOffset: gl.getUniformLocation(this.koiProg, 'uShadowOffset'),
      bodyRoll: gl.getUniformLocation(this.koiProg, 'uBodyRoll'),
      depthScale: gl.getUniformLocation(this.koiProg, 'uDepthScale'),
      koiTex: gl.getUniformLocation(this.koiProg, 'uKoiTex'),
      time: gl.getUniformLocation(this.koiProg, 'uTime'),
      opacity: gl.getUniformLocation(this.koiProg, 'uOpacity'),
    };

    this.uWorld = {
      sandGrainTex: gl.getUniformLocation(this.worldProg, 'uSandGrainTex'),
      pebbleTex: gl.getUniformLocation(this.worldProg, 'uPebbleTex'),
      pondTex: gl.getUniformLocation(this.worldProg, 'uPondTex'),
      koiFboTex: gl.getUniformLocation(this.worldProg, 'uKoiFboTex'),
      streamLut: gl.getUniformLocation(this.worldProg, 'uStreamLut'),
      viewport: gl.getUniformLocation(this.worldProg, 'uViewport'),
      docWidth: gl.getUniformLocation(this.worldProg, 'uDocWidth'),
      scrollY: gl.getUniformLocation(this.worldProg, 'uScrollY'),
      time: gl.getUniformLocation(this.worldProg, 'uTime'),
      streamStartY: gl.getUniformLocation(this.worldProg, 'uStreamStartY'),
      streamEndY: gl.getUniformLocation(this.worldProg, 'uStreamEndY'),
      headwaters: gl.getUniformLocation(this.worldProg, 'uHeadwaters'),
      headRadius: gl.getUniformLocation(this.worldProg, 'uHeadRadius'),
      pondRect: gl.getUniformLocation(this.worldProg, 'uPondRect'),
      pondTexAspect: gl.getUniformLocation(this.worldProg, 'uPondTexAspect'),
      zldBoxes: gl.getUniformLocation(this.worldProg, 'uZldBoxes[0]'),
      calmCount: gl.getUniformLocation(this.worldProg, 'uCalmCount'),
      calmZones: gl.getUniformLocation(this.worldProg, 'uCalmZones[0]'),
      ripples: gl.getUniformLocation(this.worldProg, 'uRipples[0]'),
      granules: gl.getUniformLocation(this.worldProg, 'uGranules[0]'),
    };

    // Empty VAO for fullscreen triangle pass
    this.quadVao = gl.createVertexArray();

    // Build high-density 42x9 deformable ribbon mesh VAO for photographic Koi skinning
    this._buildKoiRibbonMesh();

    // Create placeholder 1x1 textures & stream LUT texture
    this.texSandGrain = this._createPlaceholderTex([232, 226, 217, 255], true);
    this.texPebbles = this._createPlaceholderTex([78, 92, 88, 255], true);
    this.texPond = this._createPlaceholderTex([22, 82, 84, 255], false);
    this.texKoi = this._createPlaceholderTex([0, 0, 0, 0], false);

    this.texStreamLut = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texStreamLut);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.topology.gpuLutBytes);

    // Offscreen Koi FBO (resized dynamically with viewport)
    this.koiFbo = gl.createFramebuffer();
    this.texKoiFbo = gl.createTexture();
    this._allocKoiFbo(1440, 810);
  }

  _createPlaceholderTex(rgba, repeat) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  _buildKoiRibbonMesh() {
    const gl = this.gl;
    const STATIONS = 42;
    const COLS = 9;
    const verts = [];
    const indices = [];

    for (let i = 0; i < STATIONS; i++) {
      const s = i / (STATIONS - 1);
      for (let j = 0; j < COLS; j++) {
        const side = (j / (COLS - 1)) * 2.0 - 1.0;
        verts.push(s, side);
      }
    }

    for (let i = 0; i < STATIONS - 1; i++) {
      for (let j = 0; j < COLS - 1; j++) {
        const a = i * COLS + j;
        const b = a + 1;
        const c = (i + 1) * COLS + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    this.koiIndexCount = indices.length;
    this.koiVao = gl.createVertexArray();
    gl.bindVertexArray(this.koiVao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

    gl.bindVertexArray(null);
  }

  _allocKoiFbo(pixelW, pixelH) {
    const gl = this.gl;
    const w = Math.max(2, pixelW);
    const h = Math.max(2, pixelH);
    gl.bindTexture(gl.TEXTURE_2D, this.texKoiFbo);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.koiFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texKoiFbo, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fboWidth = w;
    this.fboHeight = h;
  }

  async loadPhotographicAssets() {
    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed loading ${src}`));
        img.src = src;
      });

    const [sandImg, pebImg, pondImg, koiImg] = await Promise.all([
      loadImg('./assets/karesansui-grain.webp').catch(() => loadImg('./assets/karesansui-grain.jpg')),
      loadImg('./assets/stream-pebbles.webp'),
      loadImg('./assets/sanctuary-pond.webp'),
      loadImg('./assets/koi-sheet.webp'),
    ]);

    this._uploadImageTex(this.texSandGrain, sandImg, true, true);
    this._uploadImageTex(this.texPebbles, pebImg, true, true);
    this._uploadImageTex(this.texPond, pondImg, false, false);
    this._uploadImageTex(this.texKoi, koiImg, false, false);

    if (pondImg.naturalWidth && pondImg.naturalHeight) {
      this.pondAspect = pondImg.naturalWidth / pondImg.naturalHeight;
    }
  }

  _uploadImageTex(tex, img, repeat, mipmap) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (mipmap) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  resize(cssWidth, cssHeight) {
    this.cssWidth = Math.max(320, cssWidth);
    this.cssHeight = Math.max(400, cssHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.85);

    const pw = Math.round(this.cssWidth * this.dpr);
    const ph = Math.round(this.cssHeight * this.dpr);

    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
      this._allocKoiFbo(pw, ph);
    }
  }

  spawnRipple(docX, docY, timeSec, amplitude = 0.72) {
    const o = this.rippleCursor * 4;
    this.rippleBuffer[o + 0] = docX;
    this.rippleBuffer[o + 1] = docY;
    this.rippleBuffer[o + 2] = timeSec;
    this.rippleBuffer[o + 3] = amplitude;
    this.rippleCursor = (this.rippleCursor + 1) % this.maxRipples;
  }

  _syncTopologyUniformBuffers() {
    const gl = this.gl;
    const topo = this.topology;

    if (topo.dirtyGPU) {
      gl.bindTexture(gl.TEXTURE_2D, this.texStreamLut);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, topo.gpuLutBytes);
      topo.dirtyGPU = false;
    }

    this.zldBoxBuffer.fill(0);
    for (let i = 0; i < Math.min(5, topo.zldUnits.length); i++) {
      const u = topo.zldUnits[i];
      const o = i * 4;
      this.zldBoxBuffer[o + 0] = u.cx;
      this.zldBoxBuffer[o + 1] = u.cy;
      this.zldBoxBuffer[o + 2] = u.hw;
      this.zldBoxBuffer[o + 3] = u.isCircle ? -Math.abs(u.radius) : u.hh;
    }

    this.calmZoneBuffer.fill(0);
    const count = Math.min(20, topo.calmZones.length);
    for (let i = 0; i < count; i++) {
      const z = topo.calmZones[i];
      const o = i * 4;
      this.calmZoneBuffer[o + 0] = z.cx;
      this.calmZoneBuffer[o + 1] = z.cy;
      this.calmZoneBuffer[o + 2] = z.hw;
      this.calmZoneBuffer[o + 3] = z.hh;
    }
    return count;
  }

  render(timeSec, scrollY, koiSchool) {
    const gl = this.gl;
    if (gl.isContextLost()) return;

    const calmCount = this._syncTopologyUniformBuffers();
    const koiList = koiSchool ? koiSchool.getVisibleFish(scrollY, this.cssHeight) : [];

    // Update granule uniform buffer
    this.granuleBuffer.fill(0);
    if (koiSchool && koiSchool.granules) {
      for (let i = 0; i < Math.min(8, koiSchool.granules.length); i++) {
        const g = koiSchool.granules[i];
        if (!g.active) continue;
        const o = i * 4;
        this.granuleBuffer[o + 0] = g.x;
        this.granuleBuffer[o + 1] = g.y;
        this.granuleBuffer[o + 2] = Math.max(0.01, g.life);
        this.granuleBuffer[o + 3] = g.seed;
      }
    }

    // =========================================================================
    // PASS 1: RENDER SUBMERGED KOI SHADOWS & LIT 42-STATION MESHES INTO koiFbo
    // =========================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.koiFbo);
    gl.viewport(0, 0, this.fboWidth, this.fboHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (koiList.length > 0) {
      gl.useProgram(this.koiProg);
      gl.bindVertexArray(this.koiVao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texKoi);
      gl.uniform1i(this.uKoi.koiTex, 0);
      gl.uniform2f(this.uKoi.viewport, this.cssWidth, this.cssHeight);
      gl.uniform1f(this.uKoi.scrollY, scrollY);
      gl.uniform1f(this.uKoi.time, timeSec);

      // Premultiplied alpha blending
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // Pass 1A: All underwater benthic cast shadows first (so no fish casts shadow onto another fish's back)
      gl.uniform1f(this.uKoi.shadowPass, 1.0);
      for (let f = 0; f < koiList.length; f++) {
        const fish = koiList[f];
        this._uploadFishSpine(fish);
        gl.uniform1f(this.uKoi.halfWidth, fish.halfWidth);
        gl.uniform1f(this.uKoi.spriteCol, fish.spriteCol);
        gl.uniform2f(this.uKoi.shadowOffset, fish.shadowOffsetX, fish.shadowOffsetY);
        gl.uniform1f(this.uKoi.bodyRoll, fish.bodyRoll);
        gl.uniform1f(this.uKoi.depthScale, fish.depthScale);
        gl.uniform1f(this.uKoi.opacity, fish.opacity);
        gl.drawElements(gl.TRIANGLES, this.koiIndexCount, gl.UNSIGNED_SHORT, 0);
      }

      // Pass 1B: Lit 3D-rolled photographic Koi dorsal bodies
      gl.uniform1f(this.uKoi.shadowPass, 0.0);
      for (let f = 0; f < koiList.length; f++) {
        const fish = koiList[f];
        this._uploadFishSpine(fish);
        gl.uniform1f(this.uKoi.halfWidth, fish.halfWidth);
        gl.uniform1f(this.uKoi.spriteCol, fish.spriteCol);
        gl.uniform2f(this.uKoi.shadowOffset, 0, 0);
        gl.uniform1f(this.uKoi.bodyRoll, fish.bodyRoll);
        gl.uniform1f(this.uKoi.depthScale, fish.depthScale);
        gl.uniform1f(this.uKoi.opacity, fish.opacity);
        gl.drawElements(gl.TRIANGLES, this.koiIndexCount, gl.UNSIGNED_SHORT, 0);
      }

      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    }

    // =========================================================================
    // PASS 2: FULL-VIEWPORT KARESANSUI 3D SAND + RECESSED STREAM + POND
    // =========================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.worldProg);
    gl.bindVertexArray(this.quadVao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texSandGrain);
    gl.uniform1i(this.uWorld.sandGrainTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texPebbles);
    gl.uniform1i(this.uWorld.pebbleTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.texPond);
    gl.uniform1i(this.uWorld.pondTex, 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.texKoiFbo);
    gl.uniform1i(this.uWorld.koiFboTex, 3);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.texStreamLut);
    gl.uniform1i(this.uWorld.streamLut, 4);

    const topo = this.topology;
    const hw = topo.headwaters;
    const pr = topo.pondRect;

    gl.uniform2f(this.uWorld.viewport, this.cssWidth, this.cssHeight);
    gl.uniform1f(this.uWorld.docWidth, topo.docWidth);
    gl.uniform1f(this.uWorld.scrollY, scrollY);
    gl.uniform1f(this.uWorld.time, timeSec);
    gl.uniform1f(this.uWorld.streamStartY, topo.streamStartY);
    gl.uniform1f(this.uWorld.streamEndY, topo.streamEndY);
    gl.uniform4f(this.uWorld.headwaters, hw.cx, hw.cy, hw.hw, hw.hh);
    gl.uniform1f(this.uWorld.headRadius, hw.radius);
    gl.uniform4f(this.uWorld.pondRect, pr.left, pr.top, pr.right, pr.bottom);
    gl.uniform2f(this.uWorld.pondTexAspect, this.pondAspect, 1.0);

    gl.uniform4fv(this.uWorld.zldBoxes, this.zldBoxBuffer);
    gl.uniform1i(this.uWorld.calmCount, calmCount);
    gl.uniform4fv(this.uWorld.calmZones, this.calmZoneBuffer);
    gl.uniform4fv(this.uWorld.ripples, this.rippleBuffer);
    gl.uniform4fv(this.uWorld.granules, this.granuleBuffer);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  _uploadFishSpine(fish) {
    const gl = this.gl;
    const sx = fish.spineX;
    const sy = fish.spineY;
    for (let i = 0; i < 42; i++) {
      this.spineUploadBuf[i * 2 + 0] = sx[i];
      this.spineUploadBuf[i * 2 + 1] = sy[i];
    }
    gl.uniform2fv(this.uKoi.spinePts, this.spineUploadBuf);
  }
}
