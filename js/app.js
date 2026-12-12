/**
 * GOSHU KOHSAN — THE KOI PROOF
 * Interactive Optical Membrane Controller, Pointer/Touch Inertia & Localization
 */

import { DualRealityMediaManager } from './media-source.js';
import { OpticalMembraneStage } from './membrane-webgl.js';

const I18N = {
  EN: {
    brandSub: 'JAPANESE WATER ENGINEERING • EST. 1971',
    nav: ['EPC PLANTS', 'O&M', 'CHEMICALS', 'VILAS 361 LAB', 'SUSTAINABILITY', 'ABOUT'],
    auditBtn: 'REQUEST AUDIT',
    eyebrowLeft: 'DRAG MEMBRANE TO PURIFY',
    eyebrowRight: 'QCVN CLASS-A PROOF',
    h1: ['FROM INDUSTRIAL', 'EFFLUENT', 'TO LIVING WATER.'],
    sub: [
      'Japanese engineering closed-loop water reclamation',
      'for industrial ecosystems',
    ],
    knobTitle: 'DRAG',
    knobSub: ['DRAG MEMBRANE', 'TO PURIFY'],
    reclaimBtn: 'MEMBRANE RECLAMATION',
  },
  VN: {
    brandSub: 'KỸ THUẬT NƯỚC NHẬT BẢN • TỪ 1971',
    nav: ['NHÀ MÁY EPC', 'O&M', 'HÓA CHẤT', 'PHÒNG LAB VILAS 361', 'BỀN VỮNG', 'GIỚI THIỆU'],
    auditBtn: 'YÊU CẦU ĐÁNH GIÁ',
    eyebrowLeft: 'KÉO MÀNG LỌC ĐỂ THANH LỌC',
    eyebrowRight: 'CHỨNG THỰC QCVN LOẠI A',
    h1: ['TỪ NƯỚC THẢI', 'CÔNG NGHIỆP', 'ĐẾN NGUỒN NƯỚC SỐNG.'],
    sub: [
      'Công nghệ Nhật Bản tuần hoàn tái sử dụng nước khép kín',
      'cho các hệ sinh thái khu công nghiệp',
    ],
    knobTitle: 'KÉO',
    knobSub: ['KÉO MÀNG LỌC', 'ĐỂ LÀM SẠCH'],
    reclaimBtn: 'TÁI TẠO QUA MÀNG LỌC',
  },
  JP: {
    brandSub: '日本の水処理エンジニアリング • 1971年創業',
    nav: ['EPCプラント', 'O&M管理', '水処理薬品', 'VILAS 361分析室', 'サステナビリティ', '企業情報'],
    auditBtn: '水質診断を依頼',
    eyebrowLeft: '膜をドラッグして浄化',
    eyebrowRight: 'QCVN クラスA実証',
    h1: ['産業排水から', '生命を育む', '清らかな水へ。'],
    sub: [
      '産業エコシステムのための日本式クローズドループ',
      '高度水再生エンジニアリング',
    ],
    knobTitle: 'DRAG',
    knobSub: ['膜をスライド', '水質浄化'],
    reclaimBtn: 'メンブレン水再生',
  },
};

function initApp() {
  const root = document.getElementById('stageRoot');
  const canvas = document.getElementById('membraneCanvas');
  const guide = document.getElementById('membraneGuide');
  const knob = document.getElementById('membraneKnob');

  const stage = new OpticalMembraneStage(canvas, DualRealityMediaManager);

  // Sync CSS custom properties (--membrane-x, --purified-overlap & --knob-dodge) at 60-120fps
  stage.onPositionChange = (normX) => {
    const pct = (normX * 100).toFixed(3);
    root.style.setProperty('--membrane-x', `${pct}%`);
    // Smooth contrast boost when sunlit Koi water moves underneath the white left headline (< 45%)
    const overlap = Math.min(1, Math.max(0, (0.45 - normX) / 0.30));
    root.style.setProperty('--purified-overlap', overlap.toFixed(3));
    // Smoothly glide the < DRAG > lens down along the vertical optical rail when entering the hero text zone (< 39%)
    // so the 3-line headline and 2-line subtitle are never obstructed at 15%!
    const dodge = Math.min(1, Math.max(0, (0.39 - normX) / 0.14));
    root.style.setProperty('--knob-dodge', dodge.toFixed(3));
    knob.setAttribute('aria-valuenow', String(Math.round(normX * 100)));
  };

  stage.start().catch((err) => {
    console.error('[GoshuKoiProof] Stage initialization error:', err);
  });

  // ---------------------------------------------------------------------------
  // Pointer & Touch Membrane Dragging + Surface Water Ripples
  // ---------------------------------------------------------------------------
  let activePointerId = null;
  let dragOffsetNorm = 0;

  const clientToNorm = (clientX, clientY) => {
    const rect = root.getBoundingClientRect();
    return {
      x: Math.min(0.99, Math.max(0.01, (clientX - rect.left) / Math.max(rect.width, 1))),
      y: Math.min(0.99, Math.max(0.01, (clientY - rect.top) / Math.max(rect.height, 1))),
    };
  };

  const isInteractiveChrome = (target) =>
    Boolean(
      target.closest('.top-header') ||
      target.closest('.bottom-specs') ||
      target.closest('.audit-modal-backdrop')
    );

  const beginDrag = (e, keepHandleOffset) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (isInteractiveChrome(e.target)) return;

    stage.media.resumePlayback();
    activePointerId = e.pointerId;
    stage.isDragging = true;
    knob.classList.add('is-dragging');

    const pt = clientToNorm(e.clientX, e.clientY);
    if (keepHandleOffset) {
      dragOffsetNorm = stage.currentX - pt.x;
    } else {
      dragOffsetNorm = 0;
      stage.setTargetPosition(pt.x, false);
    }
    stage.spawnRipple(pt.x, pt.y, 0.95);

    try {
      root.setPointerCapture(e.pointerId);
    } catch (_) {}
  };

  guide.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    beginDrag(e, true);
  });

  canvas.addEventListener('pointerdown', (e) => {
    beginDrag(e, false);
  });

  root.addEventListener('pointermove', (e) => {
    const pt = clientToNorm(e.clientX, e.clientY);

    if (activePointerId !== null && e.pointerId === activePointerId) {
      stage.setTargetPosition(pt.x + dragOffsetNorm, false);
      stage.spawnRipple(pt.x, pt.y, 0.85);
      return;
    }

    // Gentle passive capillary ripples when gliding mouse across either water surface
    if (!isInteractiveChrome(e.target)) {
      stage.spawnRipple(pt.x, pt.y, 0.62);
    }
  });

  const endDrag = (e) => {
    if (activePointerId !== null && (e.pointerId === undefined || e.pointerId === activePointerId)) {
      try {
        root.releasePointerCapture(activePointerId);
      } catch (_) {}
      activePointerId = null;
      stage.isDragging = false;
      knob.classList.remove('is-dragging');
    }
  };

  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);

  // Keyboard slider accessibility on `< DRAG >` optical knob
  knob.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.10 : 0.04;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stage.setTargetPosition(stage.targetX - step);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stage.setTargetPosition(stage.targetX + step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      stage.setTargetPosition(0.12);
    } else if (e.key === 'End') {
      e.preventDefault();
      stage.setTargetPosition(0.88);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      stage.setTargetPosition(0.50);
    }
  });

  // Bottom bar center capsule button: demonstrate purification sweep or reset to 50%
  const reclaimBtn = document.getElementById('reclaimBtn');
  if (reclaimBtn) {
    reclaimBtn.addEventListener('click', () => {
      const nextPos = stage.targetX > 0.25 ? 0.15 : 0.50;
      stage.setTargetPosition(nextPos, false);
      stage.spawnRipple(nextPos, 0.52, 1.1);
    });
  }

  // ---------------------------------------------------------------------------
  // VN / EN / JP Language Switcher (Default: EN matching mockup verbatim)
  // ---------------------------------------------------------------------------
  const langBtns = document.querySelectorAll('.lang-btn');
  const applyLanguage = (code) => {
    const dict = I18N[code];
    if (!dict) return;

    langBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.lang === code));
    document.getElementById('brandSubtitle').textContent = dict.brandSub;

    const navLinks = document.querySelectorAll('.primary-nav .nav-link');
    navLinks.forEach((link, i) => {
      if (dict.nav[i]) link.textContent = dict.nav[i];
    });

    document.getElementById('requestAuditBtn').textContent = dict.auditBtn;
    document.getElementById('eyebrowLeft').textContent = dict.eyebrowLeft;
    document.getElementById('eyebrowRight').textContent = dict.eyebrowRight;

    const h1Spans = document.querySelectorAll('#heroHeadline span');
    h1Spans.forEach((sp, i) => {
      if (dict.h1[i] !== undefined) sp.textContent = dict.h1[i];
    });

    const subSpans = document.querySelectorAll('#heroSubtitle span');
    subSpans.forEach((sp, i) => {
      if (dict.sub[i] !== undefined) sp.textContent = dict.sub[i];
    });

    document.getElementById('knobTitle').textContent = dict.knobTitle;
    const knobSubs = document.querySelectorAll('#knobSub span');
    knobSubs.forEach((sp, i) => {
      if (dict.knobSub[i] !== undefined) sp.textContent = dict.knobSub[i];
    });

    document.getElementById('reclaimLabel').textContent = dict.reclaimBtn;
  };

  langBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyLanguage(btn.dataset.lang));
  });

  // ---------------------------------------------------------------------------
  // Dismissible In-Viewport "Request Audit" Modal
  // ---------------------------------------------------------------------------
  const modalBackdrop = document.getElementById('auditModalBackdrop');
  const openModalBtn = document.getElementById('requestAuditBtn');
  const closeModalBtn = document.getElementById('auditModalClose');
  const auditForm = document.getElementById('auditForm');

  if (openModalBtn && modalBackdrop) {
    openModalBtn.addEventListener('click', () => modalBackdrop.classList.add('is-open'));
    closeModalBtn?.addEventListener('click', () => modalBackdrop.classList.remove('is-open'));
    modalBackdrop.addEventListener('click', (e) => {
      if (e.target === modalBackdrop) modalBackdrop.classList.remove('is-open');
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') modalBackdrop.classList.remove('is-open');
    });
    auditForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const submitBtn = auditForm.querySelector('.audit-submit');
      submitBtn.textContent = 'AUDIT REQUEST RECEIVED • VILAS 361 ENGINEERING TEAM';
      setTimeout(() => {
        modalBackdrop.classList.remove('is-open');
        submitBtn.textContent = 'SUBMIT WATER AUDIT REQUEST';
        auditForm.reset();
      }, 1200);
    });
  }

  // Expose clean public API for programmatic testing and live MP4 hot-swapping
  window.GoshuKoiProof = {
    stage,
    media: stage.media,
    setMembranePosition: (normX, immediate = false) => stage.setTargetPosition(normX, immediate),
    getMembranePosition: () => stage.currentX,
    setVideoSources: (sources) => stage.media.setVideoSources(sources),
    setLanguage: applyLanguage,
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
