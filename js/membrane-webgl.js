/**
 * GOSHU KOHSAN — THE KOI PROOF
 * Pure WebGL2 (#version 300 es) Split-Reality Optical Membrane, Hydrodynamics & Carangiform Koi Engine
 *
 * - 100% Photographic Fidelity (zero cartoon/vector/procedural fish, stones, bubbles, or walls).
 * - Full-viewport 0%–100% cover framing with real photographic overscan buffer (no edge smearing or stretching).
 * - Architectural concrete masks keep tank rims and surrounding foliage rock-solid.
 * - Dual-phase regenerating Eulerian flow advection animates raw industrial influent boil & pipe discharge at 60fps.
 * - Biomechanical carangiform spine-wave field + phase-locked benthic shadow field animate all 7 photographed Koi at 60fps.
 * - Physical cylindrical water-meniscus Snell refraction + Cauchy RGB chromatic dispersion along the draggable membrane.
 * - 16-slot circular wave ring buffer spawns dispersive capillary ripples when gliding the pointer across either water surface.
 */

const VERTEX_SHADER_300 = `#version 300 es
precision highp float;

const vec2 POSITIONS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);

out vec2 vScreenUV;

void main() {
  vec2 pos = POSITIONS[gl_VertexID];
  // Map to top-left (0,0) -> bottom-right (1,1) matching CSS & photographic plate coordinates
  vScreenUV = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5);
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_300 = `#version 300 es
precision highp float;

in vec2 vScreenUV;
out vec4 fragColor;

uniform sampler2D uInfluentTex;
uniform sampler2D uPurifiedTex;

uniform vec2 uResolution;
uniform float uTime;
uniform float uMembraneX;
uniform float uMembraneVel;
uniform float uInfluentProcedural; // 1.0 for clean plate, 0.0 for live influent.mp4
uniform float uPurifiedProcedural; // 1.0 for clean plate, 0.0 for live koi-purified.mp4

// 16-slot circular pointer ripple ring buffer: (screenX, screenY, birthTime, amplitude)
uniform vec4 uRipples[16];

const float PI = 3.14159265359;
const float PLATE_ASPECT = 16.0 / 9.0;

// ---------------------------------------------------------------------------
// Smooth Gradient Noise & Rotational Curl Helpers (32-bit float, zero banding)
// ---------------------------------------------------------------------------
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy) * 2.0 - 1.0;
}

float gnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(dot(hash22(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0)),
        dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
    mix(dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
        dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// ---------------------------------------------------------------------------
// Viewport Cover Mapping with Photographic Overscan Buffer
// Matches reference framing 1:1 at 50% while preserving real margin for 0%-100% refraction
// ---------------------------------------------------------------------------
vec2 screenToPlateUV(vec2 suv, float viewAspect) {
  vec2 scale = vec2(1.0);
  if (viewAspect > PLATE_ASPECT) {
    scale.y = PLATE_ASPECT / viewAspect;
  } else {
    scale.x = viewAspect / PLATE_ASPECT;
  }
  const float HERO_ZOOM = 0.832;
  const vec2 HERO_CENTER = vec2(0.500, 0.525);
  return HERO_CENTER + (suv - 0.5) * scale * HERO_ZOOM;
}

// Signed distance above/below directed line segment A -> B (positive on right-hand/interior side)
float halfPlane(vec2 p, vec2 a, vec2 b) {
  vec2 e = b - a;
  vec2 n = normalize(vec2(-e.y, e.x));
  return dot(p - a, n);
}

// ---------------------------------------------------------------------------
// Architectural Concrete Basin Masks (keeps concrete walls & plants 100% solid)
// ---------------------------------------------------------------------------
float koiBasinMask(vec2 p) {
  // Convex interior bounded by top-left wall, top-right wall, and bottom-right slab
  float dTopLeft  = halfPlane(p, vec2(0.000, 0.218), vec2(0.558, 0.047));
  float dTopRight = halfPlane(p, vec2(0.558, 0.047), vec2(0.952, 0.562));
  float dBotRight = halfPlane(p, vec2(0.952, 0.562), vec2(0.514, 1.000));
  float d = min(min(dTopLeft, dTopRight), dBotRight);
  return smoothstep(0.000, 0.018, d);
}

float influentBasinMask(vec2 p) {
  // Interior bounded by top-left concrete wall, back wall, and right concrete wall
  float dTopLeft  = halfPlane(p, vec2(0.000, 0.198), vec2(0.340, 0.018));
  float dBackWall = halfPlane(p, vec2(0.340, 0.018), vec2(0.942, 0.142));
  float dRightWall = halfPlane(p, vec2(0.942, 0.142), vec2(0.985, 0.560));
  float basin = smoothstep(0.000, 0.020, min(min(dTopLeft, dBackWall), dRightWall));

  // Add the pouring influent discharge stream emerging from the right steel pipe (0.962,0.315)->(0.830,0.455)
  vec2 ja = vec2(0.962, 0.318);
  vec2 jb = vec2(0.830, 0.455);
  vec2 jv = jb - ja;
  float jt = clamp(dot(p - ja, jv) / dot(jv, jv), 0.0, 1.0);
  vec2 jq = ja + jv * jt;
  float jDist = length((p - jq) * vec2(PLATE_ASPECT, 1.0));
  float jetStream = smoothstep(0.062, 0.024, jDist);

  // Exclude the solid steel pipe rim itself around (0.955..1.0, 0.22..0.38) above/right of the water jet
  float pipeRim = smoothstep(0.948, 0.966, p.x) * smoothstep(0.37, 0.27, p.y);
  return clamp(max(basin, jetStream) * (1.0 - pipeRim * 0.92), 0.0, 1.0);
}

// ---------------------------------------------------------------------------
// Interactive Multi-Wave Pointer Ripple Field (16-slot circular buffer)
// ---------------------------------------------------------------------------
vec2 computePointerRipples(vec2 suv, float viewAspect) {
  vec2 metricP = vec2(suv.x * viewAspect, suv.y);
  vec2 grad = vec2(0.0);

  for (int i = 0; i < 16; i++) {
    vec4 rp = uRipples[i];
    if (rp.w <= 0.0001) continue;
    float age = uTime - rp.z;
    if (age < 0.0 || age > 2.65) continue;

    vec2 center = vec2(rp.x * viewAspect, rp.y);
    vec2 delta = metricP - center;
    float dist = length(delta);
    vec2 dir = dist > 1e-4 ? delta / dist : vec2(1.0, 0.0);

    float radius = age * 0.225;
    float spread = 0.016 + age * 0.015;
    float band = (dist - radius) / spread;
    float env = exp(-band * band) * exp(-age * 1.32) * rp.w;
    // Dispersive multi-ring capillary wave train
    float wave = sin((dist - radius) * 165.0 - age * 8.5);
    grad += dir * (wave * env);
  }
  return grad;
}

// ---------------------------------------------------------------------------
// LEFT REALITY: Raw Industrial Influent Hydrodynamics (60fps Dual-Phase Flow)
// ---------------------------------------------------------------------------
vec2 influentVelocityField(vec2 p, out float boilIntensity, out float jetIntensity) {
  vec2 mp = vec2(p.x * PLATE_ASPECT, p.y);

  // 1. Central turbulent aeration boil centered at (0.525, 0.478)
  vec2 boilCenter = vec2(0.525 * PLATE_ASPECT, 0.478);
  vec2 dBoil = mp - boilCenter;
  float rBoil = length(dBoil);
  vec2 radialDir = rBoil > 1e-4 ? dBoil / rBoil : vec2(0.0, -1.0);
  vec2 swirlDir  = vec2(-radialDir.y, radialDir.x);

  boilIntensity = exp(-rBoil * rBoil / 0.052);
  float midRing = exp(-pow((rBoil - 0.20) / 0.19, 2.0));

  // Upward + radial fountain eruption in core, outward swirling foam rings in outer basin
  vec2 vBoil = radialDir * (0.0155 * boilIntensity + 0.0105 * midRing)
             + swirlDir  * (0.0125 * midRing + 0.0055 * boilIntensity)
             + vec2(0.0, -0.0085) * exp(-rBoil * rBoil / 0.020);

  // 2. Right discharge pipe plume pouring down-left (0.965, 0.315) -> (0.822, 0.462)
  vec2 ja = vec2(0.965 * PLATE_ASPECT, 0.315);
  vec2 jb = vec2(0.822 * PLATE_ASPECT, 0.462);
  vec2 jAxis = jb - ja;
  float jLen2 = dot(jAxis, jAxis);
  float jt = clamp(dot(mp - ja, jAxis) / jLen2, 0.0, 1.0);
  float jDist = length(mp - (ja + jAxis * jt));
  jetIntensity = smoothstep(0.090, 0.018, jDist);
  vec2 vJet = normalize(jAxis) * (0.028 * jetIntensity);

  // 3. Large-scale turbulent eddy curl across the dark outer wastewater surface
  float n1 = gnoise(mp * 5.2 + vec2(0.15, -0.22));
  float n2 = gnoise(mp * 5.2 + vec2(4.73, 2.91));
  vec2 vEddy = vec2(n1, n2) * 0.0065;

  vec2 vMetric = vBoil + vJet + vEddy;
  return vec2(vMetric.x / PLATE_ASPECT, vMetric.y);
}

vec3 sampleInfluentReality(vec2 puv, vec2 rippleGrad, float mask) {
  if (uInfluentProcedural < 0.01) {
    vec2 vidUV = clamp(puv + vec2(rippleGrad.x / PLATE_ASPECT, rippleGrad.y) * 0.0075, 0.002, 0.998);
    return texture(uInfluentTex, vidUV).rgb;
  }

  float boilInt = 0.0;
  float jetInt = 0.0;
  vec2 vel = influentVelocityField(puv, boilInt, jetInt) * mask;

  // Dual-phase regenerating flow advection (Valve flow-map cycle) — continuous motion, zero drift
  const float CYCLE = 2.9;
  float ph0 = fract(uTime / CYCLE);
  float ph1 = fract(uTime / CYCLE + 0.5);
  float blend = abs(2.0 * ph0 - 1.0);
  blend = smoothstep(0.0, 1.0, blend);

  // Add lively high-frequency churning surface slosh + radial boil waves
  vec2 mp = vec2(puv.x * PLATE_ASPECT, puv.y);
  vec2 dBoil = mp - vec2(0.525 * PLATE_ASPECT, 0.478);
  float rBoil = length(dBoil);
  vec2 rDir = rBoil > 1e-4 ? dBoil / rBoil : vec2(0.0, 1.0);

  float radialWave = sin(rBoil * 46.0 - uTime * 4.4) * 0.0030 * exp(-rBoil * 2.1)
                   + sin(rBoil * 88.0 - uTime * 6.8) * 0.0014 * boilInt;
  vec2 turb0 = vec2(
    gnoise(mp * 12.5 + vec2(uTime * 0.55, -uTime * 0.42)),
    gnoise(mp * 12.5 + vec2(-uTime * 0.48 + 7.1, uTime * 0.51 + 3.4))
  ) * (0.0020 + 0.0032 * boilInt + 0.0025 * jetInt);

  vec2 rippleUV = vec2(rippleGrad.x / PLATE_ASPECT, rippleGrad.y) * 0.0155 * mask;
  vec2 waveUV = (vec2(rDir.x / PLATE_ASPECT, rDir.y) * radialWave + turb0) * mask + rippleUV;

  // Faster sub-cycle on the pouring pipe jet so water streams briskly out of the pipe
  float jPh0 = fract(uTime / 1.15);
  float jPh1 = fract(uTime / 1.15 + 0.5);
  float jBlend = smoothstep(0.0, 1.0, abs(2.0 * jPh0 - 1.0));

  float t0 = mix(ph0 - 0.42, jPh0 - 0.42, jetInt * 0.75);
  float t1 = mix(ph1 - 0.42, jPh1 - 0.42, jetInt * 0.75);
  float wBlend = mix(blend, jBlend, jetInt * 0.75);

  vec2 uv0 = clamp(puv - vel * t0 + waveUV, 0.002, 0.998);
  vec2 uv1 = clamp(puv - vel * t1 + waveUV * 0.92, 0.002, 0.998);

  vec3 col0 = texture(uInfluentTex, uv0).rgb;
  vec3 col1 = texture(uInfluentTex, uv1).rgb;
  vec3 col = mix(col0, col1, wBlend);

  // Subtle wet surface specular shimmer on churning brown wave crests & pointer ripples
  float crest = gnoise(mp * 22.0 - vec2(uTime * 0.9, uTime * 0.7));
  float wetGlint = max(0.0, crest) * (0.032 * boilInt + 0.014 * mask)
                 + clamp(rippleGrad.x * -0.45 + rippleGrad.y * -0.55, 0.0, 1.0) * 0.16 * mask;
  col += vec3(0.95, 0.90, 0.80) * wetGlint;

  return col;
}

// ---------------------------------------------------------------------------
// RIGHT REALITY: Biomechanical Carangiform Koi + Coupled Shadow + Sunlit Caustics
// ---------------------------------------------------------------------------
vec2 evalCarangiformSpine(
  vec2 mp,
  vec2 headUV,
  vec2 tailUV,
  float radius,
  float freq,
  float phase,
  float tailAmp,
  float surgeAmp
) {
  vec2 h = vec2(headUV.x * PLATE_ASPECT, headUV.y);
  vec2 t = vec2(tailUV.x * PLATE_ASPECT, tailUV.y);
  vec2 spine = t - h;
  float len2 = dot(spine, spine);
  float len = sqrt(len2);
  vec2 axis = spine / len; // points from snout (s=0) toward tail tip (s=1)
  vec2 perp = vec2(-axis.y, axis.x);

  float s = dot(mp - h, axis) / len;
  float sClamped = clamp(s, -0.08, 1.12);
  vec2 nearest = h + spine * sClamped;
  float dist = length(mp - nearest);

  // Slightly wider envelope around pectoral fins (s~0.28) and flaring caudal fin (s~0.96)
  float finProfile = 1.0 + 0.16 * exp(-pow((s - 0.28) / 0.18, 2.0)) + 0.22 * exp(-pow((s - 0.96) / 0.16, 2.0));
  float effR = radius * finProfile;
  if (dist >= effR) return vec2(0.0);

  // C2 smooth bell influence falloff (strictly diffeomorphic, zero folding or seam)
  float m = smoothstep(effR, effR * 0.16, dist);

  // Carangiform lateral wave envelope: steady head with subtle counter-yaw, sweeping caudal peduncle & tail
  float sPos = clamp(s, 0.0, 1.14);
  float env = 0.065 + 0.935 * pow(sPos, 1.82);
  // Propulsive wave travels from head (s=0) to tail (s=1): phase = k*s - omega*t
  float wave = sin(4.35 * sPos - uTime * freq + phase) * tailAmp * env;

  // Slow organic station-keeping hover/glide into the gentle pond current
  float glideFreq = freq * 0.165;
  float surge = sin(uTime * glideFreq + phase * 1.3) * surgeAmp;
  float sway  = cos(uTime * glideFreq * 0.77 + phase * 0.7) * (surgeAmp * 0.55);

  // Inverse displacement for texture lookup
  vec2 dispMetric = (-axis * surge + perp * (wave + sway)) * m;
  return vec2(-dispMetric.x / PLATE_ASPECT, -dispMetric.y);
}

vec2 computeAllKoiAndShadows(vec2 puv, out float wakeRipple) {
  vec2 mp = vec2(puv.x * PLATE_ASPECT, puv.y);
  vec2 disp = vec2(0.0);

  // All 7 photographed Kohaku/Sanke Koi measured directly from clean plate UV grid,
  // paired 1:1 with their benthic shadows at identical frequency & phase!

  // 1. Top-Left Kohaku (swimming down-left) + Floor Shadow 1
  disp += evalCarangiformSpine(mp, vec2(0.268, 0.432), vec2(0.415, 0.296), 0.056, 4.75, 0.40, 0.0086, 0.0052);
  disp += evalCarangiformSpine(mp, vec2(0.318, 0.545), vec2(0.432, 0.435), 0.044, 4.75, 0.40, 0.0076, 0.0048);

  // 2. Center Kohaku (swimming down-right) + Floor Shadow 2
  disp += evalCarangiformSpine(mp, vec2(0.508, 0.566), vec2(0.448, 0.355), 0.054, 5.20, 1.85, 0.0084, 0.0048);
  disp += evalCarangiformSpine(mp, vec2(0.495, 0.630), vec2(0.435, 0.485), 0.038, 5.20, 1.85, 0.0072, 0.0044);

  // 3. Top-Right Kohaku (swimming down-right) + Floor Shadow 3
  disp += evalCarangiformSpine(mp, vec2(0.676, 0.412), vec2(0.542, 0.302), 0.055, 4.45, 3.10, 0.0088, 0.0054);
  disp += evalCarangiformSpine(mp, vec2(0.688, 0.495), vec2(0.578, 0.415), 0.033, 4.45, 3.10, 0.0075, 0.0048);

  // 4. Middle-Right White-Orange Kohaku (swimming down-right) + Floor Shadow 4
  disp += evalCarangiformSpine(mp, vec2(0.654, 0.586), vec2(0.542, 0.422), 0.052, 5.45, 4.55, 0.0082, 0.0046);
  disp += evalCarangiformSpine(mp, vec2(0.662, 0.634), vec2(0.584, 0.538), 0.030, 5.45, 4.55, 0.0070, 0.0042);

  // 5. Far-Right Sanke/Kohaku (curving down-left) + Floor Shadow 5
  disp += evalCarangiformSpine(mp, vec2(0.680, 0.592), vec2(0.715, 0.382), 0.053, 4.90, 2.35, 0.0086, 0.0050);
  disp += evalCarangiformSpine(mp, vec2(0.715, 0.692), vec2(0.755, 0.538), 0.040, 4.90, 2.35, 0.0076, 0.0046);

  // 6. Bottom-Left Large Kohaku (swimming right) + Floor Shadow 6
  disp += evalCarangiformSpine(mp, vec2(0.426, 0.706), vec2(0.228, 0.635), 0.062, 4.25, 5.20, 0.0092, 0.0058);
  disp += evalCarangiformSpine(mp, vec2(0.452, 0.805), vec2(0.255, 0.775), 0.045, 4.25, 5.20, 0.0082, 0.0052);

  // 7. Bottom-Right Kohaku above river pebbles (swimming right) + Floor Shadow 7
  disp += evalCarangiformSpine(mp, vec2(0.696, 0.658), vec2(0.525, 0.698), 0.056, 4.65, 0.95, 0.0088, 0.0054);
  disp += evalCarangiformSpine(mp, vec2(0.725, 0.778), vec2(0.585, 0.812), 0.042, 4.65, 0.95, 0.0078, 0.0048);

  // Gentle concentric water-surface wake ripples around the central Koi school
  float schoolDist = length(mp - vec2(0.55 * PLATE_ASPECT, 0.53));
  wakeRipple = sin(schoolDist * 95.0 - uTime * 3.8) * exp(-schoolDist * 2.4) * 0.0011;

  return disp;
}

// Physical Dual-Scroll Refractive Sunlight Caustic Shimmer (respects back-wall architectural shade!)
float computeSunlitCaustics(vec2 mp) {
  vec2 p1 = mp * 11.5 + vec2(uTime * 0.24, -uTime * 0.19);
  vec2 p2 = mp * 14.2 + vec2(-uTime * 0.21, uTime * 0.26);
  // Ridged wave-focusing convergence (sharp sunlit filaments, dark broad troughs, zero neon artifacts)
  float nA = 1.0 - abs(gnoise(p1 + 0.35 * gnoise(p2)));
  float nB = 1.0 - abs(gnoise(p2 * 1.18 - 0.30 * gnoise(p1)));
  float focus = pow(clamp(nA * nB, 0.0, 1.0), 4.2);
  return focus;
}

vec3 samplePurifiedReality(vec2 puv, vec2 rippleGrad, float mask) {
  if (uPurifiedProcedural < 0.01) {
    vec2 vidUV = clamp(puv + vec2(rippleGrad.x / PLATE_ASPECT, rippleGrad.y) * 0.0070 * mask, 0.002, 0.998);
    return texture(uPurifiedTex, vidUV).rgb;
  }

  vec2 mp = vec2(puv.x * PLATE_ASPECT, puv.y);

  // 1. Biomechanical Koi & benthic shadow motion
  float fishWake = 0.0;
  vec2 koiDisp = computeAllKoiAndShadows(puv, fishWake) * mask;

  // 2. Ambient crystal-water surface refraction + left-wall clean aeration riffles (0.05, 0.35)
  float aerDist = length(mp - vec2(0.05 * PLATE_ASPECT, 0.35));
  float aerEnv = exp(-aerDist * 3.2);
  vec2 surfWave = vec2(
    sin(mp.x * 26.0 + mp.y * 19.0 - uTime * 2.1) * 0.0011 +
    cos(mp.x * 48.0 - mp.y * 36.0 + uTime * 2.8) * 0.0006 +
    sin(aerDist * 130.0 - uTime * 7.5) * 0.0018 * aerEnv,
    cos(mp.y * 29.0 - mp.x * 21.0 - uTime * 1.9) * 0.0011 +
    sin(mp.y * 52.0 + mp.x * 33.0 + uTime * 2.6) * 0.0006 +
    cos(aerDist * 115.0 - uTime * 6.9) * 0.0015 * aerEnv
  );

  vec2 rippleUV = vec2(rippleGrad.x / PLATE_ASPECT, rippleGrad.y) * 0.0145;
  vec2 finalUV = clamp(puv + koiDisp + (surfWave + fishWake + rippleUV) * mask, 0.002, 0.998);

  vec3 col = texture(uPurifiedTex, finalUV).rgb;

  // 3. Respect architectural shadow boundary: direct sunlight hits pond bed below top-left wall shadow
  float sunShadowLine = 0.285 - (puv.x - 0.32) * 0.22;
  float sunlitMask = smoothstep(sunShadowLine - 0.05, sunShadowLine + 0.09, puv.y) * mask;

  // Modulate subtle warm-ivory caustic shimmer onto sandy pond bed (avoiding blowing out orange Koi highlights)
  float isOrangeKoi = smoothstep(0.14, 0.32, col.r - col.b);
  float caustic = computeSunlitCaustics(mp) * sunlitMask * (1.0 - isOrangeKoi * 0.55);
  col += vec3(1.00, 0.97, 0.87) * (caustic * 0.075);

  // Crisp sunlit Fresnel reflection & floor caustic ring along active pointer water ripples
  float rippleCrest = clamp(rippleGrad.x * -0.52 + rippleGrad.y * -0.52, 0.0, 1.0);
  float specGlint = rippleCrest * 0.24 * mask
                  + max(0.0, gnoise(mp * 36.0 - vec2(uTime * 1.8, uTime * 1.3))) * 0.045 * aerEnv * mask;
  col += vec3(0.96, 0.99, 1.00) * specGlint;

  return col;
}

// ---------------------------------------------------------------------------
// MAIN SPLIT-REALITY OPTICAL MEMBRANE COMPOSITOR
// ---------------------------------------------------------------------------
void main() {
  float viewAspect = max(uResolution.x / max(uResolution.y, 1.0), 0.4);
  vec2 suv = vScreenUV;

  // 1. Living optical phase interface along the draggable membrane
  float speedBoost = 1.0 + min(abs(uMembraneVel) * 16.0, 1.8);
  float meniscusWave = (
    sin(suv.y * 25.0 - uTime * 3.15) * 0.0015 +
    sin(suv.y * 54.0 + uTime * 4.50) * 0.00075 +
    cos(suv.y * 12.0 - uTime * 1.85) * 0.0010
  ) * speedBoost;

  // Slight physical hydrodynamic bow when dragged rapidly
  float inertiaBow = -clamp(uMembraneVel * 0.022, -0.014, 0.014) * sin(suv.y * PI);
  float boundaryX = uMembraneX + meniscusWave + inertiaBow;

  // Metric horizontal distance from undulating fluid interface and from straight optical laser guide
  float dxFluid = (suv.x - boundaryX) * viewAspect;
  float dxBeam  = (suv.x - uMembraneX) * viewAspect;

  // 2. Cylindrical Water-Meniscus Snell Lens Profile + Radiating Capillary Filtration Ripples
  float lensU = dxFluid / 0.030;
  float lensEnv = exp(-lensU * lensU * 1.55);

  // Cylindrical meniscus slope magnifies & bends light across the purification threshold
  float lensSlopeX = -lensU * lensEnv * (0.024 + 0.012 * min(abs(uMembraneVel) * 14.0, 1.0));
  float lensSlopeY = lensEnv * (
    cos(suv.y * 36.0 - uTime * 3.8) * 0.0042 +
    sin(suv.y * 74.0 + uTime * 5.3) * 0.0020
  );

  // Outward standing capillary filtration wavelets adjacent to the membrane
  float capWave = cos(abs(dxFluid) * 215.0 - uTime * 6.8) * exp(-abs(dxFluid) * 26.0) * 0.0024;
  vec2 baseLensOffset = vec2((lensSlopeX + sign(dxFluid) * capWave) / viewAspect, lensSlopeY);

  // 3. Base Plate UV & Basin Masks
  vec2 basePlateUV = screenToPlateUV(suv, viewAspect);
  float infMask = influentBasinMask(basePlateUV);
  float koiMask = koiBasinMask(basePlateUV);

  // Pointer ripples across water surface
  vec2 pointerGrad = computePointerRipples(suv, viewAspect);

  // Smooth optical transition band across the undulating membrane boundary
  float sideMix = smoothstep(-0.0032, 0.0032, dxFluid);

  // 4. Evaluate Left (Raw Influent) & Right (Purified Koi Pond) with Cauchy Chromatic Dispersion in Lens Band
  vec3 finalRGB;

  if (lensEnv > 0.015) {
    // Physical Cauchy water dispersion across the high-curvature cylindrical meniscus (IOR_R=1.329, G=1.333, B=1.339)
    vec2 puvR = screenToPlateUV(suv + baseLensOffset * 0.85, viewAspect);
    vec2 puvG = screenToPlateUV(suv + baseLensOffset * 1.00, viewAspect);
    vec2 puvB = screenToPlateUV(suv + baseLensOffset * 1.16, viewAspect);

    vec3 leftCol, rightCol;
    if (sideMix < 0.999) {
      leftCol.r = sampleInfluentReality(puvR, pointerGrad, infMask).r;
      leftCol.g = sampleInfluentReality(puvG, pointerGrad, infMask).g;
      leftCol.b = sampleInfluentReality(puvB, pointerGrad, infMask).b;
    }
    if (sideMix > 0.001) {
      rightCol.r = samplePurifiedReality(puvR, pointerGrad, koiMask).r;
      rightCol.g = samplePurifiedReality(puvG, pointerGrad, koiMask).g;
      rightCol.b = samplePurifiedReality(puvB, pointerGrad, koiMask).b;
    }
    finalRGB = mix(leftCol, rightCol, sideMix);
  } else {
    vec2 puv = screenToPlateUV(suv + baseLensOffset, viewAspect);
    if (sideMix <= 0.001) {
      finalRGB = sampleInfluentReality(puv, pointerGrad, infMask);
    } else if (sideMix >= 0.999) {
      finalRGB = samplePurifiedReality(puv, pointerGrad, koiMask);
    } else {
      finalRGB = mix(
        sampleInfluentReality(puv, pointerGrad, infMask),
        samplePurifiedReality(puv, pointerGrad, koiMask),
        sideMix
      );
    }
  }

  // 5. Editorial Left-Side Atmospheric Contrast Conditioning
  // Matches the mockup's subtle left shadow vignette at 50% and smoothly protects white hero typography
  // (including the 2-line subtitle!) even when dragged all the way left to 15% or 0% over bright sunlit concrete!
  float heroZoneX = smoothstep(0.47, 0.02, suv.x);
  float heroZoneY = smoothstep(0.16, 0.32, suv.y) * smoothstep(0.84, 0.66, suv.y);
  float purifiedUnderText = clamp((0.45 - uMembraneX) / 0.30, 0.0, 1.0);
  float baseVignette = heroZoneX * 0.24;
  float adaptiveTextGuard = heroZoneX * heroZoneY * purifiedUnderText * 0.34;
  finalRGB *= (1.0 - clamp(baseVignette + adaptiveTextGuard, 0.0, 0.52));

  // 6. Luminous White-to-Ice-Blue Optical Membrane Beam & Water-Meniscus Fresnel Glints
  // Fresnel highlight on the curved liquid meniscus flanks
  float meniscusHighlight = pow(clamp(abs(lensU) * 1.35, 0.0, 1.0), 1.6) * exp(-lensU * lensU * 2.1);
  float capillaryGlint = max(0.0, cos(abs(dxFluid) * 215.0 - uTime * 6.8)) * exp(-abs(dxFluid) * 32.0);

  // Subtle submerged water-scattered ice-cyan aura + razor-crisp pure white optical core
  float outerHalo = exp(-abs(dxBeam) / 0.0175);
  float innerTube = exp(-pow(dxBeam / 0.0044, 2.0));
  float laserCore = exp(-pow(dxBeam / 0.00135, 2.0));

  // Modulate outer cyan glow softly with vertical water shimmer so light scatters through water organically
  float shimmer = 0.88 + 0.12 * sin(suv.y * 42.0 - uTime * 3.4);
  vec3 iceCyan = vec3(0.44, 0.90, 0.98);
  vec3 pureCore = vec3(0.95, 1.00, 1.00);

  finalRGB += iceCyan * (outerHalo * 0.24 * shimmer + meniscusHighlight * 0.16 + capillaryGlint * 0.11);
  finalRGB = mix(finalRGB, mix(iceCyan, pureCore, 0.55), innerTube * 0.62);
  finalRGB = mix(finalRGB, pureCore, laserCore * 0.94);

  fragColor = vec4(clamp(finalRGB, 0.0, 1.0), 1.0);
}
`;

export class OpticalMembraneStage {
  constructor(canvas, mediaManagerClass) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // Ensures crisp browser screenshots & visual QA inspection
    });

    if (!this.gl) {
      throw new Error('WebGL2 is required for Goshu Kohsan Optical Membrane Stage.');
    }

    this.media = new mediaManagerClass(this.gl);

    // Physics state for smooth inertial membrane dragging (0.0 -> 1.0, default 0.50)
    this.targetX = 0.50;
    this.currentX = 0.50;
    this.velocityX = 0.0;
    this.isDragging = false;

    // 16-slot circular pointer ripple ring buffer
    this.maxRipples = 16;
    this.rippleCursor = 0;
    this.rippleData = new Float32Array(this.maxRipples * 4);
    this._lastRippleX = -1;
    this._lastRippleY = -1;
    this._lastRippleTime = -10;

    this.startTime = performance.now() * 0.001;
    this.lastFrameTime = this.startTime;
    this.onPositionChange = null;

    this._initPipeline();
    this._handleResize();
    window.addEventListener('resize', () => this._handleResize(), { passive: true });
  }

  _compileShader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`GLSL Compile Error: ${log}`);
    }
    return shader;
  }

  _initPipeline() {
    const gl = this.gl;
    const vs = this._compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_300);
    const fs = this._compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_300);

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`GLSL Link Error: ${gl.getProgramInfoLog(prog)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    this.program = prog;
    this.vao = gl.createVertexArray();

    this.uniforms = {
      uInfluentTex: gl.getUniformLocation(prog, 'uInfluentTex'),
      uPurifiedTex: gl.getUniformLocation(prog, 'uPurifiedTex'),
      uResolution: gl.getUniformLocation(prog, 'uResolution'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uMembraneX: gl.getUniformLocation(prog, 'uMembraneX'),
      uMembraneVel: gl.getUniformLocation(prog, 'uMembraneVel'),
      uInfluentProcedural: gl.getUniformLocation(prog, 'uInfluentProcedural'),
      uPurifiedProcedural: gl.getUniformLocation(prog, 'uPurifiedProcedural'),
      uRipples: gl.getUniformLocation(prog, 'uRipples[0]'),
    };
  }

  _handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  setTargetPosition(normX, immediate = false) {
    const clamped = Math.min(0.985, Math.max(0.015, normX));
    this.targetX = clamped;
    if (immediate) {
      this.currentX = clamped;
      this.velocityX = 0.0;
      if (this.onPositionChange) this.onPositionChange(this.currentX);
    }
  }

  spawnRipple(normX, normY, strength = 0.75) {
    const now = performance.now() * 0.001 - this.startTime;
    const dx = normX - this._lastRippleX;
    const dy = normY - this._lastRippleY;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.018 && now - this._lastRippleTime < 0.055) {
      return;
    }

    this._lastRippleX = normX;
    this._lastRippleY = normY;
    this._lastRippleTime = now;

    const idx = this.rippleCursor * 4;
    this.rippleData[idx + 0] = normX;
    this.rippleData[idx + 1] = normY;
    this.rippleData[idx + 2] = now;
    this.rippleData[idx + 3] = Math.min(1.35, Math.max(0.25, strength));
    this.rippleCursor = (this.rippleCursor + 1) % this.maxRipples;
  }

  async start() {
    await this.media.initialize();
    const tick = () => {
      this._renderFrame();
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  _renderFrame() {
    this._handleResize();
    const gl = this.gl;
    const now = performance.now() * 0.001;
    const dt = Math.min(0.05, Math.max(0.001, now - this.lastFrameTime));
    this.lastFrameTime = now;
    const elapsed = now - this.startTime;

    // Critically damped spring-inertia solver for silky 60-120fps membrane motion
    const stiffness = this.isDragging ? 210.0 : 125.0;
    const damping = this.isDragging ? 26.0 : 20.5;
    const force = (this.targetX - this.currentX) * stiffness;
    this.velocityX = (this.velocityX + force * dt) * Math.exp(-damping * dt);
    const prevX = this.currentX;
    this.currentX = Math.min(0.992, Math.max(0.008, this.currentX + this.velocityX * dt));

    // Spawn subtle wake droplets along the membrane when actively dragged
    if (Math.abs(this.currentX - prevX) > 0.0045) {
      this.spawnRipple(this.currentX, 0.32 + 0.36 * Math.random(), 0.48);
    }

    if (this.onPositionChange) {
      this.onPositionChange(this.currentX);
    }

    // Update live video textures if MP4 streams are active
    this.media.update();

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.media.influent.texture);
    gl.uniform1i(this.uniforms.uInfluentTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.media.purified.texture);
    gl.uniform1i(this.uniforms.uPurifiedTex, 1);

    gl.uniform2f(this.uniforms.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uniforms.uTime, elapsed);
    gl.uniform1f(this.uniforms.uMembraneX, this.currentX);
    gl.uniform1f(this.uniforms.uMembraneVel, this.velocityX);
    gl.uniform1f(this.uniforms.uInfluentProcedural, this.media.influent.proceduralMotionFactor);
    gl.uniform1f(this.uniforms.uPurifiedProcedural, this.media.purified.proceduralMotionFactor);
    gl.uniform4fv(this.uniforms.uRipples, this.rippleData);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
