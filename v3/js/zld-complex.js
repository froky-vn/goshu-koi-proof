/**
 * GOSHU KOHSAN v3 — 90° TOP-DOWN 5-STAGE ZLD ARCHITECTURAL COMPLEX RENDERER
 *
 * Renders the living Zero Liquid Discharge (ZLD) hydraulic scale model in strict
 * 90° top-down orthographic projection embedded directly into the Karesansui
 * quartz sand courtyard, using photographic architectural materials
 * (zld-materials.webp + influent-plate.jpg) and pouring twin purified streams
 * directly into the live WebGL2 Headwaters Living Koi Basin underneath.
 *
 * 5 Closed-Loop Stages:
 *   1. WWTP              : Raw dark influent -> diffused aeration -> rotary clarifier
 *   2. Scrubber De-odor  : Foul odor duct -> rotary wet mist wash -> clean air plume
 *   3. Filter Press      : Excess sludge -> plate press -> dry sludge cakes + filtrate return to WWTP
 *   4. Water Reclamation : Clarified feed -> UF/RO membranes -> turquoise permeate + brine to Evaporator
 *   5. Evaporator        : Brine concentrate -> MVR thermal crystallizer -> dry white salt + distilled condensate
 */

import { clamp, lerp } from './world-topology.js';

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export class ZldComplexRenderer {
  constructor(canvas, topology) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.topology = topology;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    this.cssWidth = 1440;
    this.cssHeight = 810;

    // Interactive operating parameters
    this.loadFactor = 1.0;        // [0.60 .. 1.45] controlled by user slider
    this.activeStationId = null;  // Hovered or selected station ('wwtp' | 'scrubber' | 'filter-press' | 'reclamation' | 'evaporator')
    this.tracerBoost = 0;         // Brief pulse when user clicks a station or adjusts load

    // Photographic canvas patterns
    this.patterns = {
      concrete: null,
      steel: null,
      sludge: null,
      salt: null,
    };
    this.influentImg = null;

    // Pre-seeded deterministic particle pools (zero GC allocation per frame)
    this.bubbles = Array.from({ length: 46 }, (_, i) => ({
      u: (i * 0.371) % 1,
      v: (i * 0.618) % 1,
      r: 1.3 + (i % 4) * 0.65,
      phase: i * 1.13,
    }));

    this.airPlumes = Array.from({ length: 14 }, (_, i) => ({
      seed: i / 14,
      angle: -0.65 + (i % 5) * 0.16,
    }));
  }

  async loadMaterials() {
    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed loading ${src}`));
        img.src = src;
      });

    const [matAtlas, infImg] = await Promise.all([
      loadImg('./assets/zld-materials.webp'),
      loadImg('./assets/influent-plate.jpg').catch(() => null),
    ]);

    this.influentImg = infImg;
    const aw = matAtlas.naturalWidth || 1024;
    const ah = matAtlas.naturalHeight || 1024;
    const hw = Math.floor(aw * 0.5);
    const hh = Math.floor(ah * 0.5);

    const slicePattern = (sx, sy, scaleSize) => {
      const c = document.createElement('canvas');
      c.width = scaleSize;
      c.height = scaleSize;
      const g = c.getContext('2d');
      // Inset by 6px to avoid quadrant seam lines
      g.drawImage(matAtlas, sx + 6, sy + 6, hw - 12, hh - 12, 0, 0, scaleSize, scaleSize);
      return this.ctx.createPattern(c, 'repeat');
    };

    this.patterns.concrete = slicePattern(0, 0, 180);
    this.patterns.steel = slicePattern(hw, 0, 160);
    this.patterns.sludge = slicePattern(0, hh, 140);
    this.patterns.salt = slicePattern(hw, hh, 140);
  }

  resize(cssWidth, cssHeight) {
    this.cssWidth = Math.max(320, cssWidth);
    this.cssHeight = Math.max(400, cssHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.0);

    const pw = Math.round(this.cssWidth * this.dpr);
    const ph = Math.round(this.cssHeight * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  setLoadFactor(val) {
    this.loadFactor = clamp(val, 0.6, 1.45);
    this.tracerBoost = 1.0;
  }

  setActiveStation(id) {
    if (this.activeStationId !== id) {
      this.activeStationId = id;
      if (id) this.tracerBoost = 1.0;
    }
  }

  /**
   * Hit-test document coordinates against the 5 ZLD stations (for canvas pointer hover/click)
   */
  hitTestStation(docX, docY) {
    for (const u of this.topology.zldUnits) {
      if (u.isCircle) {
        if (Math.hypot(docX - u.cx, docY - u.cy) <= u.radius + 8) return u.id;
      } else {
        if (Math.abs(docX - u.cx) <= u.hw + 6 && Math.abs(docY - u.cy) <= u.hh + 6) return u.id;
      }
    }
    return null;
  }

  render(timeSec, scrollY, dt) {
    const ctx = this.ctx;
    this.tracerBoost = Math.max(0, this.tracerBoost - dt * 0.9);

    // Optimization: completely clear & skip drawing when scrolled past the ZLD Hero courtyard
    if (scrollY > this.topology.heroBottom + 140) {
      if (!this._wasCleared) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this._wasCleared = true;
      }
      return;
    }
    this._wasCleared = false;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    ctx.save();
    ctx.translate(0, -scrollY);

    const m = this.topology.zldMap;
    if (!m.wwtp) {
      ctx.restore();
      return;
    }

    // 1. Draw all inter-stage hydraulic pipes, gas ducts & open purified launders first (beneath tank rims)
    this._drawProcessConduits(ctx, m, timeSec);

    // 2. Draw Headwaters Confluence Koi Basin architectural stone coping rim (leaving interior transparent for WebGL2 Koi & water!)
    this._drawHeadwatersCopingRim(ctx, m.headwaters, timeSec);

    // 3. Draw the 5 raised 90° Top-Down ZLD Architectural Concrete & Stainless Units
    this._drawWWTP(ctx, m.wwtp, timeSec);
    this._drawFilterPress(ctx, m['filter-press'], timeSec);
    this._drawWaterReclamation(ctx, m.reclamation, timeSec);
    this._drawEvaporator(ctx, m.evaporator, timeSec);
    this._drawScrubber(ctx, m.scrubber, timeSec);

    ctx.restore();
  }

  // ===========================================================================
  // INTER-STAGE PIPES, DUCTS & OPEN PURIFIED WATER LAUNDERS
  // ===========================================================================
  _drawProcessConduits(ctx, m, t) {
    const spd = this.loadFactor;
    const active = this.activeStationId;

    const isLit = (...ids) => !active || ids.includes(active);

    // A. Raw Industrial Influent Intake Pipe entering top-left of WWTP
    const wwtp = m.wwtp;
    const rawInX = wwtp.cx - wwtp.hw - 42;
    const rawInY = wwtp.cy - wwtp.hh * 0.36;
    this._drawPipeConduit(
      ctx,
      [
        [rawInX, rawInY],
        [wwtp.cx - wwtp.hw + 6, rawInY],
      ],
      13,
      '#3a2a1d',
      '#785c3e',
      t * 48 * spd,
      isLit('wwtp'),
      true
    );

    // B. Foul Odor Gas Duct: WWTP -> Scrubber De-odor
    const scr = m.scrubber;
    this._drawPipeConduit(
      ctx,
      [
        [wwtp.cx + wwtp.hw * 0.25, wwtp.cy - wwtp.hh + 4],
        [wwtp.cx + wwtp.hw * 0.25, scr.cy],
        [scr.cx - scr.radius + 4, scr.cy],
      ],
      8.5,
      '#8b928e',
      '#d5dfd4',
      t * 58 * spd,
      isLit('wwtp', 'scrubber'),
      false,
      true
    );

    // C. Excess Sludge Pipe: WWTP Clarifier underflow -> Filter Press
    const fp = m['filter-press'];
    this._drawPipeConduit(
      ctx,
      [
        [wwtp.cx + wwtp.hw - 6, wwtp.cy + wwtp.hh * 0.28],
        [fp.cx - fp.hw * 0.35, wwtp.cy + wwtp.hh * 0.28],
        [fp.cx - fp.hw * 0.35, fp.cy - fp.hh + 4],
      ],
      8.5,
      '#473526',
      '#8c6b4f',
      t * 34 * spd,
      isLit('wwtp', 'filter-press')
    );

    // D. Filtrate Return Loop: Filter Press -> loops back into head of WWTP!
    this._drawPipeConduit(
      ctx,
      [
        [fp.cx - fp.hw + 4, fp.cy + fp.hh * 0.15],
        [wwtp.cx - wwtp.hw * 0.55, fp.cy + fp.hh * 0.15],
        [wwtp.cx - wwtp.hw * 0.55, wwtp.cy + wwtp.hh - 4],
      ],
      7.0,
      '#586c5e',
      '#9ec6b4',
      t * 44 * spd,
      isLit('filter-press', 'wwtp')
    );

    // E. Clarified Biological Effluent Channel: WWTP -> Water Reclamation
    const rec = m.reclamation;
    this._drawPipeConduit(
      ctx,
      [
        [wwtp.cx + wwtp.hw * 0.15, wwtp.cy + wwtp.hh - 4],
        [wwtp.cx + wwtp.hw * 0.15, rec.cy - rec.hh - 16],
        [rec.cx, rec.cy - rec.hh - 16],
        [rec.cx, rec.cy - rec.hh + 4],
      ],
      10.5,
      '#395d57',
      '#7ab5aa',
      t * 50 * spd,
      isLit('wwtp', 'reclamation')
    );

    // F. High-Salinity Brine Concentrate Pipe: Water Reclamation -> Evaporator
    const evap = m.evaporator;
    this._drawPipeConduit(
      ctx,
      [
        [rec.cx + rec.hw - 4, rec.cy + rec.hh * 0.12],
        [evap.cx - evap.hw + 4, rec.cy + rec.hh * 0.12],
      ],
      8.5,
      '#6d552c',
      '#d4a857',
      t * 38 * spd,
      isLit('reclamation', 'evaporator')
    );

    // G. Twin Open Purified Water Launders pouring directly into Headwaters Living Koi Basin!
    const hw = m.headwaters;
    // G1: Crystal Turquoise Permeate Launder (Water Reclamation -> Headwaters left inlet)
    this._drawOpenWaterLaunder(
      ctx,
      [
        [rec.cx + rec.hw * 0.12, rec.cy + rec.hh - 2],
        [rec.cx + rec.hw * 0.12, hw.cy - hw.hh * 0.30],
        [hw.cx - hw.hw + 10, hw.cy - hw.hh * 0.30],
      ],
      13,
      '#157a82',
      '#7ef4f8',
      t * 66 * spd,
      isLit('reclamation')
    );

    // G2: Pure Distilled Condensate Launder (Evaporator -> Headwaters right inlet)
    this._drawOpenWaterLaunder(
      ctx,
      [
        [evap.cx - evap.hw * 0.25, evap.cy + evap.hh - 2],
        [evap.cx - evap.hw * 0.25, hw.cy - hw.hh * 0.28],
        [hw.cx + hw.hw - 10, hw.cy - hw.hh * 0.28],
      ],
      11,
      '#1a8892',
      '#a8fbff',
      t * 60 * spd,
      isLit('evaporator')
    );
  }

  _drawPipeConduit(ctx, pts, width, coreColor, pulseColor, flowOffset, highlighted, isFlangedIntake = false, isGasDuct = false) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    };

    // Subtle oblique SE pipe drop shadow onto sand
    ctx.save();
    ctx.translate(4.5, 4.0);
    tracePath();
    ctx.strokeStyle = 'rgba(58, 54, 48, 0.20)';
    ctx.lineWidth = width + 4;
    ctx.stroke();
    ctx.restore();

    // Concrete / stainless outer pipe casing
    tracePath();
    ctx.strokeStyle = isGasDuct ? '#9aa39f' : '#8c8880';
    ctx.lineWidth = width + 3.5;
    ctx.stroke();

    // Sunlit top-left highlight bevel
    ctx.save();
    ctx.translate(-0.8, -0.8);
    tracePath();
    ctx.strokeStyle = 'rgba(255, 253, 248, 0.55)';
    ctx.lineWidth = width + 1.5;
    ctx.stroke();
    ctx.restore();

    // Inner fluid/vapor core
    tracePath();
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = Math.max(2.5, width - 2.5);
    ctx.globalAlpha = highlighted ? 0.96 : 0.52;
    ctx.stroke();

    // Directional moving flow pulses inside pipe
    tracePath();
    ctx.strokeStyle = pulseColor;
    ctx.lineWidth = Math.max(1.8, width - 4.5);
    ctx.setLineDash([7, 13]);
    ctx.lineDashOffset = -flowOffset;
    ctx.globalAlpha = highlighted ? (0.85 + this.tracerBoost * 0.15) : 0.26;
    ctx.stroke();
    ctx.setLineDash([]);

    if (isFlangedIntake) {
      // Industrial bolted steel flange collar at raw influent entry
      const [fx, fy] = pts[0];
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#5e6364';
      ctx.fillRect(fx - 3, fy - width * 0.85, 6, width * 1.7);
      ctx.strokeStyle = '#d4d8d6';
      ctx.lineWidth = 1;
      ctx.strokeRect(fx - 3, fy - width * 0.85, 6, width * 1.7);
    }

    ctx.restore();
  }

  _drawOpenWaterLaunder(ctx, pts, width, deepWaterCol, shimmerCol, flowOffset, highlighted) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    };

    // Concrete channel drop shadow
    ctx.save();
    ctx.translate(5, 4.5);
    tracePath();
    ctx.strokeStyle = 'rgba(54, 51, 45, 0.22)';
    ctx.lineWidth = width + 7;
    ctx.stroke();
    ctx.restore();

    // Honed concrete channel walls
    tracePath();
    ctx.strokeStyle = this.patterns.concrete || '#cfc9be';
    ctx.lineWidth = width + 6.5;
    ctx.stroke();

    tracePath();
    ctx.strokeStyle = 'rgba(95, 92, 84, 0.55)';
    ctx.lineWidth = width + 1.5;
    ctx.stroke();

    // Open crystal turquoise water stream
    tracePath();
    ctx.strokeStyle = deepWaterCol;
    ctx.lineWidth = width - 1.5;
    ctx.globalAlpha = highlighted ? 0.96 : 0.72;
    ctx.stroke();

    // Sunlit caustic stream ribbons pouring into Headwaters Koi Basin
    tracePath();
    ctx.strokeStyle = shimmerCol;
    ctx.lineWidth = Math.max(2.2, width - 5.5);
    ctx.setLineDash([10, 11]);
    ctx.lineDashOffset = -flowOffset;
    ctx.globalAlpha = highlighted ? 0.88 : 0.45;
    ctx.stroke();
    ctx.setLineDash([]);

    // White splash micro-foam at inflow mouth into Headwaters Koi Basin
    const [endX, endY] = pts[pts.length - 1];
    const splashR = 5.5 + Math.sin(flowOffset * 0.12) * 1.4;
    const grad = ctx.createRadialGradient(endX, endY, 0.5, endX, endY, splashR * 2.1);
    grad.addColorStop(0, 'rgba(240, 254, 255, 0.86)');
    grad.addColorStop(0.5, 'rgba(155, 245, 248, 0.42)');
    grad.addColorStop(1, 'rgba(155, 245, 248, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(endX, endY, splashR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ===========================================================================
  // ARCHITECTURAL HONED CONCRETE WALL HELPER (3D BEVEL + TIE-ROD PORES)
  // ===========================================================================
  _drawConcreteBasinShell(ctx, u, wallThick = 8.5) {
    const x = u.cx - u.hw;
    const y = u.cy - u.hh;
    const w = u.hw * 2;
    const h = u.hh * 2;
    const isSelected = this.activeStationId === u.id;

    ctx.save();
    // Outer concrete wall slab
    roundRectPath(ctx, x, y, w, h, u.radius);
    ctx.fillStyle = this.patterns.concrete || '#d2cdc3';
    ctx.fill();

    // Top-left sunlit concrete chamfer & bottom-right shaded bevel
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isSelected ? '#0d8a94' : 'rgba(255, 253, 248, 0.82)';
    ctx.stroke();

    if (isSelected) {
      ctx.save();
      roundRectPath(ctx, x - 3, y - 3, w + 6, h + 6, u.radius + 3);
      ctx.strokeStyle = 'rgba(15, 148, 158, 0.48)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // Tadao Ando signature architectural form-tie pin dots on coping corners
    ctx.fillStyle = 'rgba(92, 88, 82, 0.55)';
    const inset = wallThick * 0.52;
    const pins = [
      [x + inset + 6, y + inset],
      [x + w * 0.5, y + inset],
      [x + w - inset - 6, y + inset],
      [x + inset + 6, y + h - inset],
      [x + w * 0.5, y + h - inset],
      [x + w - inset - 6, y + h - inset],
    ];
    for (const [px, py] of pins) {
      ctx.beginPath();
      ctx.arc(px, py, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return {
      ix: x + wallThick,
      iy: y + wallThick,
      iw: Math.max(10, w - wallThick * 2),
      ih: Math.max(10, h - wallThick * 2),
      ir: Math.max(4, u.radius - wallThick * 0.65),
    };
  }

  _drawInteriorWallShadow(ctx, ix, iy, iw, ih, ir, depth = 9) {
    ctx.save();
    roundRectPath(ctx, ix, iy, iw, ih, ir);
    ctx.clip();

    // NW inner concrete wall casts dark shadow SE onto the fluid surface inside the basin
    ctx.strokeStyle = 'rgba(10, 18, 20, 0.42)';
    ctx.lineWidth = depth * 2;
    roundRectPath(ctx, ix + depth * 0.55, iy + depth * 0.5, iw, ih, ir);
    ctx.stroke();

    // Crisp inner rim edge line
    roundRectPath(ctx, ix, iy, iw, ih, ir);
    ctx.strokeStyle = 'rgba(56, 58, 54, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  // ===========================================================================
  // HEADWATERS CONFLUENCE LIVING KOI BASIN RIM (TRANSPARENT WATER INTERIOR!)
  // ===========================================================================
  _drawHeadwatersCopingRim(ctx, hw, t) {
    const x = hw.cx - hw.hw;
    const y = hw.cy - hw.hh;
    const w = hw.hw * 2;
    const h = hw.hh * 2;
    const wall = 8.0;

    ctx.save();
    // Draw concrete rim frame with even-odd cutout so the WebGL2 water & Koi inside remain 100% visible!
    // Leave southern spillway mouth open so water pours seamlessly into the S-curve stream!
    const spillHalfW = Math.min(hw.hw * 0.46, 62);

    ctx.beginPath();
    // Outer perimeter
    const r = hw.radius;
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, hw.cx + spillHalfW + 8, y + h, r);
    ctx.lineTo(hw.cx + spillHalfW + 8, y + h);
    ctx.lineTo(hw.cx + spillHalfW + 4, y + h - wall);
    // Inner right -> top -> left -> bottom-left cutout
    const ir = Math.max(8, r - wall);
    ctx.arcTo(x + w - wall, y + h - wall, x + w - wall, y + wall, ir);
    ctx.arcTo(x + w - wall, y + wall, x + wall, y + wall, ir);
    ctx.arcTo(x + wall, y + wall, x + wall, y + h - wall, ir);
    ctx.arcTo(x + wall, y + h - wall, hw.cx - spillHalfW - 4, y + h - wall, ir);
    ctx.lineTo(hw.cx - spillHalfW - 4, y + h - wall);
    ctx.lineTo(hw.cx - spillHalfW - 8, y + h);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();

    ctx.fillStyle = this.patterns.concrete || '#d4cfc5';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 253, 248, 0.78)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Stepped submerged granite weir stones across the southern spillway threshold
    const weirY = y + h - wall * 0.5;
    for (let i = -2; i <= 2; i++) {
      const sx = hw.cx + i * (spillHalfW * 0.36);
      ctx.fillStyle = 'rgba(182, 198, 196, 0.34)';
      roundRectPath(ctx, sx - 8, weirY - 2.5, 16, 5, 2.2);
      ctx.fill();
    }

    // Subtle shimmer ripples across the stepped weir
    ctx.strokeStyle = 'rgba(232, 253, 255, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const waveShift = Math.sin(t * 3.4) * 3.0;
    ctx.moveTo(hw.cx - spillHalfW * 0.78, weirY + 3);
    ctx.quadraticCurveTo(hw.cx + waveShift, weirY + 7, hw.cx + spillHalfW * 0.78, weirY + 3);
    ctx.stroke();

    ctx.restore();
  }

  // ===========================================================================
  // STAGE 1: WWTP (RAW INFLUENT AERATION + ROTARY SECONDARY CLARIFIER)
  // ===========================================================================
  _drawWWTP(ctx, u, t) {
    const inner = this._drawConcreteBasinShell(ctx, u, 8.5);
    const { ix, iy, iw, ih, ir } = inner;
    const spd = this.loadFactor;

    ctx.save();
    roundRectPath(ctx, ix, iy, iw, ih, ir);
    ctx.clip();

    // Left 54%: Diffused Biological Aeration Basin | Right 46%: Secondary Clarifier Chamber
    const splitX = ix + iw * 0.53;
    const aerW = splitX - ix - 3;

    // 1A. Turbulent dark-umber raw industrial influent base
    const aerGrad = ctx.createLinearGradient(ix, iy, splitX, iy + ih);
    aerGrad.addColorStop(0, '#2c1f15');
    aerGrad.addColorStop(0.55, '#3d2d1e');
    aerGrad.addColorStop(1, '#363624');
    ctx.fillStyle = aerGrad;
    ctx.fillRect(ix, iy, aerW, ih);

    // Overlay real photographic churning dark wastewater texture (influent-plate.jpg)
    if (this.influentImg) {
      ctx.save();
      ctx.globalAlpha = 0.46;
      const swirlX = Math.sin(t * 0.7 * spd) * 10;
      const swirlY = Math.cos(t * 0.55 * spd) * 8;
      ctx.drawImage(this.influentImg, ix - 16 + swirlX, iy - 12 + swirlY, aerW + 32, ih + 24);
      ctx.restore();
    }

    // Internal concrete baffle wall guiding serpentine plug-flow aeration
    ctx.fillStyle = this.patterns.concrete || '#c8c3b9';
    ctx.fillRect(ix + aerW * 0.48, iy, 4.5, ih * 0.74);

    // Fine diffused-air aeration bubble curtains rising continuously
    const bubbleCount = Math.floor(24 + 20 * clamp((spd - 0.5) / 1.0, 0, 1));
    for (let i = 0; i < bubbleCount; i++) {
      const b = this.bubbles[i % this.bubbles.length];
      const bx = ix + 8 + ((b.u + Math.sin(t * 1.4 + b.phase) * 0.04 + 1) % 1) * (aerW - 16);
      const by = iy + 6 + ((b.v + t * 0.16 * spd) % 1) * (ih - 12);
      const alpha = 0.25 + 0.35 * Math.sin(t * 4.2 + b.phase);
      ctx.fillStyle = `rgba(228, 218, 198, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Concrete partition wall between Aeration & Clarifier
    ctx.fillStyle = this.patterns.concrete || '#cfc9bf';
    ctx.fillRect(splitX - 3, iy, 6, ih);

    // 1B. Right Chamber: Circular Secondary Clarifier with Rotary Scraper Bridge
    const clX = splitX + 3;
    const clW = ix + iw - clX;
    ctx.fillStyle = '#263934';
    ctx.fillRect(clX, iy, clW, ih);

    const ccx = clX + clW * 0.5;
    const ccy = iy + ih * 0.5;
    const cr = Math.min(clW, ih) * 0.44;

    // Outer launder channel & radial clarification gradient (amber-brown center -> clarified teal-olive rim)
    const radG = ctx.createRadialGradient(ccx, ccy, cr * 0.1, ccx, ccy, cr);
    radG.addColorStop(0, '#4a3a26');
    radG.addColorStop(0.45, '#3a4b3c');
    radG.addColorStop(0.86, '#235c5a');
    radG.addColorStop(1, '#2d7a78');
    ctx.fillStyle = radG;
    ctx.beginPath();
    ctx.arc(ccx, ccy, cr, 0, Math.PI * 2);
    ctx.fill();

    // Serrated V-notch peripheral weir ring
    ctx.strokeStyle = 'rgba(214, 236, 234, 0.52)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.arc(ccx, ccy, cr * 0.90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating stainless-steel clarifier bridge + oblique underwater shadow!
    const angle = t * 0.42 * spd;
    const dx = Math.cos(angle) * cr * 0.94;
    const dy = Math.sin(angle) * cr * 0.94;

    // Bridge shadow on water
    ctx.strokeStyle = 'rgba(8, 18, 18, 0.40)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(ccx - dx * 0.35 + 4, ccy - dy * 0.35 + 4);
    ctx.lineTo(ccx + dx + 4, ccy + dy + 4);
    ctx.stroke();

    // Brushed steel rotating walkway bridge
    ctx.strokeStyle = '#d7dddc';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(ccx - dx * 0.35, ccy - dy * 0.35);
    ctx.lineTo(ccx + dx, ccy + dy);
    ctx.stroke();

    // Center feedwell drum
    ctx.fillStyle = this.patterns.steel || '#b8c0c0';
    ctx.beginPath();
    ctx.arc(ccx, ccy, cr * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#eef2f2';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
    this._drawInteriorWallShadow(ctx, ix, iy, iw, ih, ir, 7);
  }

  // ===========================================================================
  // STAGE 2: SCRUBBER DE-ODOR (CYLINDRICAL WET TOWER + CLEAN AIR PLUME)
  // ===========================================================================
  _drawScrubber(ctx, u, t) {
    const { cx, cy, radius } = u;
    const spd = this.loadFactor;
    const isSelected = this.activeStationId === u.id;

    ctx.save();
    // Outer concrete & stainless cylindrical shell
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = this.patterns.concrete || '#d2cdc3';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = isSelected ? '#0d8a94' : 'rgba(255, 253, 248, 0.85)';
    ctx.stroke();

    if (isSelected) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 3.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 148, 158, 0.48)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Brushed stainless steel top inspection deck ring
    const ir = radius * 0.82;
    ctx.beginPath();
    ctx.arc(cx, cy, ir, 0, Math.PI * 2);
    ctx.fillStyle = this.patterns.steel || '#bcc4c6';
    ctx.fill();
    ctx.strokeStyle = 'rgba(82, 90, 92, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Sight-glass wet packing & rotary mist wash chamber
    const mr = radius * 0.58;
    const mGrad = ctx.createRadialGradient(cx - 3, cy - 3, 2, cx, cy, mr);
    mGrad.addColorStop(0, '#5ac8d2');
    mGrad.addColorStop(0.65, '#1e6e78');
    mGrad.addColorStop(1, '#113c42');
    ctx.beginPath();
    ctx.arc(cx, cy, mr, 0, Math.PI * 2);
    ctx.fillStyle = mGrad;
    ctx.fill();

    // Rotary spray header arms inside scrubber tower
    const rot = -t * 1.8 * spd;
    ctx.strokeStyle = 'rgba(220, 248, 250, 0.72)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) {
      const a = rot + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * mr * 0.88, cy + Math.sin(a) * mr * 0.88);
      ctx.stroke();
    }

    // Central clean-air exhaust louver cap
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = '#e5ecee';
    ctx.fill();
    ctx.strokeStyle = '#6f7c80';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Volumetric translucent purified clean-air plumes drifting softly outward!
    for (let i = 0; i < this.airPlumes.length; i++) {
      const p = this.airPlumes[i];
      const life = (t * 0.36 * spd + p.seed) % 1;
      const dist = life * (radius * 1.45);
      const px = cx + Math.cos(p.angle) * dist;
      const py = cy + Math.sin(p.angle) * dist - life * 8;
      const pr = 5 + life * (radius * 0.46);
      const alpha = Math.sin(life * Math.PI) * 0.30;

      const g = ctx.createRadialGradient(px, py, 0.5, px, py, pr);
      g.addColorStop(0, `rgba(232, 253, 255, ${alpha.toFixed(3)})`);
      g.addColorStop(0.6, `rgba(186, 244, 248, ${(alpha * 0.5).toFixed(3)})`);
      g.addColorStop(1, 'rgba(186, 244, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ===========================================================================
  // STAGE 3: FILTER PRESS (RECESSED PLATE PRESS + DRY SLUDGE CAKES)
  // ===========================================================================
  _drawFilterPress(ctx, u, t) {
    const inner = this._drawConcreteBasinShell(ctx, u, 7.5);
    const { ix, iy, iw, ih, ir } = inner;
    const spd = this.loadFactor;

    ctx.save();
    roundRectPath(ctx, ix, iy, iw, ih, ir);
    ctx.clip();

    // Brushed steel dewatering floor deck
    ctx.fillStyle = '#494e4e';
    ctx.fillRect(ix, iy, iw, ih);

    // Left 60%: Hydraulic Recessed-Plate Filter Press Frame | Right 40%: Dry Pressed Cake Hopper
    const pressW = iw * 0.58;
    const bayX = ix + pressW + 4;
    const bayW = Math.max(12, iw - pressW - 4);

    // Clear-amber filtrate drainage trough under the press plates
    ctx.fillStyle = '#2d4c45';
    roundRectPath(ctx, ix + 5, iy + 6, pressW - 8, ih - 12, 4);
    ctx.fill();

    // Parallel steel side rails
    ctx.fillStyle = this.patterns.steel || '#c2c9cb';
    ctx.fillRect(ix + 4, iy + 8, pressW - 6, 4.5);
    ctx.fillRect(ix + 4, iy + ih - 12.5, pressW - 6, 4.5);

    // Animated hydraulic compression cycle on parallel recessed filter plates
    const squeeze = 0.5 + 0.5 * Math.sin(t * 1.45 * spd);
    const plateCount = 9;
    const stackSpan = (pressW - 24) * (0.76 + 0.18 * (1 - squeeze));
    for (let p = 0; p < plateCount; p++) {
      const px = ix + 10 + (p / Math.max(1, plateCount - 1)) * stackSpan;
      // Earth-brown cake layer between steel plates
      ctx.fillStyle = '#6f553c';
      ctx.fillRect(px + 2.2, iy + 13, 3.2, ih - 26);
      // Steel filter plate
      ctx.fillStyle = p % 2 === 0 ? '#dce2e3' : '#b8c1c3';
      ctx.fillRect(px, iy + 11, 2.5, ih - 22);
    }

    // Hydraulic ram follower head
    const ramX = ix + 13 + stackSpan;
    ctx.fillStyle = '#8d989b';
    ctx.fillRect(ramX, iy + 10, 6, ih - 20);

    // Right Bay: Photographic Dry Pressed Sludge Cakes (patSludgeCake)!
    roundRectPath(ctx, bayX, iy + 5, bayW - 4, ih - 10, 4);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = this.patterns.sludge || '#8b6e52';
    ctx.fillRect(bayX, iy + 5, bayW - 4, ih - 10);

    // Discrete neatly stacked dry filter cake biscuits with crisp 3D sun shadow
    const cols = 2;
    const rows = 3;
    const cw = (bayW - 14) / cols;
    const ch = (ih - 20) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const kx = bayX + 4 + c * (cw + 3);
        const ky = iy + 8 + r * (ch + 2.5);
        ctx.strokeStyle = 'rgba(42, 30, 18, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(kx, ky, Math.max(4, cw), Math.max(4, ch));
        ctx.strokeStyle = 'rgba(225, 202, 174, 0.35)';
        ctx.strokeRect(kx + 0.8, ky + 0.8, Math.max(2, cw - 1.6), Math.max(2, ch - 1.6));
      }
    }
    ctx.restore();

    ctx.restore();
    this._drawInteriorWallShadow(ctx, ix, iy, iw, ih, ir, 5.5);
  }

  // ===========================================================================
  // STAGE 4: WATER RECLAMATION (UF/RO MEMBRANE GALLERY -> PERMEATE & BRINE)
  // ===========================================================================
  _drawWaterReclamation(ctx, u, t) {
    const inner = this._drawConcreteBasinShell(ctx, u, 8.0);
    const { ix, iy, iw, ih, ir } = inner;
    const spd = this.loadFactor;

    ctx.save();
    roundRectPath(ctx, ix, iy, iw, ih, ir);
    ctx.clip();

    // Submerged optical membrane gallery floor transitioning from clarified olive-teal to crystal turquoise permeate!
    const bgGrad = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
    bgGrad.addColorStop(0, '#214d49');
    bgGrad.addColorStop(0.45, '#166a70');
    bgGrad.addColorStop(1, '#148891');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(ix, iy, iw, ih);

    // 4 Parallel Cylindrical RO/UF Pressure Vessels viewed top-down
    const vesselCount = 4;
    const padY = 9;
    const rowH = (ih - padY * 2) / vesselCount;

    for (let v = 0; v < vesselCount; v++) {
      const vy = iy + padY + v * rowH + rowH * 0.16;
      const vh = Math.max(6, rowH * 0.68);
      const vx = ix + 10;
      const vw = iw - 24;

      // Vessel shadow
      ctx.fillStyle = 'rgba(6, 26, 28, 0.36)';
      roundRectPath(ctx, vx + 3, vy + 3, vw, vh, vh * 0.5);
      ctx.fill();

      // Gleaming fiberglass/stainless RO pressure vessel housing
      const vGrad = ctx.createLinearGradient(vx, vy, vx, vy + vh);
      vGrad.addColorStop(0, '#f3f8f8');
      vGrad.addColorStop(0.5, '#cfdfe2');
      vGrad.addColorStop(1, '#9ab2b6');
      ctx.fillStyle = vGrad;
      roundRectPath(ctx, vx, vy, vw, vh, vh * 0.5);
      ctx.fill();

      // Glowing ice-cyan optical membrane permeate core window along each vessel!
      const pulse = 0.65 + 0.35 * Math.sin(t * 2.8 * spd - v * 0.7);
      const mGrad = ctx.createLinearGradient(vx + 8, vy, vx + vw - 8, vy);
      mGrad.addColorStop(0, 'rgba(110, 185, 172, 0.55)');
      mGrad.addColorStop(0.5, `rgba(112, 245, 252, ${(0.65 + 0.25 * pulse).toFixed(2)})`);
      mGrad.addColorStop(1, 'rgba(195, 254, 255, 0.92)');
      ctx.fillStyle = mGrad;
      roundRectPath(ctx, vx + 8, vy + vh * 0.26, vw - 16, vh * 0.48, vh * 0.24);
      ctx.fill();
    }

    // Vertical ice-cyan permeate collector manifold bar on right-center
    ctx.fillStyle = 'rgba(180, 252, 255, 0.85)';
    roundRectPath(ctx, ix + iw - 15, iy + 6, 5.5, ih - 12, 2.5);
    ctx.fill();

    ctx.restore();
    this._drawInteriorWallShadow(ctx, ix, iy, iw, ih, ir, 6);
  }

  // ===========================================================================
  // STAGE 5: EVAPORATOR (MVR THERMAL CRYSTALLIZER + WHITE DRY SALT BED)
  // ===========================================================================
  _drawEvaporator(ctx, u, t) {
    const inner = this._drawConcreteBasinShell(ctx, u, 8.0);
    const { ix, iy, iw, ih, ir } = inner;
    const spd = this.loadFactor;

    ctx.save();
    roundRectPath(ctx, ix, iy, iw, ih, ir);
    ctx.clip();

    ctx.fillStyle = '#334245';
    ctx.fillRect(ix, iy, iw, ih);

    // Left 56%: Cylindrical MVR Vapor-Compression Crystallizer Dome | Right 44%: Sparkling White Salt Crystal Tray
    const splitX = ix + iw * 0.56;
    const mvrCx = ix + (splitX - ix) * 0.5;
    const mvrCy = iy + ih * 0.5;
    const mvrR = Math.min(splitX - ix, ih) * 0.42;

    // Condensate water pool beneath MVR condenser
    const condG = ctx.createRadialGradient(mvrCx, mvrCy, mvrR * 0.2, mvrCx, mvrCy, mvrR * 1.25);
    condG.addColorStop(0, '#4d3d24');
    condG.addColorStop(1, '#1a7a82');
    ctx.fillStyle = condG;
    ctx.fillRect(ix, iy, splitX - ix, ih);

    // Brushed-titanium MVR vessel dome
    ctx.beginPath();
    ctx.arc(mvrCx, mvrCy, mvrR, 0, Math.PI * 2);
    ctx.fillStyle = this.patterns.steel || '#c6cfd1';
    ctx.fill();
    ctx.strokeStyle = '#eef4f5';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Concentric thermal heat-exchanger calandria tube rings + shimmering vapor core
    ctx.strokeStyle = 'rgba(65, 82, 86, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(mvrCx, mvrCy, mvrR * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    const boilPulse = 0.5 + 0.5 * Math.sin(t * 3.6 * spd);
    ctx.fillStyle = `rgba(215, 250, 255, ${(0.55 + 0.32 * boilPulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(mvrCx, mvrCy, mvrR * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Right Bay: Photographic Pure White Evaporated Dry Salt Crystal Bed (patSaltCrystal)!
    const saltX = splitX + 3;
    const saltW = Math.max(12, ix + iw - saltX - 5);
    roundRectPath(ctx, saltX, iy + 6, saltW, ih - 12, 5);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = this.patterns.salt || '#f3f5f6';
    ctx.fillRect(saltX, iy + 6, saltW, ih - 12);

    // Crisp 3D conical salt mound highlight under oblique NW sun + live crystal sparkles
    const moundG = ctx.createRadialGradient(
      saltX + saltW * 0.38,
      iy + ih * 0.40,
      2,
      saltX + saltW * 0.5,
      iy + ih * 0.5,
      Math.max(saltW, ih) * 0.65
    );
    moundG.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    moundG.addColorStop(0.65, 'rgba(240, 244, 246, 0.10)');
    moundG.addColorStop(1, 'rgba(150, 158, 164, 0.36)');
    ctx.fillStyle = moundG;
    ctx.fillRect(saltX, iy + 6, saltW, ih - 12);

    // Twinkling crystalline facets
    for (let s = 0; s < 9; s++) {
      const sx = saltX + 6 + ((s * 0.39 + 0.13) % 1) * (saltW - 12);
      const sy = iy + 10 + ((s * 0.63 + 0.21) % 1) * (ih - 20);
      const glint = Math.max(0, Math.sin(t * 4.5 + s * 1.9));
      if (glint > 0.55) {
        ctx.fillStyle = `rgba(255, 255, 255, ${((glint - 0.55) * 2.1).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.restore();
    this._drawInteriorWallShadow(ctx, ix, iy, iw, ih, ir, 6);
  }
}
