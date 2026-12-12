/**
 * GOSHU KOHSAN v3 — 100% ORIGINAL WEB AUDIO PHYSICAL WATER & SINGING-BOWL SOUNDSCAPE
 *
 * Pure Web Audio API DSP (zero external audio files required, muted by default):
 *   1. Continuous spatial ambient beds blended smoothly by scroll depth & velocity:
 *      - ZLD Headwaters Aeration & Spring Trickle
 *      - Meandering S-Curve Brook Babble (modulated by scroll flow)
 *      - Bamboo & Moss Sanctuary Pond Tranquil Lap & Leaf Breeze
 *   2. Stereo-panned tactile Zen Koi foley:
 *      - Water droplet ripple pluck ('touch')
 *      - Hydrodynamic tail-flick swish ('flick')
 *      - Japanese Rin bronze singing-bowl harmonic chime ('bowl') on feeding sip or Tag Name jump
 */

import { clamp } from './world-topology.js';

export class ZenWaterSoundscape {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.enabled = false;

    this.headwatersGain = null;
    this.brookGain = null;
    this.brookFilter = null;
    this.sanctuaryGain = null;
    this.dropletTimer = 0;

    // Pentatonic Japanese Kumoi / Hirajoshi-inspired singing-bowl frequencies (Hz)
    this.bowlNotes = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
    this.noteIdx = 0;
  }

  _initContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0;
    this.masterGain.connect(ctx.destination);

    // Generate 4-second seamless pink/brownian organic water noise buffer
    const sr = ctx.sampleRate;
    const len = sr * 4;
    const noiseBuf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = noiseBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
        // Seamless crossfade at loop endpoints
        const fade = i < 2048 ? i / 2048 : i > len - 2048 ? (len - i) / 2048 : 1;
        data[i] = pink * fade + (1 - fade) * pink * 0.8;
      }
    }

    const createLoopSource = (rate = 1.0) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      src.playbackRate.value = rate;
      src.start();
      return src;
    };

    // Bed 1: ZLD Headwaters gentle spring & aeration bed
    const src1 = createLoopSource(0.92);
    const filt1 = ctx.createBiquadFilter();
    filt1.type = 'bandpass';
    filt1.frequency.value = 420;
    filt1.Q.value = 0.85;
    this.headwatersGain = ctx.createGain();
    this.headwatersGain.gain.value = 0.12;
    src1.connect(filt1).connect(this.headwatersGain).connect(this.masterGain);

    // Bed 2: Meandering Brook babbling water bed (LFO-modulated resonant bandpass)
    const src2 = createLoopSource(1.08);
    this.brookFilter = ctx.createBiquadFilter();
    this.brookFilter.type = 'bandpass';
    this.brookFilter.frequency.value = 780;
    this.brookFilter.Q.value = 1.6;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.37;
    lfoGain.gain.value = 165;
    lfo.connect(lfoGain).connect(this.brookFilter.frequency);
    lfo.start();

    this.brookGain = ctx.createGain();
    this.brookGain.gain.value = 0.10;
    src2.connect(this.brookFilter).connect(this.brookGain).connect(this.masterGain);

    // Bed 3: Bamboo Sanctuary tranquil deep water & soft bamboo breeze
    const src3 = createLoopSource(0.76);
    const filt3 = ctx.createBiquadFilter();
    filt3.type = 'lowpass';
    filt3.frequency.value = 340;
    this.sanctuaryGain = ctx.createGain();
    this.sanctuaryGain.gain.value = 0.08;
    src3.connect(filt3).connect(this.sanctuaryGain).connect(this.masterGain);

    return true;
  }

  async toggle() {
    if (!this.ctx) {
      if (!this._initContext()) return false;
    }

    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    if (this.enabled) {
      await this.ctx.resume();
      this.masterGain.gain.setTargetAtTime(0.85, now, 0.35);
      this.playFx('bowl', 0.5, 0.55);
    } else {
      this.masterGain.gain.setTargetAtTime(0.0, now, 0.12);
    }
    return this.enabled;
  }

  updateSpatialMix(scrollY, maxScroll, scrollVelocity, zldLoadFactor, dt) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const progress = clamp(scrollY / Math.max(1, maxScroll), 0, 1);
    const headMix = 1.0 - clamp(progress / 0.26, 0, 1);
    const pondMix = clamp((progress - 0.76) / 0.22, 0, 1);
    const streamMix = 1.0 - Math.max(headMix * 0.65, pondMix * 0.55);

    const speedBoost = clamp(Math.abs(scrollVelocity) / 1400, 0, 0.45);

    this.headwatersGain.gain.setTargetAtTime((0.09 + 0.05 * zldLoadFactor) * headMix + 0.02, now, 0.18);
    this.brookGain.gain.setTargetAtTime((0.10 + speedBoost * 0.11) * streamMix, now, 0.15);
    this.brookFilter.frequency.setTargetAtTime(720 + speedBoost * 520, now, 0.15);
    this.sanctuaryGain.gain.setTargetAtTime(0.04 + 0.13 * pondMix, now, 0.22);

    // Subtle organic water micro-droplet shimmer at calm intervals
    this.dropletTimer -= dt * (0.7 + speedBoost * 1.6);
    if (this.dropletTimer <= 0) {
      this.dropletTimer = 0.45 + Math.random() * 1.35;
      this._playMicroDroplet(0.2 + Math.random() * 0.6, 0.16 + streamMix * 0.14);
    }
  }

  _connectPanned(node, panNorm01) {
    if (this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = clamp((panNorm01 - 0.5) * 1.25, -0.65, 0.65);
      node.connect(panner).connect(this.masterGain);
    } else {
      node.connect(this.masterGain);
    }
  }

  _playMicroDroplet(panNorm, vol) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const f0 = 780 + Math.random() * 920;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.62, now + 0.055);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.018 * vol, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    osc.connect(env);
    this._connectPanned(env, panNorm);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playFx(kind, panNorm = 0.5, intensity = 0.8) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (kind === 'touch') {
      // Clear water ripple droplet chime
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.048 * intensity, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(env);
      this._connectPanned(env, panNorm);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === 'flick') {
      // Soft underwater hydrodynamic tail-flick whoosh
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(78, now + 0.18);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.055 * intensity, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc.connect(env);
      this._connectPanned(env, panNorm);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (kind === 'bowl') {
      // Authentic Japanese Rin singing-bowl 3-partial modal resonance
      const f0 = this.bowlNotes[this.noteIdx % this.bowlNotes.length];
      this.noteIdx++;
      const partials = [
        { mult: 1.0, amp: 0.042, decay: 2.4 },
        { mult: 2.756, amp: 0.018, decay: 1.55 },
        { mult: 5.18, amp: 0.007, decay: 0.85 },
      ];

      for (const p of partials) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0 * p.mult, now);

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(p.amp * intensity, now + 0.016);
        env.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

        osc.connect(env);
        this._connectPanned(env, panNorm);
        osc.start(now);
        osc.stop(now + p.decay + 0.05);
      }
    }
  }
}
