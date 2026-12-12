/**
 * GOSHU KOHSAN v3 — UNIFIED TOP-DOWN WORLD TOPOLOGY ENGINE
 *
 * Single geometric & spatial source of truth uniting:
 *   1. Act I 90° Top-Down 5-Stage ZLD Complex + Headwaters Confluence Koi Basin
 *   2. Full-page 3D Karesansui Raked Quartz Sand Courtyard + Calm Typography Zones
 *   3. Recessed 3D Meandering S-Curve Koi Stream (Fritsch-Carlson C1 Hermite + 2D Euclidean SDF)
 *   4. Organic Mossy Boulder & Bamboo-Shadow Sanctuary Koi Pond Finale
 */

const LUT_ROWS = 256;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(e0, e1, x) {
  const d = e1 - e0;
  if (Math.abs(d) < 1e-6) return x >= e1 ? 1 : 0;
  const t = clamp((x - e0) / d, 0, 1);
  return t * t * (3 - 2 * t);
}

function hermiteC1(v1, v2, m1, m2, dy, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * v1 + h10 * dy * m1 + h01 * v2 + h11 * dy * m2;
}

export function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - Math.max(0, hw - r);
  const qy = Math.abs(py - cy) - Math.max(0, hh - r);
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

export function sminPoly(a, b, k) {
  if (k <= 1e-5) return Math.min(a, b);
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b * (1 - h) + a * h - k * h * (1 - h);
}

export class WorldTopology {
  constructor() {
    this.docWidth = 1440;
    this.docHeight = 6400;
    this.viewHeight = 810;
    this.heroBottom = 900;

    // 5 ZLD Treatment Units + 1 Confluence Headwaters Koi Basin in document px
    this.zldSlot = { left: 520, top: 96, width: 860, height: 740, right: 1380, bottom: 836 };
    this.zldUnits = []; // [{ id, cx, cy, hw, hh, radius, isCircle, tagAnchorX, tagAnchorY }]
    this.zldMap = {};
    this.headwaters = { cx: 940, cy: 745, hw: 188, hh: 78, radius: 34 };

    // Stream vertical span in document pixels (starts seamlessly inside headwaters!)
    this.streamStartY = 745;
    this.streamEndY = 5400;

    // Full-bleed Bamboo & Moss Sanctuary Pond bounds in document pixels
    this.pondRect = {
      left: 0,
      right: 1440,
      top: 5360,
      bottom: 6200,
    };

    // Calm troweled sand zones under text/cards (max 20 uploaded to GPU)
    this.calmZones = [];

    // High-resolution CPU stream spline lookup (512 rows)
    this.cpuRows = 512;
    this.cpuCenterX = new Float32Array(this.cpuRows);
    this.cpuHalfWidth = new Float32Array(this.cpuRows);
    this.cpuRiffle = new Float32Array(this.cpuRows);
    this.cpuTanX = new Float32Array(this.cpuRows);
    this.cpuTanY = new Float32Array(this.cpuRows);
    this.cpuArcLen = new Float32Array(this.cpuRows);
    this.totalStreamArcLength = 1;

    // 256x1 RGBA8 GPU LUT: R = centerXNorm, G = halfWidthNorm * 2.5, B = riffleIntensity, A = tanX * 0.5 + 0.5
    this.gpuLutBytes = new Uint8Array(LUT_ROWS * 4);
    this.dirtyGPU = true;
  }

  measureFromDOM() {
    const vw = Math.max(320, document.documentElement.clientWidth || window.innerWidth || 1440);
    const vh = Math.max(500, window.innerHeight || 810);
    const scrollY =
      window.scrollY ||
      document.documentElement.scrollTop ||
      document.body.scrollTop ||
      0;

    this.docWidth = vw;
    this.viewHeight = vh;

    const heroEl = document.getElementById('zldHeroSection');
    const slotEl = document.getElementById('zldStageSlot');
    const pondEl = document.getElementById('sanctuarySection');

    if (heroEl) {
      const hr = heroEl.getBoundingClientRect();
      this.heroBottom = hr.top + scrollY + hr.height;
    } else {
      this.heroBottom = vh;
    }

    if (slotEl) {
      const sr = slotEl.getBoundingClientRect();
      this.zldSlot = {
        left: sr.left,
        top: sr.top + scrollY,
        width: Math.max(280, sr.width),
        height: Math.max(380, sr.height),
        right: sr.right,
        bottom: sr.top + scrollY + Math.max(380, sr.height),
      };
    } else {
      this.zldSlot = {
        left: vw * 0.36,
        top: 96,
        width: vw * 0.60,
        height: vh - 124,
        right: vw * 0.96,
        bottom: vh - 28,
      };
    }

    this._computeZldLayout();

    if (pondEl) {
      const pr = pondEl.getBoundingClientRect();
      this.pondRect = {
        left: 0,
        right: vw,
        top: pr.top + scrollY,
        bottom: pr.top + scrollY + Math.max(vh * 0.92, pr.height),
      };
    } else {
      this.pondRect = {
        left: 0,
        right: vw,
        top: 5200,
        bottom: 5200 + vh,
      };
    }

    // Stream starts right inside the Headwaters Confluence Koi Basin and overlaps into Sanctuary Pond
    this.streamStartY = this.headwaters.cy + this.headwaters.hh * 0.15;
    this.streamEndY = this.pondRect.top + Math.min(130, vh * 0.16);
    this.docHeight = Math.max(
      document.documentElement.scrollHeight || 6000,
      this.pondRect.bottom
    );

    this._measureCalmSandZones(scrollY);
    this._anchorPoints = this._computeStreamAnchors(vw, scrollY);
    this._rebuildSplineAndLUT();
  }

  _computeZldLayout() {
    const s = this.zldSlot;
    const W = s.width;
    const H = s.height;
    const L = s.left;
    const T = s.top;
    const compact = W < 540;

    // 90° Top-Down Hydraulic Layout inside zldSlot:
    // Row 1: [1. WWTP (Aeration + Clarifier)]  --->  [2. Scrubber De-odor (Cylindrical Tower)]
    //Mid-R:                                         [3. Filter Press (Plate Press + Dry Cake + Return)]
    // Row 2: [4. Water Reclamation (UF/RO)]    --->  [5. Evaporator (MVR Crystallizer + Salt)]
    // Row 3:            \---------> [6. Headwaters Living Koi Basin] <---------/

    const wwtp = {
      id: 'wwtp',
      cx: L + W * (compact ? 0.31 : 0.29),
      cy: T + H * 0.20,
      hw: W * (compact ? 0.27 : 0.245),
      hh: H * 0.138,
      radius: 14,
      isCircle: false,
    };

    const scrubber = {
      id: 'scrubber',
      cx: L + W * (compact ? 0.79 : 0.78),
      cy: T + H * 0.145,
      hw: Math.min(W * 0.145, H * 0.108),
      hh: Math.min(W * 0.145, H * 0.108),
      radius: Math.min(W * 0.145, H * 0.108),
      isCircle: true,
    };

    const filterPress = {
      id: 'filter-press',
      cx: L + W * (compact ? 0.77 : 0.76),
      cy: T + H * 0.395,
      hw: W * (compact ? 0.20 : 0.185),
      hh: H * 0.095,
      radius: 12,
      isCircle: false,
    };

    const reclamation = {
      id: 'reclamation',
      cx: L + W * (compact ? 0.28 : 0.27),
      cy: T + H * 0.565,
      hw: W * (compact ? 0.24 : 0.22),
      hh: H * 0.112,
      radius: 14,
      isCircle: false,
    };

    const evaporator = {
      id: 'evaporator',
      cx: L + W * (compact ? 0.76 : 0.755),
      cy: T + H * 0.635,
      hw: W * (compact ? 0.205 : 0.19),
      hh: H * 0.108,
      radius: 14,
      isCircle: false,
    };

    const headwaters = {
      id: 'headwaters',
      cx: L + W * 0.50,
      cy: T + H * 0.875,
      hw: W * (compact ? 0.31 : 0.275),
      hh: H * 0.105,
      radius: Math.min(38, H * 0.075),
      isCircle: false,
    };

    this.headwaters = headwaters;
    this.zldUnits = [wwtp, scrubber, filterPress, reclamation, evaporator];
    this.zldMap = {
      wwtp,
      scrubber,
      'filter-press': filterPress,
      reclamation,
      evaporator,
      headwaters,
    };
  }

  _measureCalmSandZones(scrollY) {
    const els = document.querySelectorAll('.sand-calm');
    const zones = [];
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      if (el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 16) continue;
      zones.push({
        cx: r.left + r.width * 0.5,
        cy: r.top + scrollY + r.height * 0.5,
        hw: r.width * 0.5 + 26,
        hh: r.height * 0.5 + 22,
      });
      if (zones.length >= 20) break;
    }
    this.calmZones = zones;
  }

  _computeStreamAnchors(vw, scrollY) {
    const isMobile = vw < 900;
    const headNormX = clamp(this.headwaters.cx / Math.max(1, vw), 0.18, 0.86);

    const secBounds = (id, fallbackT) => {
      const el = document.getElementById(id);
      if (!el) {
        const y = lerp(this.streamStartY, this.streamEndY, fallbackT);
        return { top: y - 200, mid: y, bot: y + 200 };
      }
      const r = el.getBoundingClientRect();
      const top = r.top + scrollY;
      const bot = r.bottom + scrollY;
      return { top, mid: 0.5 * (top + bot), bot };
    };

    const s1 = secBounds('chapterHeritage', 0.15);   // Left sand terrace -> Right stream bend
    const s2 = secBounds('chapterCycle', 0.33);      // Right sand terrace -> Left stream bend
    const s3 = secBounds('chapterSolutions', 0.50);  // Left sand terrace -> Right stream bend
    const s4 = secBounds('ourProject', 0.71);        // Wide Right/Center-Right project terrace -> Left stream bend
    const s5 = secBounds('chapterInsights', 0.89);   // Left sand terrace -> Right-center cascade into Pond

    if (isMobile) {
      // On narrow phones, keep stream weaving rhythmically near outer margins so reading terraces stay clear
      return [
        { y: this.streamStartY,        x: headNormX, hw: 0.145, riffle: 0.80 },
        { y: this.streamStartY + 120,  x: clamp(headNormX + 0.08, 0.58, 0.84), hw: 0.105, riffle: 0.45 },
        { y: s1.mid,                   x: 0.84,      hw: 0.115, riffle: 0.18 },
        { y: s2.mid,                   x: 0.16,      hw: 0.110, riffle: 0.24 },
        { y: s3.mid,                   x: 0.84,      hw: 0.112, riffle: 0.20 },
        { y: s4.top + 140,             x: 0.12,      hw: 0.092, riffle: 0.32 },
        { y: s4.bot - 140,             x: 0.13,      hw: 0.096, riffle: 0.25 },
        { y: s5.mid,                   x: 0.82,      hw: 0.122, riffle: 0.30 },
        { y: this.pondRect.top - 30,   x: 0.52,      hw: 0.185, riffle: 0.88 },
        { y: this.streamEndY,          x: 0.48,      hw: 0.340, riffle: 0.95 },
      ];
    }

    return [
      { y: this.streamStartY,                 x: headNormX, hw: 0.088, riffle: 0.82 },
      { y: this.streamStartY + 135,           x: clamp(headNormX + 0.04, 0.60, 0.78), hw: 0.064, riffle: 0.48 },
      { y: s1.mid,                            x: 0.75,      hw: 0.088, riffle: 0.15 },
      { y: 0.5 * (s1.bot + s2.top),           x: 0.50,      hw: 0.062, riffle: 0.42 },
      { y: s2.mid,                            x: 0.24,      hw: 0.086, riffle: 0.16 },
      { y: 0.5 * (s2.bot + s3.top),           x: 0.52,      hw: 0.060, riffle: 0.44 },
      { y: s3.mid,                            x: 0.76,      hw: 0.084, riffle: 0.18 },
      { y: s4.top + 130,                      x: 0.17,      hw: 0.068, riffle: 0.36 },
      { y: s4.mid,                            x: 0.135,     hw: 0.072, riffle: 0.18 },
      { y: s4.bot - 110,                      x: 0.18,      hw: 0.070, riffle: 0.30 },
      { y: s5.mid,                            x: 0.73,      hw: 0.088, riffle: 0.22 },
      { y: this.pondRect.top - 36,            x: 0.50,      hw: 0.125, riffle: 0.86 },
      { y: this.streamEndY,                   x: 0.47,      hw: 0.250, riffle: 0.96 },
    ];
  }

  _rebuildSplineAndLUT() {
    const rawPts = (this._anchorPoints || []).slice().sort((a, b) => a.y - b.y);
    if (rawPts.length < 2) return;

    const pts = [rawPts[0]];
    for (let i = 1; i < rawPts.length; i++) {
      const p = rawPts[i];
      const prev = pts[pts.length - 1];
      pts.push({
        y: Math.max(prev.y + 44, p.y),
        x: p.x,
        hw: p.hw,
        riffle: p.riffle,
      });
    }

    const n = pts.length;
    const calcSlopes = (key) => {
      const d = new Float32Array(n - 1);
      const m = new Float32Array(n);
      for (let i = 0; i < n - 1; i++) {
        d[i] = (pts[i + 1][key] - pts[i][key]) / Math.max(1, pts[i + 1].y - pts[i].y);
      }
      m[0] = d[0];
      m[n - 1] = d[n - 2];
      for (let i = 1; i < n - 1; i++) {
        if (d[i - 1] * d[i] <= 0) {
          m[i] = 0;
        } else {
          const dy0 = pts[i].y - pts[i - 1].y;
          const dy1 = pts[i + 1].y - pts[i].y;
          const w1 = 2 * dy1 + dy0;
          const w2 = dy1 + 2 * dy0;
          m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
        }
      }
      for (let i = 0; i < n - 1; i++) {
        if (Math.abs(d[i]) < 1e-8) {
          m[i] = 0;
          m[i + 1] = 0;
        } else {
          const a = m[i] / d[i];
          const b = m[i + 1] / d[i];
          const h = Math.hypot(a, b);
          if (h > 3) {
            const s = 3 / h;
            m[i] = s * a * d[i];
            m[i + 1] = s * b * d[i];
          }
        }
      }
      return m;
    };

    const mx = calcSlopes('x');
    const mhw = calcSlopes('hw');
    const mrf = calcSlopes('riffle');

    const evalAtY = (docY) => {
      const y = clamp(docY, pts[0].y, pts[n - 1].y);
      let seg = 0;
      while (seg < n - 2 && y > pts[seg + 1].y) seg++;
      const p1 = pts[seg];
      const p2 = pts[seg + 1];
      const dy = Math.max(1, p2.y - p1.y);
      const u = clamp((y - p1.y) / dy, 0, 1);
      return {
        xNorm: clamp(hermiteC1(p1.x, p2.x, mx[seg], mx[seg + 1], dy, u), 0.07, 0.93),
        hwNorm: clamp(hermiteC1(p1.hw, p2.hw, mhw[seg], mhw[seg + 1], dy, u), 0.042, 0.42),
        riffle: clamp(hermiteC1(p1.riffle, p2.riffle, mrf[seg], mrf[seg + 1], dy, u), 0, 1),
      };
    };

    const spanY = Math.max(1, this.streamEndY - this.streamStartY);
    let arc = 0;
    let prevX = 0;
    let prevY = this.streamStartY;

    for (let i = 0; i < this.cpuRows; i++) {
      const v = i / (this.cpuRows - 1);
      const docY = this.streamStartY + v * spanY;
      const s = evalAtY(docY);
      const cx = s.xNorm * this.docWidth;
      const hw = s.hwNorm * this.docWidth;

      this.cpuCenterX[i] = cx;
      this.cpuHalfWidth[i] = hw;
      this.cpuRiffle[i] = s.riffle;

      if (i > 0) {
        arc += Math.hypot(cx - prevX, docY - prevY);
      }
      this.cpuArcLen[i] = arc;
      prevX = cx;
      prevY = docY;
    }
    this.totalStreamArcLength = Math.max(1, arc);

    const dyStep = spanY / (this.cpuRows - 1);
    for (let i = 0; i < this.cpuRows; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(this.cpuRows - 1, i + 1);
      const dx = this.cpuCenterX[i1] - this.cpuCenterX[i0];
      const dy = Math.max(1e-3, (i1 - i0) * dyStep);
      const len = Math.hypot(dx, dy);
      this.cpuTanX[i] = dx / len;
      this.cpuTanY[i] = dy / len;
    }

    for (let r = 0; r < LUT_ROWS; r++) {
      const v = r / (LUT_ROWS - 1);
      const docY = this.streamStartY + v * spanY;
      const s = evalAtY(docY);

      const cf = v * (this.cpuRows - 1);
      const ci = Math.min(this.cpuRows - 1, Math.round(cf));
      const tx = this.cpuTanX[ci];

      const o = r * 4;
      this.gpuLutBytes[o + 0] = Math.round(clamp(s.xNorm, 0, 1) * 255);
      this.gpuLutBytes[o + 1] = Math.round(clamp(s.hwNorm * 2.5, 0, 1) * 255);
      this.gpuLutBytes[o + 2] = Math.round(clamp(s.riffle, 0, 1) * 255);
      this.gpuLutBytes[o + 3] = Math.round(clamp(tx * 0.5 + 0.5, 0, 1) * 255);
    }

    this.dirtyGPU = true;
  }

  sampleStreamAtY(docY) {
    const spanY = Math.max(1, this.streamEndY - this.streamStartY);
    const t = clamp((docY - this.streamStartY) / spanY, 0, 1) * (this.cpuRows - 1);
    const i0 = Math.floor(t);
    const i1 = Math.min(this.cpuRows - 1, i0 + 1);
    const f = t - i0;

    return {
      centerX: lerp(this.cpuCenterX[i0], this.cpuCenterX[i1], f),
      halfWidth: lerp(this.cpuHalfWidth[i0], this.cpuHalfWidth[i1], f),
      riffle: lerp(this.cpuRiffle[i0], this.cpuRiffle[i1], f),
      tanX: lerp(this.cpuTanX[i0], this.cpuTanX[i1], f),
      tanY: lerp(this.cpuTanY[i0], this.cpuTanY[i1], f),
      arcLen: lerp(this.cpuArcLen[i0], this.cpuArcLen[i1], f),
    };
  }

  sampleStreamByProgress(u) {
    const targetArc = clamp(u, 0, 1) * this.totalStreamArcLength;
    let lo = 0;
    let hi = this.cpuRows - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cpuArcLen[mid] < targetArc) lo = mid;
      else hi = mid;
    }
    const a0 = this.cpuArcLen[lo];
    const a1 = Math.max(a0 + 1e-4, this.cpuArcLen[hi]);
    const f = clamp((targetArc - a0) / (a1 - a0), 0, 1);
    const spanY = Math.max(1, this.streamEndY - this.streamStartY);
    const docY = this.streamStartY + ((lo + f) / (this.cpuRows - 1)) * spanY;
    return { docY, ...this.sampleStreamAtY(docY) };
  }

  /**
   * True 2D Euclidean Water Signed Distance Field (< 0 inside living water, > 0 on dry land/boulders).
   * Unites:
   *   1. Headwaters Living Koi Basin (at bottom of ZLD Complex)
   *   2. Meandering S-Curve Stream
   *   3. Open water interior of the Bamboo & Moss Sanctuary Pond (inset slightly from mossy border boulders)
   */
  evalWaterSDF(docX, docY) {
    // 1. Headwaters Living Koi Basin SDF
    const hw = this.headwaters;
    const headSDF = sdRoundedRect(docX, docY, hw.cx, hw.cy, hw.hw - 8, hw.hh - 8, Math.max(12, hw.radius - 6));

    // 2. True 2D Euclidean capsule-segment stream SDF
    let streamSDF = 1e5;
    const spanY = Math.max(1, this.streamEndY - this.streamStartY);
    if (docY >= this.streamStartY - 160 && docY <= this.streamEndY + 180) {
      const rowStepY = spanY / (this.cpuRows - 1);
      const centerIdx = Math.round(
        clamp((docY - this.streamStartY) / spanY, 0, 1) * (this.cpuRows - 1)
      );
      const stride = 3;
      const radiusRows = Math.ceil(320 / Math.max(1, rowStepY));
      const iStart = Math.max(0, centerIdx - radiusRows);
      const iEnd = Math.min(this.cpuRows - stride - 1, centerIdx + radiusRows);

      for (let i = iStart; i <= iEnd; i += stride) {
        const j = Math.min(this.cpuRows - 1, i + stride);
        const ax = this.cpuCenterX[i];
        const ay = this.streamStartY + i * rowStepY;
        const bx = this.cpuCenterX[j];
        const by = this.streamStartY + j * rowStepY;

        const abx = bx - ax;
        const aby = by - ay;
        const ab2 = Math.max(1e-4, abx * abx + aby * aby);
        const h = clamp(((docX - ax) * abx + (docY - ay) * aby) / ab2, 0, 1);
        const px = ax + abx * h;
        const py = ay + aby * h;
        const r = lerp(this.cpuHalfWidth[i], this.cpuHalfWidth[j], h);
        const d = Math.hypot(docX - px, docY - py) - r;
        if (d < streamSDF) streamSDF = d;
      }
    }

    // 3. Sanctuary Pond open-water swimming basin (inset from outer mossy shore boulders)
    const pr = this.pondRect;
    const pw = Math.max(320, pr.right - pr.left);
    const ph = Math.max(380, pr.bottom - pr.top);
    const marginX = pw * 0.085;
    const marginTop = ph * 0.15;
    const marginBot = ph * 0.055;
    const pcx = 0.5 * (pr.left + pr.right);
    const pcy = 0.5 * (pr.top + marginTop + pr.bottom - marginBot);
    const phw = Math.max(100, 0.5 * pw - marginX);
    const phh = Math.max(120, 0.5 * (ph - marginTop - marginBot));
    const pondSDF = sdRoundedRect(docX, docY, pcx, pcy, phw, phh, Math.min(phw, phh) * 0.32);

    const upperUnion = sminPoly(headSDF, streamSDF, 34.0);
    return sminPoly(upperUnion, pondSDF, 54.0);
  }

  evalFlowVelocity(docX, docY, timeSec = 0) {
    const hw = this.headwaters;
    // Inside Headwaters Confluence Basin: gentle twin-inflow circulation + southward draw toward spillway
    if (docY < hw.cy + hw.hh * 0.65) {
      const dx = (docX - hw.cx) / Math.max(40, hw.hw);
      const dy = (docY - hw.cy) / Math.max(30, hw.hh);
      return {
        vx: -dy * 14 - dx * 6 + Math.sin(timeSec * 0.7 + dy * 2.0) * 5,
        vy: 12 + Math.max(0, dy) * 18,
      };
    }

    const inPond = smoothstep(this.pondRect.top + 30, this.pondRect.top + 210, docY);
    if (inPond < 0.99) {
      const s = this.sampleStreamAtY(docY);
      const speed = 46 + s.riffle * 38;
      let vx = s.tanX * speed;
      let vy = s.tanY * speed;
      if (inPond > 0.01) {
        const pondVel = this._pondEddyVelocity(docX, docY, timeSec);
        vx = lerp(vx, pondVel.vx, inPond);
        vy = lerp(vy, pondVel.vy, inPond);
      }
      return { vx, vy };
    }

    return this._pondEddyVelocity(docX, docY, timeSec);
  }

  _pondEddyVelocity(docX, docY, timeSec) {
    const pr = this.pondRect;
    const cx = 0.5 * (pr.left + pr.right);
    const cy = lerp(pr.top, pr.bottom, 0.54);
    const rx = Math.max(180, (pr.right - pr.left) * 0.36);
    const ry = Math.max(140, (pr.bottom - pr.top) * 0.32);
    const nx = (docX - cx) / rx;
    const ny = (docY - cy) / ry;

    const vx = -ny * 15 + Math.sin(ny * 2.4 + timeSec * 0.35) * 4.5;
    const vy = nx * 11 + Math.cos(nx * 2.1 - timeSec * 0.30) * 4.0;
    return { vx, vy };
  }
}
