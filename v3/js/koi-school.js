/**
 * GOSHU KOHSAN v3 — 42-VERTEBRA PHOTOGRAPHIC NISHIKIGOI SCHOOL & ZEN KOI SIMULATION
 *
 * Drives 17 living Japanese Nishikigoi mapped from our original 4-column studio
 * macro plate (koi-sheet.webp: 0=Kohaku, 1=Taisho Sanke, 2=Yamabuki Ogon, 3=Showa):
 *   - 3 Headwaters Bio-Indicator Koi inside the ZLD Confluence Basin
 *   - 5 Stream Escort Koi guiding scroll down the S-curve stream & dispersing into the Sanctuary Pond
 *   - 9 Resident Sanctuary Koi gliding across the mossy pond & underneath overhanging bamboo leaves
 *
 * Strictly enforces biological authenticity:
 *   - Zero freeze when scroll stops (continuous station-keeping fin/tail undulation in current)
 *   - Zero tail-first backward dragging on scroll-up (smooth bounded-curvature forward U-turns)
 *   - Tactile Zen Koi responses: curious convergence & surface sip on golden granules,
 *     poised C-start tail-flick + inertial glide on close sweep, and spontaneous Enso pair circling.
 */

import { clamp, lerp, smoothstep, sdRoundedRect } from './world-topology.js';

const STATIONS = 42;
const TWO_PI = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

export class PhotographicKoiSchool {
  constructor(topology, callbacks = {}) {
    this.topology = topology;
    this.onRipple = callbacks.onRipple || (() => {});
    this.onAudioEvent = callbacks.onAudioEvent || (() => {});
    this.onBioPing = callbacks.onBioPing || (() => {});

    this.fish = [];
    this.granules = Array.from({ length: 8 }, (_, i) => ({
      active: false,
      x: 0,
      y: 0,
      life: 0,
      seed: (i * 0.37) % 1,
    }));

    this.scrollY = 0;
    this.prevScrollY = 0;
    this.scrollVelocity = 0;
    this.scrollDir = 1; // +1 downstream, -1 upstream
    this.scrollExtreme = 0;

    this.ensoTimer = 4.0;
    this.ensoPair = null;
    this.lastPingTime = -10;

    this._spawnEcosystem();
  }

  _spawnEcosystem() {
    this.fish.length = 0;
    const isCompact = this.topology.docWidth < 760;
    const sizeScale = isCompact ? 0.74 : 1.0;

    // 1. 3 Headwaters Bio-Assay Koi (inside ZLD Confluence Koi Basin at top)
    const hw = this.topology.headwaters;
    const headSpecs = [
      { col: 0, len: 64, phase: 0.2, ox: -0.34, oy: -0.10, ang: 0.25 },
      { col: 2, len: 58, phase: 2.3, ox: 0.32,  oy: 0.14,  ang: -2.4 },
      { col: 1, len: 61, phase: 4.4, ox: 0.02,  oy: -0.22, ang: 1.35 },
    ];
    for (let i = 0; i < headSpecs.length; i++) {
      const sp = headSpecs[i];
      this.fish.push(
        this._createFish({
          id: `hw-${i}`,
          role: 'headwaters',
          spriteCol: sp.col,
          bodyLength: sp.len * sizeScale,
          x: hw.cx + hw.hw * sp.ox,
          y: hw.cy + hw.hh * sp.oy,
          heading: sp.ang,
          phase: sp.phase,
          slotOffset: 0,
          laneBias: sp.ox,
        })
      );
    }

    // 2. 5 Stream Escort Koi (staggered shoal guiding the viewer along the S-curve stream)
    const escortSpecs = [
      { col: 0, len: 94, slot: 0.035, lane: 0.00, phase: 0.0 },  // Lead Kohaku
      { col: 2, len: 86, slot: 0.000, lane: -0.30, phase: 1.7 }, // Yamabuki Ogon
      { col: 1, len: 88, slot: -0.028, lane: 0.28, phase: 3.3 }, // Taisho Sanke
      { col: 3, len: 84, slot: -0.058, lane: -0.18, phase: 4.8 }, // Showa Sanshoku
      { col: 0, len: 78, slot: -0.085, lane: 0.22, phase: 2.5 }, // Trailing Kohaku
    ];
    for (let i = 0; i < escortSpecs.length; i++) {
      const sp = escortSpecs[i];
      const u0 = clamp(0.05 + sp.slot, 0.01, 0.22);
      const pt = this.topology.sampleStreamByProgress(u0);
      const heading = Math.atan2(pt.tanY, pt.tanX);
      this.fish.push(
        this._createFish({
          id: `escort-${i}`,
          role: 'escort',
          spriteCol: sp.col,
          bodyLength: sp.len * sizeScale,
          x: pt.centerX + sp.lane * pt.halfWidth * 0.55,
          y: pt.docY,
          heading,
          phase: sp.phase,
          slotOffset: sp.slot,
          laneBias: sp.lane,
        })
      );
    }

    // 3. 9 Resident Sanctuary Koi (serenely inhabiting the Bamboo & Moss Sanctuary Pond)
    const pr = this.topology.pondRect;
    const pw = Math.max(360, pr.right - pr.left);
    const ph = Math.max(400, pr.bottom - pr.top);
    const resSpecs = [
      { col: 0, len: 108, ux: 0.34, uy: 0.44, ang: 0.4 },
      { col: 2, len: 102, ux: 0.62, uy: 0.38, ang: 2.6 },
      { col: 1, len: 98,  ux: 0.52, uy: 0.62, ang: -1.1 },
      { col: 3, len: 104, ux: 0.74, uy: 0.54, ang: -2.3 },
      { col: 0, len: 92,  ux: 0.26, uy: 0.66, ang: -0.3 },
      { col: 1, len: 95,  ux: 0.68, uy: 0.72, ang: 1.8 },
      { col: 2, len: 88,  ux: 0.43, uy: 0.32, ang: 0.9 },
      { col: 3, len: 90,  ux: 0.81, uy: 0.42, ang: 2.9 }, // Glides under bamboo canopy!
      { col: 0, len: 86,  ux: 0.57, uy: 0.78, ang: -1.8 },
    ];
    for (let i = 0; i < resSpecs.length; i++) {
      const sp = resSpecs[i];
      this.fish.push(
        this._createFish({
          id: `pond-${i}`,
          role: 'resident',
          spriteCol: sp.col,
          bodyLength: sp.len * sizeScale,
          x: pr.left + pw * sp.ux,
          y: pr.top + ph * sp.uy,
          heading: sp.ang,
          phase: i * 1.29,
          slotOffset: 0,
          laneBias: (i % 3 - 1) * 0.25,
          orbitPhase: i * 0.71,
        })
      );
    }
  }

  _createFish(cfg) {
    const segLen = cfg.bodyLength / (STATIONS - 1);
    const spineX = new Float32Array(STATIONS);
    const spineY = new Float32Array(STATIONS);
    const baseSpineX = new Float32Array(STATIONS);
    const baseSpineY = new Float32Array(STATIONS);

    const bx = -Math.cos(cfg.heading);
    const by = -Math.sin(cfg.heading);
    for (let k = 0; k < STATIONS; k++) {
      const px = cfg.x + bx * k * segLen;
      const py = cfg.y + by * k * segLen;
      spineX[k] = px;
      spineY[k] = py;
      baseSpineX[k] = px;
      baseSpineY[k] = py;
    }

    return {
      id: cfg.id,
      role: cfg.role,
      spriteCol: cfg.spriteCol,
      bodyLength: cfg.bodyLength,
      halfWidth: cfg.bodyLength * 0.232, // Exact 1:1 photographic aspect of koi-sheet.webp cell
      segLen,
      x: cfg.x,
      y: cfg.y,
      heading: cfg.heading,
      speed: 38,
      swimPhase: cfg.phase || 0,
      bodyRoll: 0,
      depthScale: 0.96 + (cfg.spriteCol % 3) * 0.03,
      opacity: 1.0,
      shadowOffsetX: 11,
      shadowOffsetY: 10,
      slotOffset: cfg.slotOffset || 0,
      laneBias: cfg.laneBias || 0,
      orbitPhase: cfg.orbitPhase || 0,
      burstEnergy: 0,
      glideTimer: 0,
      curiousTarget: null,
      spineX,
      spineY,
      baseSpineX,
      baseSpineY,
    };
  }

  reanchorAfterResize() {
    const isCompact = this.topology.docWidth < 760;
    const sizeScale = isCompact ? 0.74 : 1.0;
    const baseLens = { headwaters: 61, escort: 87, resident: 97 };

    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      const nominal = baseLens[f.role] || 88;
      f.bodyLength = (nominal + ((i % 4) - 1.5) * 6) * sizeScale;
      f.halfWidth = f.bodyLength * 0.232;
      f.segLen = f.bodyLength / (STATIONS - 1);

      if (f.role === 'headwaters') {
        const hw = this.topology.headwaters;
        f.x = clamp(f.x, hw.cx - hw.hw * 0.65, hw.cx + hw.hw * 0.65);
        f.y = clamp(f.y, hw.cy - hw.hh * 0.55, hw.cy + hw.hh * 0.55);
        this._resetSpineBehindHead(f);
      } else if (f.role === 'resident') {
        const pr = this.topology.pondRect;
        const pw = Math.max(320, pr.right - pr.left);
        const ph = Math.max(360, pr.bottom - pr.top);
        f.x = clamp(f.x, pr.left + pw * 0.14, pr.right - pw * 0.12);
        f.y = clamp(f.y, pr.top + ph * 0.22, pr.bottom - ph * 0.10);
        this._resetSpineBehindHead(f);
      }
    }
  }

  _resetSpineBehindHead(f) {
    const bx = -Math.cos(f.heading);
    const by = -Math.sin(f.heading);
    for (let k = 0; k < STATIONS; k++) {
      const px = f.x + bx * k * f.segLen;
      const py = f.y + by * k * f.segLen;
      f.baseSpineX[k] = px;
      f.baseSpineY[k] = py;
      f.spineX[k] = px;
      f.spineY[k] = py;
    }
  }

  /**
   * Tactile Zen Koi Pointer Glide: gentle water wake + startled C-start tail-flick if sweeping right across a fish
   */
  handlePointerGlide(docX, docY, pointerSpeed, timeSec) {
    const sdf = this.topology.evalWaterSDF(docX, docY);
    const inPond = docY >= this.topology.pondRect.top + 30;
    if (sdf > 6 && !inPond) return;

    if (pointerSpeed > 180) {
      this.onRipple(docX, docY, timeSec, clamp(pointerSpeed / 1400, 0.18, 0.52));
    }

    // Fast sweep close to a Koi triggers a poised tail-flick burst + inertial fin glide
    if (pointerSpeed > 520) {
      for (const f of this.fish) {
        const d = Math.hypot(f.x - docX, f.y - docY);
        if (d < f.bodyLength * 0.72 && f.burstEnergy < 0.35) {
          this._triggerTailFlick(f, docX, docY, timeSec);
          break;
        }
      }
    }
  }

  /**
   * Tactile Tap / Click on Open Water or directly on a Koi
   */
  handleWaterTap(docX, docY, timeSec) {
    const sdf = this.topology.evalWaterSDF(docX, docY);
    const inPond = docY >= this.topology.pondRect.top + 24;
    if (sdf > 8 && !inPond) return false;

    // 1. Check if viewer tapped right on a Koi -> graceful C-start flick + Bio-Indicator whisper
    for (const f of this.fish) {
      const d = Math.hypot(f.x - docX, f.y - docY);
      if (d < f.bodyLength * 0.58) {
        this._triggerTailFlick(f, docX, docY, timeSec);
        this._maybeEmitBioPing(f.x, f.y, timeSec);
        return true;
      }
    }

    // 2. Open water tap: spawn crisp circular wave + drop golden bio-nutrient granules!
    this.onRipple(docX, docY, timeSec, 0.88);
    const normX = clamp(docX / Math.max(1, this.topology.docWidth), 0, 1);
    this.onAudioEvent('touch', normX, 0.85);

    const dropCount = inPond ? 3 : 1;
    for (let n = 0; n < dropCount; n++) {
      const slot = this.granules.find((g) => !g.active) || this.granules[n % this.granules.length];
      const ang = (n / dropCount) * TWO_PI + timeSec;
      const rad = n === 0 ? 0 : 12 + n * 5;
      slot.active = true;
      slot.x = docX + Math.cos(ang) * rad;
      slot.y = docY + Math.sin(ang) * rad;
      slot.life = 11.0;
    }

    return true;
  }

  _triggerTailFlick(f, awayFromX, awayFromY, timeSec) {
    const awayAng = Math.atan2(f.y - awayFromY, f.x - awayFromX);
    const diff = wrapAngle(awayAng - f.heading);
    f.heading = wrapAngle(f.heading + clamp(diff, -0.85, 0.85));
    f.burstEnergy = 1.0;
    f.glideTimer = 1.35;

    // Micro-ripple at the caudal tail tip!
    const tailX = f.spineX[STATIONS - 4];
    const tailY = f.spineY[STATIONS - 4];
    this.onRipple(tailX, tailY, timeSec, 0.76);
    this.onAudioEvent('flick', clamp(f.x / Math.max(1, this.topology.docWidth), 0, 1), 0.8);
  }

  _maybeEmitBioPing(docX, docY, timeSec) {
    if (timeSec - this.lastPingTime < 3.4) return;
    this.lastPingTime = timeSec;
    this.onBioPing(docX, docY);
  }

  update(timeSec, dt, scrollY) {
    const safeDt = clamp(dt, 0.001, 0.05);
    const rawVel = (scrollY - this.prevScrollY) / safeDt;
    this.scrollVelocity = lerp(this.scrollVelocity, rawVel, 1 - Math.exp(-safeDt * 10));

    // Hysteresis scroll direction detector (prevents jitter on tiny trackpad tremors)
    if (this.scrollDir * (scrollY - this.scrollExtreme) > 0) {
      this.scrollExtreme = scrollY;
    } else if (this.scrollDir * (scrollY - this.scrollExtreme) < -26) {
      this.scrollDir = -this.scrollDir;
      this.scrollExtreme = scrollY;
    }

    const bigJump = Math.abs(scrollY - this.prevScrollY) > this.topology.viewHeight * 1.4;
    this.prevScrollY = scrollY;
    this.scrollY = scrollY;

    // Update floating golden bio-nutrient granules
    for (const g of this.granules) {
      if (!g.active) continue;
      g.life -= safeDt;
      const flow = this.topology.evalFlowVelocity(g.x, g.y, timeSec);
      g.x += flow.vx * 0.10 * safeDt;
      g.y += flow.vy * 0.10 * safeDt;
      if (g.life <= 0) g.active = false;
    }

    // Update spontaneous Yin-Yang Enso pair circling in Sanctuary Pond
    this._updateEnsoHarmony(timeSec, safeDt);

    // Step every Koi with sub-stepped vertebral constraint integration
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      if (f.role === 'headwaters') {
        this._steerHeadwatersKoi(f, timeSec, safeDt);
      } else if (f.role === 'escort') {
        this._steerEscortKoi(f, timeSec, safeDt, scrollY, bigJump);
      } else {
        this._steerResidentPondKoi(f, timeSec, safeDt, i);
      }
      this._integrateFishSpine(f, timeSec, safeDt);
    }
  }

  _updateEnsoHarmony(timeSec, dt) {
    this.ensoTimer -= dt;
    if (this.ensoPair) {
      this.ensoPair.remaining -= dt;
      this.ensoPair.angle += dt * 0.95;
      if (this.ensoPair.remaining <= 0) {
        this.ensoPair = null;
        this.ensoTimer = 9.0;
      }
      return;
    }

    if (this.ensoTimer <= 0) {
      this.ensoTimer = 7.5;
      const residents = this.fish.filter((f) => f.role === 'resident' && f.burstEnergy < 0.1);
      for (let i = 0; i < residents.length; i++) {
        for (let j = i + 1; j < residents.length; j++) {
          const a = residents[i];
          const b = residents[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist > 65 && dist < 145) {
            this.ensoPair = {
              a,
              b,
              cx: 0.5 * (a.x + b.x),
              cy: 0.5 * (a.y + b.y),
              radius: clamp(dist * 0.46, 42, 66),
              angle: Math.atan2(a.y - b.y, a.x - b.x),
              remaining: 6.2,
            };
            return;
          }
        }
      }
    }
  }

  _findNearestGranule(f, maxRadius) {
    let best = null;
    let bestD = maxRadius;
    for (const g of this.granules) {
      if (!g.active) continue;
      const d = Math.hypot(g.x - f.x, g.y - f.y);
      if (d < bestD) {
        bestD = d;
        best = g;
      }
    }
    return best ? { granule: best, dist: bestD } : null;
  }

  _consumeGranuleIfReached(f, hit, timeSec) {
    if (hit && hit.dist < Math.max(18, f.bodyLength * 0.28)) {
      hit.granule.active = false;
      this.onRipple(hit.granule.x, hit.granule.y, timeSec, 0.58);
      const normX = clamp(f.x / Math.max(1, this.topology.docWidth), 0, 1);
      this.onAudioEvent('bowl', normX, 0.9);
      this._maybeEmitBioPing(f.x, f.y, timeSec);
    }
  }

  _steerHeadwatersKoi(f, timeSec, dt) {
    const hw = this.topology.headwaters;
    const rx = Math.max(40, hw.hw - 26);
    const ry = Math.max(26, hw.hh - 22);

    const foodHit = this._findNearestGranule(f, 150);
    let targetX;
    let targetY;

    if (foodHit) {
      targetX = foodHit.granule.x;
      targetY = foodHit.granule.y;
      this._consumeGranuleIfReached(f, foodHit, timeSec);
    } else {
      const ang = timeSec * 0.48 + f.swimPhase * 0.15 + f.laneBias * 3.0;
      targetX = hw.cx + Math.cos(ang) * rx * 0.68;
      targetY = hw.cy + Math.sin(ang * 1.25) * ry * 0.56;
    }

    // Soft boundary containment inside Headwaters Living Koi Basin
    const dBox = sdRoundedRect(f.x, f.y, hw.cx, hw.cy, rx, ry, 14);
    if (dBox > -8) {
      targetX = hw.cx;
      targetY = hw.cy;
    }

    const desiredHeading = Math.atan2(targetY - f.y, targetX - f.x);
    this._turnToward(f, desiredHeading, 2.5, dt);
    f.speed = lerp(f.speed, (foodHit ? 54 : 34) + f.burstEnergy * 95, 1 - Math.exp(-dt * 5));
  }

  _steerEscortKoi(f, timeSec, dt, scrollY, bigJump) {
    const topo = this.topology;
    const vh = topo.viewHeight;

    // Target progress tracks viewer's scroll down the stream from Headwaters to Sanctuary Pond
    const scrollStart = Math.max(1, topo.streamStartY - vh * 0.48);
    const scrollSpan = Math.max(1, topo.pondRect.top - scrollStart);
    const baseProgress = clamp((scrollY - scrollStart) / scrollSpan, 0.02, 1.04);
    const koiProgress = clamp(baseProgress + f.slotOffset, 0.015, 1.03);

    // Once scrolled deep into the Sanctuary Pond, Escort Koi disperse freely into the open pond!
    if (koiProgress > 0.965) {
      if (bigJump && f.y < topo.pondRect.top - 120) {
        f.x = topo.docWidth * (0.45 + f.laneBias * 0.18);
        f.y = topo.pondRect.top + 85;
        f.heading = Math.PI * 0.5 + f.laneBias * 0.4;
        this._resetSpineBehindHead(f);
      }
      this._steerResidentPondKoi(f, timeSec, dt, 2);
      return;
    }

    const targetSample = topo.sampleStreamByProgress(koiProgress);
    const sway = Math.sin(timeSec * 0.85 + f.slotOffset * 40) * 0.22;
    const laneOffset = (f.laneBias + sway) * targetSample.halfWidth * 0.54;
    const perpX = -targetSample.tanY;
    const perpY = targetSample.tanX;

    let goalX = targetSample.centerX + perpX * laneOffset;
    let goalY = targetSample.docY + perpY * laneOffset;

    if (bigJump && Math.hypot(goalX - f.x, goalY - f.y) > vh * 1.5) {
      f.x = goalX;
      f.y = goalY;
      f.heading = Math.atan2(targetSample.tanY, targetSample.tanX);
      this._resetSpineBehindHead(f);
    }

    // Curious detour toward nearby nutrient granule in stream
    const foodHit = this._findNearestGranule(f, 155);
    if (foodHit) {
      goalX = foodHit.granule.x;
      goalY = foodHit.granule.y;
      this._consumeGranuleIfReached(f, foodHit, timeSec);
    }

    const dx = goalX - f.x;
    const dy = goalY - f.y;
    const distToGoal = Math.hypot(dx, dy);

    // CRITICAL BIOMECHANICAL RULE:
    // - Never freeze at rest: hold living station-keeping poise facing downstream (or current direction)
    // - Never drag tail-first when scrolling up: smoothly execute a forward curved U-turn!
    let desiredHeading;
    let targetSpeed;

    if (distToGoal > 42) {
      desiredHeading = Math.atan2(dy, dx);
      targetSpeed = clamp(44 + distToGoal * 0.72 + Math.abs(this.scrollVelocity) * 0.22, 42, 245);
    } else {
      // Near target station: face smoothly along stream tangent in current scroll direction
      const localS = topo.sampleStreamAtY(f.y);
      const dirSign = this.scrollDir >= 0 ? 1 : -1;
      desiredHeading = Math.atan2(localS.tanY * dirSign, localS.tanX * dirSign)
                     + Math.sin(timeSec * 1.1 + f.slotOffset * 30) * 0.11;
      // Gentle forward drift + continuous fin/tail hover undulation (never frozen!)
      targetSpeed = 20 + distToGoal * 0.45;
    }

    // Keep safely inside recessed stream walls
    const localStream = topo.sampleStreamAtY(f.y);
    const offCenter = f.x - localStream.centerX;
    const safeHalfW = Math.max(20, localStream.halfWidth - 22);
    if (Math.abs(offCenter) > safeHalfW) {
      const pullToCenter = Math.atan2(localStream.tanY * 28, localStream.centerX - f.x);
      desiredHeading = pullToCenter;
    }

    this._turnToward(f, desiredHeading, 2.75, dt);
    f.speed = lerp(f.speed, targetSpeed + f.burstEnergy * 120, 1 - Math.exp(-dt * 6));
  }

  _steerResidentPondKoi(f, timeSec, dt, idx) {
    const pr = this.topology.pondRect;
    const pw = Math.max(360, pr.right - pr.left);
    const ph = Math.max(400, pr.bottom - pr.top);

    const minX = pr.left + pw * 0.11;
    const maxX = pr.right - pw * 0.08;
    const minY = pr.top + ph * 0.19;
    const maxY = pr.bottom - ph * 0.08;

    let desiredHeading = f.heading;
    let cruiseSpeed = 42;

    // Priority 1: Curious convergence toward floating golden bio-nutrient granules
    const foodHit = this._findNearestGranule(f, 290);
    if (foodHit) {
      desiredHeading = Math.atan2(foodHit.granule.y - f.y, foodHit.granule.x - f.x);
      cruiseSpeed = lerp(52, 92, clamp(1 - foodHit.dist / 290, 0, 1));
      this._consumeGranuleIfReached(f, foodHit, timeSec);
    } else if (this.ensoPair && (this.ensoPair.a === f || this.ensoPair.b === f)) {
      // Priority 2: Poetic Yin-Yang Enso pair circling harmoniously
      const ep = this.ensoPair;
      const offsetAng = ep.a === f ? ep.angle : ep.angle + Math.PI;
      const tx = ep.cx + Math.cos(offsetAng + 0.45) * ep.radius;
      const ty = ep.cy + Math.sin(offsetAng + 0.45) * ep.radius;
      desiredHeading = Math.atan2(ty - f.y, tx - f.x);
      cruiseSpeed = 48;
    } else {
      // Priority 3: Serene meditative figure-8 / elliptical pond patrol (including gliding under bamboo canopy!)
      const t = timeSec * (0.20 + (idx % 3) * 0.04) + f.orbitPhase;
      const cx = 0.5 * (minX + maxX);
      const cy = 0.5 * (minY + maxY);
      const rx = (maxX - minX) * 0.42;
      const ry = (maxY - minY) * 0.39;
      const wx = cx + Math.cos(t) * rx + Math.sin(t * 1.7 + idx) * 40;
      const wy = cy + Math.sin(t * 0.85 + idx * 0.4) * ry;
      desiredHeading = Math.atan2(wy - f.y, wx - f.x);
      cruiseSpeed = 38 + (idx % 4) * 4;
    }

    // Soft repulsion from mossy shoreline boulders
    const pad = 42;
    if (f.x < minX + pad || f.x > maxX - pad || f.y < minY + pad || f.y > maxY - pad) {
      const centerAng = Math.atan2(0.5 * (minY + maxY) - f.y, 0.5 * (minX + maxX) - f.x);
      desiredHeading = centerAng;
    }

    // Gentle mutual separation so Koi never awkwardly stack directly on top of each other
    for (const other of this.fish) {
      if (other === f || other.role === 'headwaters') continue;
      const dx = f.x - other.x;
      const dy = f.y - other.y;
      const d = Math.hypot(dx, dy);
      if (d > 1 && d < 52) {
        const pushAng = Math.atan2(dy, dx);
        desiredHeading = wrapAngle(desiredHeading + wrapAngle(pushAng - desiredHeading) * 0.35);
      }
    }

    this._turnToward(f, desiredHeading, 2.1, dt);
    const glideBrake = f.glideTimer > 0 && f.burstEnergy < 0.25 ? 0.82 : 1.0;
    f.speed = lerp(f.speed, cruiseSpeed * glideBrake + f.burstEnergy * 135, 1 - Math.exp(-dt * 4.5));
  }

  _turnToward(f, targetHeading, maxTurnRate, dt) {
    const diff = wrapAngle(targetHeading - f.heading);
    const rate = maxTurnRate + f.burstEnergy * 2.4;
    const step = clamp(diff, -rate * dt, rate * dt);
    f.heading = wrapAngle(f.heading + step);

    // Smooth 3D body banking roll proportional to angular velocity
    const normTurn = clamp(step / Math.max(1e-4, rate * dt), -1, 1);
    f.bodyRoll = lerp(f.bodyRoll, normTurn * 0.85, 1 - Math.exp(-dt * 8));
  }

  _integrateFishSpine(f, timeSec, dt) {
    f.burstEnergy = Math.max(0, f.burstEnergy - dt * 1.45);
    f.glideTimer = Math.max(0, f.glideTimer - dt);

    // Advance head forward along current heading
    f.x += Math.cos(f.heading) * f.speed * dt;
    f.y += Math.sin(f.heading) * f.speed * dt;

    // Living tail cadence: NEVER drops below 2.7 rad/s so idle Koi gently feather fins & tail in current!
    const cadence = 2.75 + (f.speed / Math.max(45, f.bodyLength)) * 4.2 + f.burstEnergy * 7.5;
    f.swimPhase = (f.swimPhase + cadence * dt) % (TWO_PI * 32);

    f.baseSpineX[0] = f.x;
    f.baseSpineY[0] = f.y;

    // Exact arclength follow-the-leader vertebral chain
    for (let k = 1; k < STATIONS; k++) {
      const px = f.baseSpineX[k - 1];
      const py = f.baseSpineY[k - 1];
      let dx = f.baseSpineX[k] - px;
      let dy = f.baseSpineY[k] - py;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-4) {
        const s = f.segLen / dist;
        f.baseSpineX[k] = px + dx * s;
        f.baseSpineY[k] = py + dy * s;
      } else {
        f.baseSpineX[k] = px - Math.cos(f.heading) * f.segLen;
        f.baseSpineY[k] = py - Math.sin(f.heading) * f.segLen;
      }
    }

    // Superimpose smooth carangiform traveling muscle wave (zero amplitude at rigid head, silky whip at tail!)
    const glideDamp = f.glideTimer > 0 && f.burstEnergy < 0.2 ? 0.65 : 1.0;
    const maxWavePx = f.bodyLength * (0.055 + clamp(f.speed / 220, 0, 0.045) + f.burstEnergy * 0.05) * glideDamp;

    for (let k = 0; k < STATIONS; k++) {
      const s = k / (STATIONS - 1);
      const k0 = Math.max(0, k - 1);
      const k1 = Math.min(STATIONS - 1, k + 1);
      const tx = f.baseSpineX[k0] - f.baseSpineX[k1];
      const ty = f.baseSpineY[k0] - f.baseSpineY[k1];
      const tLen = Math.hypot(tx, ty) || 1;
      const nx = -ty / tLen;
      const ny = tx / tLen;

      // Rigid skull/opercular region (s < 0.16), smooth carangiform envelope toward caudal fin
      const env = Math.pow(smoothstep(0.10, 0.96, s), 1.55);
      const lat = env * maxWavePx * Math.sin(f.swimPhase - s * 4.6);

      f.spineX[k] = f.baseSpineX[k] + nx * lat;
      f.spineY[k] = f.baseSpineY[k] + ny * lat;
    }

    // Depth-calibrated sun shadow offset along SE sun vector
    const depthFactor = f.role === 'headwaters' ? 0.72 : f.role === 'escort' ? 0.92 : 1.15;
    f.shadowOffsetX = 11.5 * depthFactor;
    f.shadowOffsetY = 9.8 * depthFactor;
  }

  getVisibleFish(scrollY, viewHeight) {
    const pad = 180;
    const minY = scrollY - pad;
    const maxY = scrollY + viewHeight + pad;
    return this.fish.filter((f) => f.y >= minY && f.y <= maxY);
  }
}
