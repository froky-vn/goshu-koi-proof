/**
 * GOSHU KOHSAN v3 — MAIN APPLICATION CONDUCTOR
 *
 * Orchestrates:
 *   1. Unified 90° Top-Down WorldTopology (DOM measurement, ZLD Tag Name anchors, calm sand zones)
 *   2. KaresansuiWaterEngine (WebGL2 3D Shirakawa-suna raked sand, recessed stream & bamboo pond)
 *   3. ZldComplexRenderer (90° Top-Down 5-stage ZLD hydraulic scale model & mass-balance conduits)
 *   4. PhotographicKoiSchool (17 deformable 42-vertebra Nishikigoi + Zen Koi feeding & ripples)
 *   5. ZenWaterSoundscape (Web Audio spatial stream & Japanese Rin singing-bowl acoustics)
 *   6. Direct ZLD Tag Name -> Our Project auto-filtering, trilingual VN/EN/JP switch & B2B modal
 */

import { WorldTopology, clamp } from './world-topology.js';
import { KaresansuiWaterEngine } from './karesansui-water-webgl.js';
import { ZldComplexRenderer } from './zld-complex.js';
import { PhotographicKoiSchool } from './koi-school.js';
import { ZenWaterSoundscape } from './zen-audio.js';
import { ZLD_STATIONS, PROJECT_CATALOG, I18N_COPY } from './projects-data.js';

const BIO_WHISPERS = {
  EN: [
    'BIO-INDICATOR: DO 8.4 mg/L • QCVN 40 CLASS-A',
    'ZLD RECOVERY: 98.6% • 0.0 m³/d LIQUID DISCHARGE',
    'LIVING BIO-ASSAY • CONDUCTIVITY 18 µS/cm',
  ],
  VN: [
    'CHỈ THỊ SINH HỌC: DO 8,4 mg/L • QCVN 40 LOẠI A',
    'THU HỒI ZLD: 98,6% • XẢ THẢI LỎNG 0,0 m³/ngày',
    'CÁ KOI CHỈ THỊ SỐNG • ĐỘ DẪN ĐIỆN 18 µS/cm',
  ],
  JP: [
    '生物指標: DO 8.4 mg/L • QCVN 40 クラスA',
    'ZLD水回収率: 98.6% • 液体排出ゼロ',
    '生きたバイオアッセイ • 電気伝導率 18 µS/cm',
  ],
};

class GoshuKaresansuiApp {
  constructor() {
    this.lang = 'EN';
    this.activeFilter = 'all';
    this.inspectedStationId = 'wwtp';
    this.loadPercent = 100;
    this.jumpedFromZld = false;
    this.bioIdx = 0;

    this.worldCanvas = document.getElementById('worldCanvas');
    this.zldCanvas = document.getElementById('zldCanvas');
    this.topHeader = document.getElementById('topHeader');
    this.bioPingLayer = document.getElementById('bioPingLayer');
    this.floatingReturnBtn = document.getElementById('floatingZldReturn');

    this.topology = new WorldTopology();
    this.audio = new ZenWaterSoundscape();
    this.waterEngine = null;
    this.zldRenderer = new ZldComplexRenderer(this.zldCanvas, this.topology);

    this.clock = 0;
    this.lastFrameMs = 0;
    this.pointerLast = { x: 0, y: 0, t: 0 };

    this.koiSchool = new PhotographicKoiSchool(this.topology, {
      onRipple: (docX, docY, t, amp) => {
        if (this.waterEngine) this.waterEngine.spawnRipple(docX, docY, t, amp);
      },
      onAudioEvent: (kind, panNorm, intensity) => {
        this.audio.playFx(kind, panNorm, intensity);
      },
      onBioPing: (docX, docY) => {
        this._spawnBioWhisper(docX, docY);
      },
    });
  }

  async init() {
    // 1. Render initial Our Project cards & station telemetry before measuring DOM heights
    this._renderProjectsGrid(false);
    this._updateStationInspectorUI();
    this._updateLoadReadoutUI();

    // 2. Measure unified world topology & anchor the 5 clickable ZLD Tag Name badges
    this._syncLayout();

    // 3. Initialize WebGL2 Karesansui + Stream + Koi + Sanctuary Pond engine
    try {
      this.waterEngine = new KaresansuiWaterEngine(this.worldCanvas, this.topology);
      this.waterEngine.resize(window.innerWidth, window.innerHeight);
    } catch (err) {
      console.error('WebGL2 init error:', err);
    }

    this.zldRenderer.resize(window.innerWidth, window.innerHeight);
    this.zldRenderer.setActiveStation(this.inspectedStationId);

    // 4. Bind UI, ZLD Tag Name navigation, filter tabs, Zen Koi pointer & modal events
    this._bindEvents();

    // 5. Start 60fps animation loop immediately (textures upgrade seamlessly once decoded)
    requestAnimationFrame((ms) => this._tick(ms));

    // 6. Load original 90° top-down photographic textures & ZLD architectural materials
    await Promise.all([
      this.waterEngine ? this.waterEngine.loadPhotographicAssets() : Promise.resolve(),
      this.zldRenderer.loadMaterials(),
    ]).catch((err) => console.warn('Asset load warning:', err));

    // Re-sync layout once fonts/images settle
    this._syncLayout();
  }

  _syncLayout() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.topology.measureFromDOM();
    if (this.waterEngine) this.waterEngine.resize(vw, vh);
    this.zldRenderer.resize(vw, vh);
    this.koiSchool.reanchorAfterResize();
    this._positionZldTagOverlay();
  }

  _positionZldTagOverlay() {
    const slot = this.topology.zldSlot;
    const map = this.topology.zldMap;

    const pills = document.querySelectorAll('.zld-tag-pill[data-station-tag]');
    pills.forEach((pill) => {
      const id = pill.getAttribute('data-station-tag');
      const u = map[id];
      if (!u) return;

      let relX = u.cx - slot.left;
      const topRimY = u.cy - (u.isCircle ? u.radius : u.hh);
      let relY = topRimY - 3 - slot.top;

      // Slight horizontal offset away from vertical pipes so every pill sits cleanly on the concrete coping
      if (id === 'wwtp') relX -= u.hw * 0.14;
      if (id === 'filter-press') relX += u.hw * 0.14;
      if (id === 'reclamation') relX -= u.hw * 0.10;
      if (id === 'evaporator') relX += u.hw * 0.10;

      // Keep strictly inside overlay horizontal bounds on narrow mobile screens
      relX = clamp(relX, 66, Math.max(70, slot.width - 66));
      relY = Math.max(12, relY);

      pill.style.left = `${relX.toFixed(1)}px`;
      pill.style.top = `${relY.toFixed(1)}px`;
      pill.classList.toggle('is-active', id === this.inspectedStationId);
    });

    const hwLabel = document.getElementById('headwatersLabel');
    const hw = map.headwaters;
    if (hwLabel && hw) {
      const hx = hw.cx - slot.left;
      const hy = hw.cy + hw.hh + 8 - slot.top;
      hwLabel.style.left = `${hx.toFixed(1)}px`;
      hwLabel.style.top = `${hy.toFixed(1)}px`;
    }
  }

  _bindEvents() {
    // Resize & layout observation
    let resizeRaf = 0;
    const scheduleSync = () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => this._syncLayout());
    };
    window.addEventListener('resize', scheduleSync, { passive: true });

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(scheduleSync);
      const mainEl = document.getElementById('pageMain');
      if (mainEl) ro.observe(mainEl);
    }

    // Smooth in-page navigation links
    document.querySelectorAll('[data-scroll-to]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const sel = el.getAttribute('data-scroll-to');
        if (!sel) return;
        const target = sel === '#top' ? document.body : document.querySelector(sel);
        if (target) {
          e.preventDefault();
          if (sel === '#zldHeroSection' || sel === '#top') {
            this.jumpedFromZld = false;
            this.floatingReturnBtn.hidden = true;
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      });
    });

    // Floating quick-return to ZLD Complex
    this.floatingReturnBtn.addEventListener('click', () => {
      this.jumpedFromZld = false;
      this.floatingReturnBtn.hidden = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // ZLD Load Slider
    const loadRange = document.getElementById('zldLoadRange');
    if (loadRange) {
      loadRange.addEventListener('input', () => {
        this.loadPercent = Number(loadRange.value) || 100;
        this.zldRenderer.setLoadFactor(this.loadPercent / 100);
        this._updateLoadReadoutUI();
        this._updateStationInspectorUI();
      });
    }

    // 5 Clickable ZLD Station Tag Name Badges -> Hover inspects, Click jumps & auto-filters Our Project!
    document.querySelectorAll('.zld-tag-pill[data-station-tag]').forEach((pill) => {
      const techId = pill.getAttribute('data-station-tag');
      pill.addEventListener('pointerenter', () => {
        this._setInspectedStation(techId);
      });
      pill.addEventListener('focus', () => {
        this._setInspectedStation(techId);
      });
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        this._setInspectedStation(techId);
        this.navigateToOurProjectByTag(techId);
      });
    });

    // Station Inspector "View Station Projects in Our Project ->" button
    const inspJumpBtn = document.getElementById('inspJumpBtn');
    if (inspJumpBtn) {
      inspJumpBtn.addEventListener('click', () => {
        const techId = inspJumpBtn.getAttribute('data-jump-tech') || this.inspectedStationId;
        this.navigateToOurProjectByTag(techId);
      });
    }

    // Our Project Technology Filter Chips
    document.querySelectorAll('.filter-chip[data-filter-tech]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const techId = chip.getAttribute('data-filter-tech') || 'all';
        this.setProjectFilter(techId, true);
      });
    });

    // Soundscape Toggle Button
    const soundBtn = document.getElementById('soundToggleBtn');
    if (soundBtn) {
      soundBtn.addEventListener('click', async () => {
        const on = await this.audio.toggle();
        soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
        const lbl = document.getElementById('soundLabel');
        if (lbl) {
          const copy = I18N_COPY[this.lang];
          lbl.textContent = on ? copy.soundOn : copy.soundOff;
        }
      });
    }

    // Language Switcher (VN / EN / JP)
    document.querySelectorAll('.lang-btn[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.getAttribute('data-lang');
        if (nextLang && I18N_COPY[nextLang]) {
          this.setLanguage(nextLang);
        }
      });
    });

    // Passive Pointer Glide (ZLD station hover inspection + Zen Koi water ripples)
    window.addEventListener(
      'pointermove',
      (e) => {
        const nowMs = performance.now();
        const dt = Math.max(8, nowMs - this.pointerLast.t) / 1000;
        const speed = Math.hypot(e.clientX - this.pointerLast.x, e.clientY - this.pointerLast.y) / dt;
        this.pointerLast = { x: e.clientX, y: e.clientY, t: nowMs };

        const scrollY = window.scrollY || 0;
        const docX = e.clientX;
        const docY = e.clientY + scrollY;

        // Hovering directly over a 90° ZLD basin updates live station telemetry
        if (scrollY < this.topology.heroBottom) {
          const hitStation = this.zldRenderer.hitTestStation(docX, docY);
          if (hitStation) {
            this._setInspectedStation(hitStation);
            document.body.style.cursor = 'pointer';
          } else if (document.body.style.cursor === 'pointer') {
            document.body.style.cursor = '';
          }
        } else if (document.body.style.cursor === 'pointer') {
          document.body.style.cursor = '';
        }

        this.koiSchool.handlePointerGlide(docX, docY, speed, this.clock);
      },
      { passive: true }
    );

    // Tactile Water Tap & ZLD Basin Click (strictly ignores interactive UI elements!)
    window.addEventListener('click', (e) => {
      if (
        e.target.closest(
          'a, button, input, select, textarea, label, .zld-control-card, .project-card, .modal-dialog, .top-header'
        )
      ) {
        return;
      }

      const scrollY = window.scrollY || 0;
      const docX = e.clientX;
      const docY = e.clientY + scrollY;

      // Clicking directly on one of the 5 ZLD stations inspects it & pulses tracer (clicking Tag Name jumps to projects)
      if (scrollY < this.topology.heroBottom) {
        const hitStation = this.zldRenderer.hitTestStation(docX, docY);
        if (hitStation) {
          this._setInspectedStation(hitStation);
          this.audio.playFx('touch', clamp(docX / Math.max(1, window.innerWidth), 0, 1), 0.55);
          return;
        }
      }

      this.koiSchool.handleWaterTap(docX, docY, this.clock);
    });

    // Scroll state observer (adaptive header theme over dark Sanctuary Pond + floating ZLD return visibility)
    window.addEventListener(
      'scroll',
      () => {
        const sy = window.scrollY || 0;
        const inDarkPond = sy > this.topology.pondRect.top - 90;
        this.topHeader.classList.toggle('is-pond-dark', inDarkPond);

        if (this.jumpedFromZld) {
          const projEl = document.getElementById('ourProject');
          if (projEl) {
            const r = projEl.getBoundingClientRect();
            const nearProjects = r.top < window.innerHeight * 0.75 && r.bottom > 120;
            this.floatingReturnBtn.hidden = !nearProjects;
          }
        }
      },
      { passive: true }
    );

    // Enterprise B2B Modal bindings
    this._bindModalEvents();
  }

  _setInspectedStation(stationId) {
    if (!stationId || this.inspectedStationId === stationId) return;
    this.inspectedStationId = stationId;
    this.zldRenderer.setActiveStation(stationId);
    this._updateStationInspectorUI();

    document.querySelectorAll('.zld-tag-pill[data-station-tag]').forEach((p) => {
      p.classList.toggle('is-active', p.getAttribute('data-station-tag') === stationId);
    });
  }

  _updateLoadReadoutUI() {
    const readout = document.getElementById('zldLoadReadout');
    if (!readout) return;
    const flowM3h = Math.round(180 * (this.loadPercent / 100));
    const mode =
      this.loadPercent < 85
        ? this.lang === 'VN' ? 'Tải thấp' : this.lang === 'JP' ? '低負荷' : 'Eco'
        : this.loadPercent > 115
        ? this.lang === 'VN' ? 'Tải đỉnh' : this.lang === 'JP' ? 'ピーク負荷' : 'Peak Surge'
        : this.lang === 'VN' ? 'Định mức' : this.lang === 'JP' ? '定格運転' : 'Nominal';
    readout.textContent = `${flowM3h} m³/h • ${this.loadPercent}% ${mode}`;
  }

  _updateStationInspectorUI() {
    const st = ZLD_STATIONS.find((s) => s.id === this.inspectedStationId) || ZLD_STATIONS[0];
    if (!st) return;

    const mult = this.loadPercent / 100;
    const scaledFlow = Math.round(st.baseFlowM3h * mult).toLocaleString();
    const unit = st.isAirFlow ? 'Nm³/h' : 'm³/h';

    const codeEl = document.getElementById('inspCode');
    const tagEl = document.getElementById('inspTag');
    const subEl = document.getElementById('inspSub');
    const ioEl = document.getElementById('inspIo');
    const descEl = document.getElementById('inspDesc');
    const jumpBtn = document.getElementById('inspJumpBtn');

    if (codeEl) codeEl.textContent = st.code;
    if (tagEl) tagEl.textContent = `${st.tagName} (${scaledFlow} ${unit})`;
    if (subEl) subEl.textContent = st.subtitle[this.lang] || st.subtitle.EN;
    if (ioEl) ioEl.textContent = st.ioBadge[this.lang] || st.ioBadge.EN;
    if (descEl) descEl.textContent = st.flowSummary[this.lang] || st.flowSummary.EN;
    if (jumpBtn) jumpBtn.setAttribute('data-jump-tech', st.id);
  }

  /**
   * Direct ZLD Tag Name -> Our Project smooth scroll & automatic technology filtering!
   */
  navigateToOurProjectByTag(techId) {
    this.jumpedFromZld = true;
    this.setProjectFilter(techId, true);
    this.audio.playFx('bowl', 0.5, 0.72);

    const section = document.getElementById('ourProject');
    if (section) {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    this.floatingReturnBtn.hidden = false;
  }

  setProjectFilter(techId, flashCards = false) {
    this.activeFilter = techId;

    document.querySelectorAll('.filter-chip[data-filter-tech]').forEach((chip) => {
      const active = chip.getAttribute('data-filter-tech') === techId;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    this._renderProjectsGrid(flashCards);
    // Re-measure DOM immediately so stream spline & calm sand zones stay 1:1 aligned with filtered grid height
    this._syncLayout();
  }

  _renderProjectsGrid(flashCards = false) {
    const grid = document.getElementById('projectsGrid');
    if (!grid) return;

    const copy = I18N_COPY[this.lang];
    const items =
      this.activeFilter === 'all'
        ? PROJECT_CATALOG
        : PROJECT_CATALOG.filter((p) => p.techId === this.activeFilter);

    grid.innerHTML = '';
    items.forEach((proj, idx) => {
      const card = document.createElement('article');
      card.className = `project-card${flashCards && this.activeFilter !== 'all' ? ' is-flash' : ''}`;
      card.style.animationDelay = `${idx * 45}ms`;

      const sector = proj.sector[this.lang] || proj.sector.EN;
      const title = proj.title[this.lang] || proj.title.EN;

      card.innerHTML = `
        <div>
          <div class="pcard-top">
            <span class="pcard-tag">${proj.tagName}</span>
            <span class="pcard-loc">${proj.location} • ${proj.year}</span>
          </div>
          <div class="pcard-sector">${sector}</div>
          <h3 class="pcard-title">${title}</h3>
        </div>
        <div>
          <dl class="pcard-specs">
            <div>
              <dt>${copy.lblCap}</dt>
              <dd>${proj.capacity}</dd>
            </div>
            <div>
              <dt>${copy.lblOut}</dt>
              <dd>${proj.output}</dd>
            </div>
            <div class="pcard-spec-full">
              <dt>${copy.lblProc}</dt>
              <dd>${proj.process}</dd>
            </div>
          </dl>
          <button type="button" class="pcard-cta" data-ref-project="${proj.id}" data-ref-tag="${proj.tagName}">
            ${copy.cardCta}
          </button>
        </div>
      `;

      const ctaBtn = card.querySelector('.pcard-cta');
      if (ctaBtn) {
        ctaBtn.addEventListener('click', () => {
          this.openModal('rfp', proj.tagName, `${proj.id} — ${title} (${proj.capacity})`);
        });
      }

      grid.appendChild(card);

      if (flashCards && this.activeFilter !== 'all') {
        setTimeout(() => card.classList.remove('is-flash'), 1500);
      }
    });
  }

  setLanguage(langCode) {
    this.lang = langCode;
    document.documentElement.lang = langCode === 'VN' ? 'vi' : langCode === 'JP' ? 'ja' : 'en';

    document.querySelectorAll('.lang-btn[data-lang]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-lang') === langCode);
    });

    const copy = I18N_COPY[langCode];
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && copy[key]) {
        if (key === 'soundOff' && this.audio.enabled) {
          el.textContent = copy.soundOn;
        } else {
          el.textContent = copy[key];
        }
      }
    });

    this._updateLoadReadoutUI();
    this._updateStationInspectorUI();
    this._renderProjectsGrid(false);
    this._syncLayout();
  }

  _spawnBioWhisper(docX, docY) {
    if (!this.bioPingLayer) return;
    const screenX = clamp(docX, 110, window.innerWidth - 110);
    const screenY = docY - (window.scrollY || 0);
    if (screenY < 70 || screenY > window.innerHeight - 30) return;

    const list = BIO_WHISPERS[this.lang] || BIO_WHISPERS.EN;
    const msg = list[this.bioIdx % list.length];
    this.bioIdx++;

    const el = document.createElement('div');
    el.className = 'bio-ping';
    el.style.left = `${screenX.toFixed(0)}px`;
    el.style.top = `${screenY.toFixed(0)}px`;
    el.textContent = msg;
    this.bioPingLayer.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  _bindModalEvents() {
    const modal = document.getElementById('b2bModal');
    const closeBtn = document.getElementById('modalCloseBtn');
    const form = document.getElementById('b2bForm');
    const feedback = document.getElementById('formFeedback');

    document.querySelectorAll('[data-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-open-modal') || 'audit';
        const st = ZLD_STATIONS.find((s) => s.id === this.inspectedStationId);
        this.openModal(mode, st ? st.tagName : 'Full 5-Stage ZLD Complex');
      });
    });

    document.querySelectorAll('.modal-tab[data-modal-mode]').forEach((tab) => {
      tab.addEventListener('click', () => {
        this._setModalMode(tab.getAttribute('data-modal-mode') || 'audit');
      });
    });

    const closeModal = () => {
      if (!modal) return;
      modal.hidden = true;
      modal.setAttribute('aria-hidden', 'true');
    };

    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.hidden) closeModal();
    });

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (feedback) {
          feedback.hidden = false;
          feedback.textContent =
            this.lang === 'VN'
              ? 'Đã ghi nhận yêu cầu kỹ thuật. Đội ngũ kỹ sư Goshu Kohsan & Phòng Lab VILAS 361 sẽ phản hồi trong 24 giờ làm việc.'
              : this.lang === 'JP'
              ? '技術お問い合わせを受け付けました。五洲興産エンジニアリングチームより1営業日以内にご連絡いたします。'
              : 'Engineering inquiry logged. Goshu Kohsan & VILAS 361 specialists will respond within 1 business day.';
        }
      });
    }
  }

  openModal(mode = 'audit', preselectTag = '', refNote = '') {
    const modal = document.getElementById('b2bModal');
    const select = document.getElementById('modalTechSelect');
    const notes = document.getElementById('modalNotes');
    const feedback = document.getElementById('formFeedback');
    if (!modal) return;

    if (feedback) feedback.hidden = true;
    this._setModalMode(mode);

    if (select && preselectTag) {
      const opt = Array.from(select.options).find((o) => o.value === preselectTag);
      if (opt) select.value = preselectTag;
    }
    if (notes && refNote) {
      notes.value = `Reference inquiry: ${refNote}`;
    }

    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
  }

  _setModalMode(mode) {
    document.querySelectorAll('.modal-tab[data-modal-mode]').forEach((t) => {
      t.classList.toggle('is-active', t.getAttribute('data-modal-mode') === mode);
    });
    const titleEl = document.getElementById('modalTitle');
    const submitEl = document.getElementById('modalSubmitBtn');
    if (mode === 'rfp') {
      if (titleEl) titleEl.textContent = 'Submit RFP / Turnkey ZLD Technical Proposal';
      if (submitEl) submitEl.textContent = 'Transmit RFP Scope to EPC Engineering →';
    } else {
      if (titleEl) titleEl.textContent = 'Industrial Water Quality Survey & ZLD Audit';
      if (submitEl) submitEl.textContent = 'Schedule On-Site VILAS 361 Water Audit →';
    }
  }

  _tick(nowMs) {
    const dt = this.lastFrameMs ? Math.min(0.05, (nowMs - this.lastFrameMs) / 1000) : 0.016;
    this.lastFrameMs = nowMs;
    this.clock += dt;

    const scrollY =
      window.scrollY ||
      document.documentElement.scrollTop ||
      document.body.scrollTop ||
      0;
    const maxScroll = Math.max(1, this.topology.docHeight - window.innerHeight);

    this.koiSchool.update(this.clock, dt, scrollY);
    this.audio.updateSpatialMix(
      scrollY,
      maxScroll,
      this.koiSchool.scrollVelocity,
      this.loadPercent / 100,
      dt
    );

    if (this.waterEngine) {
      this.waterEngine.render(this.clock, scrollY, this.koiSchool);
    }
    this.zldRenderer.render(this.clock, scrollY, dt);

    requestAnimationFrame((ms) => this._tick(ms));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new GoshuKaresansuiApp();
  app.init();
});
