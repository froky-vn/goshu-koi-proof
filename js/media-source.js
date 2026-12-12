/**
 * GOSHU KOHSAN — THE KOI PROOF
 * Dual-Reality Media Source Layer (Photographic Clean Plates <-> Dual High-Speed Video Layers)
 *
 * Drop `influent.mp4` and `koi-purified.mp4` into `./assets/` and either:
 *   1. Set `videoSrc` below (or in `./assets/media-manifest.json`),
 *   2. Open the page with `?video=1`, or
 *   3. Call `window.GoshuKoiProof.setVideoSources({ influent: './assets/influent.mp4', purified: './assets/koi-purified.mp4' })`
 * The WebGL2 optical membrane refraction, Cauchy dispersion, and surface ripple engine remain 100% intact.
 */

export const MEDIA_CONFIG = {
  influent: {
    videoSrc: null, // e.g. './assets/influent.mp4'
    plateSrc: './assets/influent-plate.jpg',
  },
  purified: {
    videoSrc: null, // e.g. './assets/koi-purified.mp4'
    plateSrc: './assets/koi-purified-plate.jpg',
  },
};

class RealityChannel {
  constructor(gl, key, config) {
    this.gl = gl;
    this.key = key;
    this.config = { ...config };
    this.texture = gl.createTexture();
    this.image = null;
    this.video = null;
    this.isVideoReady = false;
    this.isPlateReady = false;
    this.width = 2048;
    this.height = 1152;
    this._lastVideoTime = -1;

    this._initTexture();
  }

  _initTexture() {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    // Neutral dark aqua/slate 1x1 pixel until plate/video uploads
    const placeholder = new Uint8Array([22, 30, 34, 255]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, placeholder);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  loadPlate(src) {
    if (!src) return Promise.resolve(false);
    this.config.plateSrc = src;
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.image = img;
        this.isPlateReady = true;
        if (!this.isVideoReady) {
          this.width = img.naturalWidth || 2048;
          this.height = img.naturalHeight || 1152;
          this._uploadElement(img);
        }
        resolve(true);
      };
      img.onerror = () => {
        console.warn(`[GoshuMedia] Failed to load photographic plate for "${this.key}":`, src);
        resolve(false);
      };
      img.src = src;
    });
  }

  loadVideo(src) {
    this.disposeVideo();
    if (!src) return Promise.resolve(false);
    this.config.videoSrc = src;

    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.autoplay = true;
      video.preload = 'auto';
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');

      let settled = false;
      const markReady = () => {
        if (video !== this.video) return;
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          this.isVideoReady = true;
          this.width = video.videoWidth || 1920;
          this.height = video.videoHeight || 1080;
          video.play().catch(() => {});
          if (!settled) {
            settled = true;
            resolve(true);
          }
        }
      };

      video.addEventListener('loadeddata', markReady);
      video.addEventListener('canplay', markReady);
      video.addEventListener('error', () => {
        console.warn(`[GoshuMedia] Video source "${src}" unavailable for "${this.key}", using photographic clean plate.`);
        if (video === this.video) {
          this.isVideoReady = false;
          if (this.image && this.isPlateReady) {
            this._uploadElement(this.image);
          }
        }
        if (!settled) {
          settled = true;
          resolve(false);
        }
      });

      this.video = video;
      video.src = src;
      video.load();
    });
  }

  _uploadElement(el) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
  }

  updateFrame() {
    if (this.isVideoReady && this.video && this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      if (this.video.paused) {
        this.video.play().catch(() => {});
      }
      const ct = this.video.currentTime;
      if (ct !== this._lastVideoTime) {
        this._lastVideoTime = ct;
        this._uploadElement(this.video);
      }
      return true;
    }
    return false;
  }

  get aspect() {
    return this.width && this.height ? this.width / this.height : 16 / 9;
  }

  /**
   * Returns 0.0 when driven by a real high-speed video layer (so native video motion plays untouched),
   * or 1.0 when driven by the high-res photographic plate (enabling GPU hydrodynamic & biomechanical motion).
   */
  get proceduralMotionFactor() {
    return this.isVideoReady ? 0.0 : 1.0;
  }

  disposeVideo() {
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.video = null;
    }
    this.isVideoReady = false;
    this._lastVideoTime = -1;
    if (this.image && this.isPlateReady) {
      this.width = this.image.naturalWidth || 2048;
      this.height = this.image.naturalHeight || 1152;
      this._uploadElement(this.image);
    }
  }
}

export class DualRealityMediaManager {
  constructor(gl, customConfig = {}) {
    this.gl = gl;
    const merged = {
      influent: { ...MEDIA_CONFIG.influent, ...(customConfig.influent || {}) },
      purified: { ...MEDIA_CONFIG.purified, ...(customConfig.purified || {}) },
    };
    this.influent = new RealityChannel(gl, 'influent', merged.influent);
    this.purified = new RealityChannel(gl, 'purified', merged.purified);
  }

  async initialize() {
    // 1. Always load full-frame photographic clean plates immediately for zero-blank-frame startup
    const plateLoads = Promise.all([
      this.influent.loadPlate(this.influent.config.plateSrc),
      this.purified.loadPlate(this.purified.config.plateSrc),
    ]);

    // 2. Check optional manifest + URL query overrides for drop-in high-speed MP4 video sources
    let influentVideo = this.influent.config.videoSrc;
    let purifiedVideo = this.purified.config.videoSrc;

    try {
      const resp = await fetch('./assets/media-manifest.json', { cache: 'no-cache' });
      if (resp.ok) {
        const manifest = await resp.json();
        if (!influentVideo && manifest?.sources?.influent?.videoSrc) {
          influentVideo = manifest.sources.influent.videoSrc;
        }
        if (!purifiedVideo && manifest?.sources?.purified?.videoSrc) {
          purifiedVideo = manifest.sources.purified.videoSrc;
        }
      }
    } catch (_) {
      // Optional manifest fetch ignored in strict file:// environments
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('video') === '1' || params.get('video') === 'true') {
      influentVideo = influentVideo || './assets/influent.mp4';
      purifiedVideo = purifiedVideo || './assets/koi-purified.mp4';
    }
    if (params.get('influentVideo')) influentVideo = params.get('influentVideo');
    if (params.get('purifiedVideo')) purifiedVideo = params.get('purifiedVideo');

    await plateLoads;

    if (influentVideo || purifiedVideo) {
      await this.setVideoSources({ influent: influentVideo, purified: purifiedVideo });
    }
  }

  async setVideoSources({ influent = null, purified = null } = {}) {
    const tasks = [];
    if (influent !== undefined) tasks.push(this.influent.loadVideo(influent));
    if (purified !== undefined) tasks.push(this.purified.loadVideo(purified));
    return Promise.all(tasks);
  }

  update() {
    this.influent.updateFrame();
    this.purified.updateFrame();
  }

  resumePlayback() {
    for (const ch of [this.influent, this.purified]) {
      if (ch.video && ch.isVideoReady && ch.video.paused) {
        ch.video.play().catch(() => {});
      }
    }
  }
}
