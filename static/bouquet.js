(() => {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // --- App State ---
  const STATIC_MODE = Boolean(window.__STATIC_MODE__);
  let cfg = window.__BOUQUET_CONFIG__;
  const moods = window.__MOODS__ || [];
  const moodMap = window.__MOOD_MAP__ || {};

  function decodeStaticGiftHash() {
    if (!STATIC_MODE) return;
    const hash = window.location.hash || "";
    if (!hash.startsWith("#g=")) return;
    try {
      const b64 = hash.slice(3).replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const data = JSON.parse(new TextDecoder().decode(bytes));
      if (data && typeof data === "object") {
        if (data.n) cfg.name = String(data.n).slice(0, 20);
        if (data.r) cfg.recipient = String(data.r).slice(0, 60);
        if (data.st) cfg.subtitle = String(data.st).slice(0, 120);
        if (data.sg) cfg.signature = String(data.sg).slice(0, 60);
        if (data.l) cfg.letter = String(data.l).slice(0, 1200);
        if (data.m && moodMap[data.m]) cfg.mood = moodMap[data.m];
      }
    } catch {
      // Fallback to default bouquet
    }
  }

  function encodeStaticGiftUrl(payload) {
    const compact = {
      n: payload.name,
      r: payload.recipient,
      st: payload.subtitle,
      sg: payload.signature,
      l: payload.letter,
      m: payload.mood,
    };
    const bytes = new TextEncoder().encode(JSON.stringify(compact));
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const token = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return `${window.location.origin}${window.location.pathname}#g=${token}`;
  }

  decodeStaticGiftHash();
  let selectedMoodId = cfg.mood.id;

  let bouquetCount = 0;
  let butterflyCount = 0;

  // Camera & Smooth 3D Physics
  const cam = {
    zoom: 0.88,
    targetZoom: 0.88,
    panX: 0.0,
    panY: 0.03,
    targetPanX: 0.0,
    targetPanY: 0.03,
    rotX: 0.0,
    rotY: 0.0,
    targetRotX: 0.0,
    targetRotY: 0.0,
  };

  let isMacroZoom = false;
  let buildStartSec = performance.now() * 0.001;
  const BUILD_TOTAL_SEC = reducedMotion ? 0.01 : 6.0;

  const pointer = {
    worldX: 0,
    worldY: 0,
    strength: 0,
    targetStrength: 0,
    down: false,
    dragMoved: false,
    lastClientX: 0,
    lastClientY: 0,
    downTime: 0,
  };
  const ripple = { x: 0, y: 0, startSec: -99 };

  // Blue Morpho Butterfly Choreography
  const butterfly = {
    x: -0.66,
    y: -0.56,
    z: 0.28,
    heading: 0.42,
    customTarget: null,
    lastEmitSec: 0,
  };

  // Gossamer Cyan Stardust Trail Pool
  const MAX_TRAIL = 520;
  const trailPos = new Float32Array(MAX_TRAIL * 3);
  const trailCol = new Float32Array(MAX_TRAIL * 3);
  const trailMeta = new Float32Array(MAX_TRAIL * 3);
  const trailVel = new Float32Array(MAX_TRAIL * 3);
  let trailCursor = 0;

  // DOM References
  const canvas = document.getElementById("bouquetCanvas");
  const cinemaHeader = document.getElementById("cinemaHeader");
  const heroEyebrowText = document.getElementById("heroEyebrowText");
  const heroRecipient = document.getElementById("heroRecipient");
  const heroSubtitle = document.getElementById("heroSubtitle");

  const btnZoom = document.getElementById("btnZoom");
  const btnZoomLabel = document.getElementById("btnZoomLabel");
  const btnReplay = document.getElementById("btnReplay");
  const btnLetter = document.getElementById("btnLetter");
  const letterDot = document.getElementById("letterDot");
  const btnAudio = document.getElementById("btnAudio");
  const btnAudioLabel = document.getElementById("btnAudioLabel");
  const iconAudioOff = document.getElementById("iconAudioOff");
  const iconAudioOn = document.getElementById("iconAudioOn");
  const btnSave = document.getElementById("btnSave");
  const btnStudio = document.getElementById("btnStudio");

  const letterDialog = document.getElementById("letterDialog");
  const letterCrestChar = document.getElementById("letterCrestChar");
  const letterHeading = document.getElementById("letterHeading");
  const letterBody = document.getElementById("letterBody");
  const letterSignature = document.getElementById("letterSignature");
  const letterNameTag = document.getElementById("letterNameTag");

  const studioDialog = document.getElementById("studioDialog");
  const studioForm = document.getElementById("studioForm");
  const inputName = document.getElementById("inputName");
  const inputRecipient = document.getElementById("inputRecipient");
  const inputSignature = document.getElementById("inputSignature");
  const inputSubtitle = document.getElementById("inputSubtitle");
  const inputLetter = document.getElementById("inputLetter");
  const moodGrid = document.getElementById("moodGrid");
  const shareLinkOutput = document.getElementById("shareLinkOutput");
  const btnCopyShare = document.getElementById("btnCopyShare");
  const toastEl = document.getElementById("toast");

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2800);
  }

  // --- Soft Procedural Music Box (Web Audio API) ---
  const soundEngine = {
    ctx: null,
    enabled: false,
    timer: null,
    step: 0,
    melody: [
      349.23, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0,
      293.66, 349.23, 440.0, 587.33, 523.25, 440.0, 392.0, 349.23,
    ],
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx;
    },
    pluck(freq, vol = 0.048, dur = 2.1) {
      if (!this.enabled) return;
      const ac = this.ensure();
      if (!ac) return;
      const t = ac.currentTime;
      const o1 = ac.createOscillator();
      const o2 = ac.createOscillator();
      const g = ac.createGain();
      const g2 = ac.createGain();
      const f = ac.createBiquadFilter();
      o1.type = "triangle";
      o1.frequency.setValueAtTime(freq, t);
      o2.type = "sine";
      o2.frequency.setValueAtTime(freq * 2, t);
      f.type = "lowpass";
      f.frequency.setValueAtTime(2500, t);
      f.frequency.exponentialRampToValueAtTime(600, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g2.gain.setValueAtTime(0.22, t);
      o1.connect(f);
      o2.connect(g2);
      g2.connect(f);
      f.connect(g);
      g.connect(ac.destination);
      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 0.05);
      o2.stop(t + dur + 0.05);
    },
    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.ensure();
        this.pluck(523.25, 0.055, 2.0);
        clearInterval(this.timer);
        this.timer = setInterval(() => {
          if (!this.enabled || document.hidden) return;
          const n = this.melody[this.step % this.melody.length];
          this.pluck(n, 0.032, 2.3);
          if (this.step % 4 === 0) this.pluck(n * 0.5, 0.025, 2.9);
          this.step += 1;
        }, 900);
      } else {
        clearInterval(this.timer);
      }
      btnAudio.setAttribute("aria-pressed", String(this.enabled));
      iconAudioOff.hidden = this.enabled;
      iconAudioOn.hidden = !this.enabled;
      btnAudioLabel.textContent = this.enabled ? "Đang phát" : "Nhạc dịu";
    },
  };

  // --- Dual Textures: (1) Silky Velvety Stipple Bead & (2) Razor-Sharp "Thư" Calligraphy ---
  function createSilkyDotCanvas() {
    const size = 64;
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const c = off.getContext("2d");
    const r = size * 0.5;
    const g = c.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
    g.addColorStop(0.56, "rgba(255, 255, 255, 0.96)");
    g.addColorStop(0.84, "rgba(255, 255, 255, 0.45)");
    g.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    return off;
  }

  function createWordTextureCanvas(word) {
    const size = 256;
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const c = off.getContext("2d");

    c.clearRect(0, 0, size, size);
    const label = (word || "Thư").trim() || "Thư";

    let fontSize = 128;
    c.textAlign = "center";
    c.textBaseline = "middle";
    while (fontSize > 32) {
      c.font = `italic 700 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
      if (c.measureText(label).width <= size * 0.86) break;
      fontSize -= 4;
    }

    // Crisp luminous editorial calligraphy (zero smeared blob!)
    c.save();
    c.shadowColor = "rgba(255, 255, 255, 0.55)";
    c.shadowBlur = 6;
    c.lineWidth = Math.max(1.8, fontSize * 0.02);
    c.strokeStyle = "rgba(255, 255, 255, 0.92)";
    c.fillStyle = "#ffffff";
    c.strokeText(label, size * 0.5, size * 0.52);
    c.fillText(label, size * 0.5, size * 0.52);
    c.restore();

    return off;
  }

  // --- Unpack Python 12-Byte Binary Particle Cloud ---
  function unpackBinaryParticles(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const count = view.getUint32(0, true);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const meta = new Float32Array(count * 3); // size, delay, lod

    let offset = 4;
    for (let i = 0; i < count; i++) {
      const x = (view.getUint16(offset, true) / 65535.0) * 2.0 - 1.0;
      const y = (view.getUint16(offset + 2, true) / 65535.0) * 2.0 - 1.0;
      const z = view.getUint16(offset + 4, true) / 65535.0 - 0.5;
      const r = view.getUint8(offset + 6) / 255.0;
      const g = view.getUint8(offset + 7) / 255.0;
      const b = view.getUint8(offset + 8) / 255.0;
      const size = 0.5 + (view.getUint8(offset + 9) / 255.0) * 1.5;
      const delay = view.getUint8(offset + 10) / 255.0;
      const lod = view.getUint8(offset + 11) / 255.0;
      offset += 12;

      const i3 = i * 3;
      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;
      col[i3] = r;
      col[i3 + 1] = g;
      col[i3 + 2] = b;
      meta[i3] = size;
      meta[i3 + 1] = delay;
      meta[i3 + 2] = lod;
    }
    return { count, pos, col, meta };
  }

  // --- WebGL 1 Shader Engine ---
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
  });

  if (!gl) {
    showToast("Trình duyệt không hỗ trợ WebGL.");
    return;
  }

  const fragHighp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  const PRECISION_HEADER =
    fragHighp && fragHighp.precision > 0
      ? "precision highp float;"
      : "precision mediump float;";

  function compileShader(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(sh));
      throw new Error("Shader compile failed");
    }
    return sh;
  }

  function createProgram(vsSrc, fsSrc) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      throw new Error("Program link failed");
    }
    return prog;
  }

  const HSV_GLSL = `
    vec3 rgb2hsv(vec3 c) {
      vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0);
      vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
      vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
      float d = q.x - min(q.w, q.y);
      float e = 1.0e-10;
      return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
    }
    vec3 hsv2rgb(vec3 c) {
      vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
      vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
      return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
    }
  `;

  // 1) Dual-LOD Silky HD -> Razor-Sharp "Thư" Bouquet Shader
  const BOUQUET_VS = `
    ${PRECISION_HEADER}
    attribute vec3 aPos;
    attribute vec3 aColor;
    attribute vec3 aMeta; // size, delay, lod

    uniform float uTime;
    uniform float uBuild;
    uniform float uZoom;
    uniform vec2 uPan;
    uniform vec2 uRot;
    uniform float uAspect;
    uniform float uDotScale;
    uniform float uWordScale;
    uniform float uMaxPointSize;
    uniform vec2 uPointer;
    uniform float uPointerStrength;
    uniform vec4 uRipple;

    varying vec3 vColor;
    varying float vAlpha;
    varying float vSpark;
    varying float vWordMix;

    void main() {
      float pSize = aMeta.x;
      float delay = aMeta.y;
      float lod = aMeta.z;

      // Stratified Grid LOD: at 1x ALL 72k silky dots show; as user zooms in,
      // dense filler particles fade smoothly away so surviving "Thư" words never clutter!
      float fillerFade = 1.0 - smoothstep(1.22, 2.05, uZoom) * step(0.46, lod);
      float midFade = 1.0 - smoothstep(1.55, 2.45, uZoom) * step(0.18, lod);
      float lodVis = fillerFade * midFade;

      if (lodVis < 0.02) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        vAlpha = 0.0;
        vColor = aColor;
        vSpark = 0.0;
        vWordMix = 0.0;
        return;
      }

      // Hypnotic bottom-to-top swirling stardust assembly
      float localT = clamp((uBuild - delay * 3.55) / 1.85, 0.0, 1.0);
      float ease = 1.0 - pow(1.0 - localT, 3.6);
      float inv = 1.0 - ease;

      float seed = fract(lod * 17.31 + aPos.x * 9.13 + aPos.y * 5.71);
      float swirlAng = inv * (3.6 + seed * 4.4) * (seed > 0.5 ? 1.0 : -1.0);
      float ca = cos(swirlAng);
      float sa = sin(swirlAng);
      vec3 startPos = vec3(
        aPos.x * 0.22 + cos(seed * 6.28318) * (0.26 + seed * 0.38),
        -1.08 - seed * 0.24,
        aPos.z + sin(seed * 6.28318) * 0.25
      );
      vec3 pos = mix(startPos, aPos, ease);
      vec2 rotXZ = vec2(pos.x * ca - pos.z * sa, pos.x * sa + pos.z * ca);
      pos.x = mix(pos.x, rotXZ.x, inv * 0.72);
      pos.z = mix(pos.z, rotXZ.y, inv * 0.72);
      pos.y += sin(inv * 3.14159) * (0.11 + seed * 0.12);

      // Gentle living velvet shimmer
      pos.x += sin(uTime * 1.05 + pos.y * 3.4 + seed * 6.283) * 0.0028 * ease;
      pos.y += cos(uTime * 0.92 + pos.x * 3.0 + seed * 6.283) * 0.0024 * ease;

      // Soft interactive magnetic ripple under cursor / finger
      vec2 toPtr = pos.xy - uPointer;
      float dPtr = length(toPtr);
      float ptrPush = smoothstep(0.18, 0.0, dPtr) * uPointerStrength * ease;
      if (dPtr > 0.0001) {
        pos.xy += (toPtr / dPtr) * ptrPush * 0.048;
        pos.z += ptrPush * 0.07;
      }

      // Click/Tap expanding luminous shimmer ring
      float ripGlow = 0.0;
      if (uRipple.w > 0.5) {
        float rDist = length(pos.xy - uRipple.xy);
        float rWave = uRipple.z * 0.70;
        float band = exp(-pow((rDist - rWave) * 16.0, 2.0)) * exp(-uRipple.z * 1.55);
        pos.z += band * 0.07;
        ripGlow = band;
      }

      // Smooth 3D perspective camera orbit
      float cy = cos(uRot.x);
      float sy = sin(uRot.x);
      float cx = cos(uRot.y);
      float sx = sin(uRot.y);
      vec3 rPos = vec3(pos.x * cy - pos.z * sy, pos.y, pos.x * sy + pos.z * cy);
      rPos = vec3(rPos.x, rPos.y * cx - rPos.z * sx, rPos.y * sx + rPos.z * cx);

      float persp = 1.0 / (2.35 - rPos.z * 0.72);
      vec2 proj = (rPos.xy - uPan) * (2.35 * persp) * uZoom;
      if (uAspect >= 1.0) {
        proj.x /= uAspect;
      } else {
        proj.y *= uAspect;
      }

      gl_Position = vec4(proj, clamp(0.5 - rPos.z * 0.45, 0.0, 1.0), 1.0);

      // Seamless morph from velvety HD stipple at 1x -> razor-sharp "Thư" calligraphy on zoom
      float wordMix = smoothstep(1.18, 2.10, uZoom);
      // Also briefly morph hero particles into sparkling "Thư" wisps while swirling up!
      float riseWord = step(lod, 0.16) * clamp(inv * 1.6, 0.0, 0.85);
      vWordMix = max(wordMix, riseWord);

      float dotPx = pSize * uDotScale * pow(uZoom, 0.65);
      float wordPx = pSize * uWordScale * pow(uZoom, 0.84);
      float pxSize = mix(dotPx, wordPx, vWordMix) * (0.68 + 0.32 * ease) * (1.0 + ripGlow * 0.30);
      gl_PointSize = clamp(pxSize, 2.2, uMaxPointSize);

      float twinkle = 0.94 + 0.10 * sin(uTime * 2.2 + seed * 31.4);
      vSpark = clamp(inv * 0.65 + ptrPush * 0.6 + ripGlow * 0.85, 0.0, 1.0);
      vColor = aColor * twinkle;
      vAlpha = smoothstep(0.0, 0.18, localT) * lodVis * (0.86 + 0.14 * ease);
    }
  `;

  const BOUQUET_FS = `
    ${PRECISION_HEADER}
    uniform sampler2D uDotTex;
    uniform sampler2D uWordTex;
    uniform float uHueShift;
    uniform float uSatScale;
    uniform float uValScale;

    varying vec3 vColor;
    varying float vAlpha;
    varying float vSpark;
    varying float vWordMix;

    ${HSV_GLSL}

    void main() {
      float dotA = texture2D(uDotTex, gl_PointCoord).a;
      float wordA = texture2D(uWordTex, gl_PointCoord).a;
      float a = mix(dotA, wordA, vWordMix);
      if (a < 0.04) discard;

      vec3 col = vColor;
      if (abs(uHueShift) > 0.001 || abs(uSatScale - 1.0) > 0.001 || abs(uValScale - 1.0) > 0.001) {
        vec3 hsv = rgb2hsv(col);
        hsv.x = fract(hsv.x + uHueShift);
        hsv.y = clamp(hsv.y * uSatScale, 0.0, 1.0);
        hsv.z = clamp(hsv.z * uValScale, 0.0, 1.0);
        col = hsv2rgb(hsv);
      }

      col = mix(col, vec3(1.0, 0.94, 0.98), vSpark * 0.55);
      // Slight luminance lift in macro word mode so every "Thư" shines crisply on pitch black
      float boost = mix(1.04, 1.18, vWordMix);
      gl_FragColor = vec4(col * boost, a * vAlpha);
    }
  `;

  // 2) Velvety 3D Flapping Blue Morpho Butterfly + Gossamer Cyan Stardust Trail Shader
  const BUTTERFLY_VS = `
    ${PRECISION_HEADER}
    attribute vec3 aPos;
    attribute vec3 aColor;
    attribute vec3 aMeta;

    uniform float uTime;
    uniform float uZoom;
    uniform vec2 uPan;
    uniform vec2 uRot;
    uniform float uAspect;
    uniform float uDotScale;
    uniform float uWordScale;
    uniform float uMaxPointSize;
    uniform vec3 uBfPos;
    uniform float uBfScale;
    uniform float uBfHeading;
    uniform float uFlapAngle;
    uniform float uIsTrail;

    varying vec3 vColor;
    varying float vAlpha;
    varying float vWordMix;

    void main() {
      vec3 pos;
      float alpha = 1.0;

      if (uIsTrail > 0.5) {
        pos = aPos;
        alpha = clamp(aMeta.y, 0.0, 1.0);
      } else {
        float side = aPos.x >= 0.0 ? 1.0 : -1.0;
        float wingSpan = abs(aPos.x);
        float flap = uFlapAngle * clamp(aPos.z * 2.2, 0.0, 1.0);

        vec3 localP = vec3(
          side * wingSpan * cos(flap),
          aPos.y,
          wingSpan * sin(flap) * 0.95
        );

        float ch = cos(uBfHeading);
        float sh = sin(uBfHeading);
        vec3 rotP = vec3(
          localP.x * ch - localP.y * sh,
          localP.x * sh + localP.y * ch,
          localP.z
        );
        float pitch = 0.34;
        rotP = vec3(
          rotP.x,
          rotP.y * cos(pitch) - rotP.z * sin(pitch),
          rotP.y * sin(pitch) + rotP.z * cos(pitch)
        );
        pos = uBfPos + rotP * uBfScale;
        alpha = 0.94;
      }

      float cy = cos(uRot.x);
      float sy = sin(uRot.x);
      float cx = cos(uRot.y);
      float sx = sin(uRot.y);
      vec3 rPos = vec3(pos.x * cy - pos.z * sy, pos.y, pos.x * sy + pos.z * cy);
      rPos = vec3(rPos.x, rPos.y * cx - rPos.z * sx, rPos.y * sx + rPos.z * cx);

      float persp = 1.0 / (2.35 - rPos.z * 0.72);
      vec2 proj = (rPos.xy - uPan) * (2.35 * persp) * uZoom;
      if (uAspect >= 1.0) {
        proj.x /= uAspect;
      } else {
        proj.y *= uAspect;
      }

      gl_Position = vec4(proj, clamp(0.5 - rPos.z * 0.45, 0.0, 1.0), 1.0);

      float shimmer = 0.90 + 0.16 * sin(uTime * 5.8 + aMeta.z * 31.4);
      vWordMix = uIsTrail > 0.5 ? 0.0 : smoothstep(1.35, 2.4, uZoom);
      float basePx = uIsTrail > 0.5
        ? aMeta.x * uDotScale * 0.85 * alpha
        : mix(aMeta.x * uDotScale * 0.96, aMeta.x * uWordScale * 0.78, vWordMix);
      gl_PointSize = clamp(basePx * pow(uZoom, 0.72), 2.0, uMaxPointSize);

      vColor = aColor * shimmer;
      vAlpha = alpha;
    }
  `;

  const BUTTERFLY_FS = `
    ${PRECISION_HEADER}
    uniform sampler2D uDotTex;
    uniform sampler2D uWordTex;
    uniform float uBfHue;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vWordMix;

    ${HSV_GLSL}

    void main() {
      float dotA = texture2D(uDotTex, gl_PointCoord).a;
      float wordA = texture2D(uWordTex, gl_PointCoord).a;
      float a = mix(dotA, wordA, vWordMix);
      if (a < 0.04) discard;

      vec3 col = vColor;
      if (abs(uBfHue) > 0.001) {
        vec3 hsv = rgb2hsv(col);
        hsv.x = fract(hsv.x + uBfHue);
        col = hsv2rgb(hsv);
      }
      gl_FragColor = vec4(col * 1.10, a * vAlpha);
    }
  `;

  const bouquetProg = createProgram(BOUQUET_VS, BOUQUET_FS);
  const butterflyProg = createProgram(BUTTERFLY_VS, BUTTERFLY_FS);
  const maxPointSize = Math.min(96.0, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64.0);

  function makeTriBuffers() {
    return { pos: gl.createBuffer(), col: gl.createBuffer(), meta: gl.createBuffer() };
  }
  const bouquetBuf = makeTriBuffers();
  const butterflyBuf = makeTriBuffers();
  const trailBuf = makeTriBuffers();

  function createMipTexture(sourceCanvas) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  const dotTex = createMipTexture(createSilkyDotCanvas());
  const wordTex = gl.createTexture();
  function uploadWordTexture(word) {
    const texCanvas = createWordTextureCanvas(word);
    gl.bindTexture(gl.TEXTURE_2D, wordTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function uploadGeometry(bufs, data) {
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.pos);
    gl.bufferData(gl.ARRAY_BUFFER, data.pos, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.col);
    gl.bufferData(gl.ARRAY_BUFFER, data.col, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.meta);
    gl.bufferData(gl.ARRAY_BUFFER, data.meta, gl.STATIC_DRAW);
  }

  function bindTriAttrs(prog, bufs) {
    const lPos = gl.getAttribLocation(prog, "aPos");
    const lCol = gl.getAttribLocation(prog, "aColor");
    const lMeta = gl.getAttribLocation(prog, "aMeta");

    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.pos);
    gl.enableVertexAttribArray(lPos);
    gl.vertexAttribPointer(lPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.col);
    gl.enableVertexAttribArray(lCol);
    gl.vertexAttribPointer(lCol, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, bufs.meta);
    gl.enableVertexAttribArray(lMeta);
    gl.vertexAttribPointer(lMeta, 3, gl.FLOAT, false, 0, 0);
  }

  // --- Sizing & Coords ---
  let viewW = 1280;
  let viewH = 720;
  let dpr = 1;

  function getBaseZoom() {
    return viewW / Math.max(1, viewH) > 1.1 ? 0.87 : 0.96;
  }

  function getBasePanY() {
    return viewW / Math.max(1, viewH) > 1.1 ? 0.04 : -0.01;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    viewW = Math.max(300, Math.floor(rect.width));
    viewH = Math.max(320, Math.floor(rect.height));
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (!isMacroZoom) {
      cam.targetZoom = getBaseZoom();
      cam.targetPanY = getBasePanY();
    }
  }

  function clientToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2.0 - 1.0;
    const ny = -(((clientY - rect.top) / rect.height) * 2.0 - 1.0);
    const aspect = viewW / viewH;
    let wx = nx;
    let wy = ny;
    if (aspect >= 1.0) wx *= aspect;
    else wy /= aspect;
    return { x: wx / cam.zoom + cam.panX, y: wy / cam.zoom + cam.panY };
  }

  // --- Butterfly Flight & Gossamer Cyan Trail ---
  function emitTrailSpark(x, y, z) {
    const i = trailCursor % MAX_TRAIL;
    trailCursor += 1;
    const i3 = i * 3;
    trailPos[i3] = x + (Math.random() - 0.5) * 0.055;
    trailPos[i3 + 1] = y + (Math.random() - 0.5) * 0.055;
    trailPos[i3 + 2] = z + (Math.random() - 0.5) * 0.03;

    trailVel[i3] = (Math.random() - 0.5) * 0.0018;
    trailVel[i3 + 1] = -0.0008 + (Math.random() - 0.5) * 0.0016;
    trailVel[i3 + 2] = (Math.random() - 0.5) * 0.0012;

    const ice = Math.random();
    trailCol[i3] = 0.22 + ice * 0.58;
    trailCol[i3 + 1] = 0.76 + ice * 0.24;
    trailCol[i3 + 2] = 1.0;

    trailMeta[i3] = 0.70 + Math.random() * 0.65;
    trailMeta[i3 + 1] = 0.92;
    trailMeta[i3 + 2] = Math.random();
  }

  function updateButterflyAndTrail(nowSec, dt) {
    const elapsed = nowSec - buildStartSec;
    let tx;
    let ty;
    let tz;

    if (butterfly.customTarget && nowSec < butterfly.customTarget.untilSec) {
      tx = butterfly.customTarget.x;
      ty = butterfly.customTarget.y;
      tz = 0.34;
    } else {
      butterfly.customTarget = null;
      const phase = elapsed * 0.40;
      tx = Math.sin(phase - 1.15) * 0.68;
      ty = -0.54 + 0.54 * (0.5 - 0.5 * Math.cos(phase * 0.62)) + Math.sin(phase * 1.6) * 0.12;
      tz = 0.26 + Math.cos(phase * 0.85) * 0.12;
    }

    const ease = Math.min(1.0, dt * 2.1);
    const prevX = butterfly.x;
    const prevY = butterfly.y;
    butterfly.x += (tx - butterfly.x) * ease;
    butterfly.y += (ty - butterfly.y) * ease;
    butterfly.z += (tz - butterfly.z) * ease;

    const mvx = butterfly.x - prevX;
    const mvy = butterfly.y - prevY;
    if (Math.hypot(mvx, mvy) > 0.0004) {
      const targetHead = Math.atan2(mvy, mvx) - Math.PI * 0.5;
      let diff = targetHead - butterfly.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      butterfly.heading += diff * Math.min(1.0, dt * 5.0);
    }

    if (!reducedMotion && nowSec - butterfly.lastEmitSec > 0.018) {
      butterfly.lastEmitSec = nowSec;
      emitTrailSpark(butterfly.x, butterfly.y, butterfly.z);
      emitTrailSpark(butterfly.x + (Math.random() - 0.5) * 0.045, butterfly.y, butterfly.z);
    }

    for (let i = 0; i < MAX_TRAIL; i++) {
      const i3 = i * 3;
      if (trailMeta[i3 + 1] > 0.001) {
        trailPos[i3] += trailVel[i3];
        trailPos[i3 + 1] += trailVel[i3 + 1];
        trailPos[i3 + 2] += trailVel[i3 + 2];
        trailMeta[i3 + 1] = Math.max(0.0, trailMeta[i3 + 1] - dt * 0.34);
      }
    }
  }

  // --- Main 60 FPS Render Loop ---
  let lastFrameSec = performance.now() * 0.001;
  let headerShown = false;

  function renderFrame(nowMs) {
    const nowSec = nowMs * 0.001;
    const dt = Math.min(0.05, Math.max(0.001, nowSec - lastFrameSec));
    lastFrameSec = nowSec;

    const buildSec = reducedMotion ? BUILD_TOTAL_SEC : nowSec - buildStartSec;
    if (!headerShown && buildSec > 2.2) headerShown = true;
    cinemaHeader.classList.toggle("is-visible", headerShown && cam.zoom < 1.38);

    const k = Math.min(1.0, dt * 6.2);
    cam.zoom += (cam.targetZoom - cam.zoom) * k;
    cam.panX += (cam.targetPanX - cam.panX) * k;
    cam.panY += (cam.targetPanY - cam.panY) * k;

    const autoSwayX = reducedMotion ? 0 : Math.sin(nowSec * 0.52) * 0.05;
    const autoSwayY = reducedMotion ? 0 : Math.cos(nowSec * 0.40) * 0.022;
    cam.rotX += (cam.targetRotX + autoSwayX - cam.rotX) * k;
    cam.rotY += (cam.targetRotY + autoSwayY - cam.rotY) * k;

    pointer.strength += (pointer.targetStrength - pointer.strength) * Math.min(1.0, dt * 8.0);
    if (!pointer.down) pointer.targetStrength *= Math.pow(0.25, dt);

    updateButterflyAndTrail(nowSec, dt);

    // Pure deep jet-black void (#000000)
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    const aspect = viewW / viewH;
    const minDim = Math.min(viewW, viewH);
    // Silky velvet seamless coverage at 1x -> crisp spaced calligraphy words on zoom!
    const dotScale = clamp((minDim / 780) * 6.45 * dpr, 4.0 * dpr, 8.8 * dpr);
    const wordScale = clamp((minDim / 780) * 12.2 * dpr, 7.6 * dpr, 18.0 * dpr);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, dotTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, wordTex);

    const ripAge = nowSec - ripple.startSec;
    const ripActive = ripAge >= 0 && ripAge < 2.2 ? 1.0 : 0.0;

    // 1. Render Bouquet (~72,000 HD particles)
    if (bouquetCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(bouquetProg);
      bindTriAttrs(bouquetProg, bouquetBuf);

      gl.uniform1i(gl.getUniformLocation(bouquetProg, "uDotTex"), 0);
      gl.uniform1i(gl.getUniformLocation(bouquetProg, "uWordTex"), 1);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uTime"), nowSec);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uBuild"), buildSec);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uZoom"), cam.zoom);
      gl.uniform2f(gl.getUniformLocation(bouquetProg, "uPan"), cam.panX, cam.panY);
      gl.uniform2f(gl.getUniformLocation(bouquetProg, "uRot"), cam.rotX, cam.rotY);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uAspect"), aspect);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uDotScale"), dotScale);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uWordScale"), wordScale);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uMaxPointSize"), maxPointSize);
      gl.uniform2f(gl.getUniformLocation(bouquetProg, "uPointer"), pointer.worldX, pointer.worldY);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uPointerStrength"), pointer.strength);
      gl.uniform4f(gl.getUniformLocation(bouquetProg, "uRipple"), ripple.x, ripple.y, ripAge, ripActive);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uHueShift"), cfg.mood.hue_shift || 0.0);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uSatScale"), cfg.mood.sat_scale || 1.12);
      gl.uniform1f(gl.getUniformLocation(bouquetProg, "uValScale"), cfg.mood.val_scale || 1.05);

      gl.drawArrays(gl.POINTS, 0, bouquetCount);
    }

    // 2. Render Cyan Stardust Trail + Velvety 3D Blue Morpho Butterfly
    if (butterflyCount > 0) {
      gl.useProgram(butterflyProg);
      const flapAngle = reducedMotion ? 0.30 : Math.sin(nowSec * 11.2) * 0.80 + 0.16;

      gl.uniform1i(gl.getUniformLocation(butterflyProg, "uDotTex"), 0);
      gl.uniform1i(gl.getUniformLocation(butterflyProg, "uWordTex"), 1);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uTime"), nowSec);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uZoom"), cam.zoom);
      gl.uniform2f(gl.getUniformLocation(butterflyProg, "uPan"), cam.panX, cam.panY);
      gl.uniform2f(gl.getUniformLocation(butterflyProg, "uRot"), cam.rotX, cam.rotY);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uAspect"), aspect);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uDotScale"), dotScale);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uWordScale"), wordScale);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uMaxPointSize"), maxPointSize);
      gl.uniform3f(gl.getUniformLocation(butterflyProg, "uBfPos"), butterfly.x, butterfly.y, butterfly.z);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uBfScale"), 0.20);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uBfHeading"), butterfly.heading);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uFlapAngle"), flapAngle);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uBfHue"), cfg.mood.butterfly_hue || 0.0);

      // Gossamer stardust wake (soft additive glow)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uIsTrail"), 1.0);
      gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf.pos);
      gl.bufferData(gl.ARRAY_BUFFER, trailPos, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf.col);
      gl.bufferData(gl.ARRAY_BUFFER, trailCol, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf.meta);
      gl.bufferData(gl.ARRAY_BUFFER, trailMeta, gl.DYNAMIC_DRAW);
      bindTriAttrs(butterflyProg, trailBuf);
      gl.drawArrays(gl.POINTS, 0, MAX_TRAIL);

      // Velvety Blue Morpho wings (crisp non-clipped sapphire/cyan shading!)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(gl.getUniformLocation(butterflyProg, "uIsTrail"), 0.0);
      bindTriAttrs(butterflyProg, butterflyBuf);
      gl.drawArrays(gl.POINTS, 0, butterflyCount);
    }

    requestAnimationFrame(renderFrame);
  }

  // --- Clean Tactile Interactions (ZERO flower popup cards!) ---
  function isOverBow(wx, wy) {
    return cfg.bow && Math.hypot(wx - cfg.bow.x, wy - cfg.bow.y) <= cfg.bow.r;
  }

  function openLetterModal() {
    letterDot.classList.add("is-read");
    if (soundEngine.enabled) soundEngine.pluck(659.25, 0.055, 2.0);
    if (!letterDialog.open) letterDialog.showModal();
  }

  function setMacroZoom(enabled, focusX = 0.03, focusY = 0.22) {
    isMacroZoom = enabled;
    btnZoom.setAttribute("aria-pressed", String(enabled));
    if (enabled) {
      cam.targetZoom = 2.9;
      cam.targetPanX = focusX;
      cam.targetPanY = focusY;
      btnZoomLabel.textContent = "Thu nhỏ";
      showToast(`Phóng cận cảnh — từng cánh hoa đều dệt từ chữ "${cfg.name}"`);
    } else {
      cam.targetZoom = getBaseZoom();
      cam.targetPanX = 0.0;
      cam.targetPanY = getBasePanY();
      cam.targetRotX = 0.0;
      cam.targetRotY = 0.0;
      btnZoomLabel.textContent = "Soi chữ";
    }
  }

  const activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartZoom = 1.0;

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartZoom = cam.targetZoom;
      return;
    }

    const w = clientToWorld(ev.clientX, ev.clientY);
    pointer.worldX = w.x;
    pointer.worldY = w.y;
    pointer.down = true;
    pointer.dragMoved = false;
    pointer.targetStrength = 1.0;
    pointer.lastClientX = ev.clientX;
    pointer.lastClientY = ev.clientY;
    pointer.downTime = performance.now();
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (activePointers.has(ev.pointerId)) {
      activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    }

    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStartDist > 10) {
        cam.targetZoom = clamp(pinchStartZoom * (dist / pinchStartDist), 0.78, 4.4);
        isMacroZoom = cam.targetZoom > 1.7;
        btnZoom.setAttribute("aria-pressed", String(isMacroZoom));
        btnZoomLabel.textContent = isMacroZoom ? "Thu nhỏ" : "Soi chữ";
      }
      return;
    }

    const w = clientToWorld(ev.clientX, ev.clientY);
    pointer.worldX = w.x;
    pointer.worldY = w.y;
    pointer.targetStrength = pointer.down ? 1.0 : 0.48;

    if (pointer.down) {
      const dx = ev.clientX - pointer.lastClientX;
      const dy = ev.clientY - pointer.lastClientY;
      if (Math.hypot(dx, dy) > 3) pointer.dragMoved = true;

      if (cam.targetZoom > 1.35) {
        const aspect = viewW / viewH;
        const scaleX = ((aspect >= 1.0 ? aspect : 1.0) * 2.0) / (viewW * cam.targetZoom);
        const scaleY = ((aspect >= 1.0 ? 1.0 : 1.0 / aspect) * 2.0) / (viewH * cam.targetZoom);
        cam.targetPanX = clamp(cam.targetPanX - dx * scaleX, -0.75, 0.75);
        cam.targetPanY = clamp(cam.targetPanY + dy * scaleY, -0.75, 0.75);
      } else {
        cam.targetRotX = clamp(cam.targetRotX + dx * 0.0045, -0.58, 0.58);
        cam.targetRotY = clamp(cam.targetRotY + dy * 0.0035, -0.36, 0.36);
      }
      pointer.lastClientX = ev.clientX;
      pointer.lastClientY = ev.clientY;
    } else {
      canvas.classList.toggle("is-hover-bow", isOverBow(w.x, w.y));
    }
  });

  function onPointerRelease(ev) {
    activePointers.delete(ev.pointerId);
    if (!pointer.down) return;
    pointer.down = false;

    const elapsedTap = performance.now() - pointer.downTime;
    if (!pointer.dragMoved && elapsedTap < 360) {
      const w = clientToWorld(ev.clientX, ev.clientY);
      ripple.x = w.x;
      ripple.y = w.y;
      ripple.startSec = performance.now() * 0.001;

      // Summon the glowing blue butterfly smoothly over to her tap!
      butterfly.customTarget = {
        x: clamp(w.x, -0.82, 0.82),
        y: clamp(w.y + 0.08, -0.78, 0.78),
        untilSec: performance.now() * 0.001 + 3.2,
      };
      for (let k = 0; k < 16; k++) emitTrailSpark(w.x, w.y, 0.25);

      if (isOverBow(w.x, w.y)) {
        openLetterModal();
      } else if (soundEngine.enabled) {
        soundEngine.pluck(587.33 + Math.random() * 200, 0.038, 1.5);
      }
    }
  }

  canvas.addEventListener("pointerup", onPointerRelease);
  canvas.addEventListener("pointercancel", onPointerRelease);

  canvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.15 : 0.87;
      cam.targetZoom = clamp(cam.targetZoom * factor, 0.78, 4.4);
      if (cam.targetZoom <= getBaseZoom() + 0.08) {
        cam.targetPanX = 0.0;
        cam.targetPanY = getBasePanY();
      }
      isMacroZoom = cam.targetZoom > 1.7;
      btnZoom.setAttribute("aria-pressed", String(isMacroZoom));
      btnZoomLabel.textContent = isMacroZoom ? "Thu nhỏ" : "Soi chữ";
    },
    { passive: false }
  );

  // --- Controls ---
  btnZoom.addEventListener("click", () => setMacroZoom(!isMacroZoom, 0.03, 0.22));

  btnReplay.addEventListener("click", () => {
    setMacroZoom(false);
    buildStartSec = performance.now() * 0.001;
    butterfly.x = -0.68;
    butterfly.y = -0.58;
    butterfly.customTarget = null;
    showToast(`Đang dệt lại bó hoa từ tên "${cfg.name}"...`);
  });

  btnLetter.addEventListener("click", openLetterModal);
  btnAudio.addEventListener("click", () => soundEngine.toggle());

  btnSave.addEventListener("click", () => {
    const a = document.createElement("a");
    a.download = `bo-hoa-${(cfg.name || "thu").toLowerCase().replace(/\s+/g, "-")}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
    showToast("Đã lưu ảnh bó hoa sắc nét");
  });

  document.querySelectorAll("[data-close-dialog]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dlg = document.getElementById(btn.dataset.closeDialog);
      if (dlg && dlg.open) dlg.close();
    });
  });

  [letterDialog, studioDialog].forEach((dlg) => {
    dlg.addEventListener("click", (ev) => {
      if (ev.target === dlg) dlg.close();
    });
  });

  // --- Studio Drawer ---
  function renderMoodGrid() {
    moodGrid.innerHTML = "";
    for (const m of moods) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "palette-option";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(m.id === selectedMoodId));

      const swatches = document.createElement("span");
      swatches.className = "palette-swatches";
      for (const hex of m.swatches) {
        const dot = document.createElement("span");
        dot.className = "palette-dot";
        dot.style.background = hex;
        swatches.appendChild(dot);
      }

      const nameEl = document.createElement("span");
      nameEl.className = "palette-name";
      nameEl.textContent = m.name;

      btn.appendChild(swatches);
      btn.appendChild(nameEl);
      btn.addEventListener("click", () => {
        selectedMoodId = m.id;
        renderMoodGrid();
      });
      moodGrid.appendChild(btn);
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      shareLinkOutput.select();
      return document.execCommand("copy");
    }
  }

  function applyConfig(newCfg, fullUrl) {
    cfg = newCfg;
    selectedMoodId = cfg.mood.id;
    document.body.style.setProperty("--accent", cfg.mood.accent);
    document.body.style.setProperty("--bf-accent", cfg.mood.butterfly_accent);

    heroEyebrowText.textContent = `Bó hoa vẽ bởi tên ${cfg.name}`;
    heroRecipient.textContent = cfg.recipient;
    heroSubtitle.textContent = cfg.subtitle;
    btnZoomLabel.textContent = isMacroZoom ? "Thu nhỏ" : "Soi chữ";
    letterCrestChar.textContent = (cfg.name || "T").trim().charAt(0).toUpperCase();
    letterHeading.textContent = cfg.recipient;
    letterBody.textContent = cfg.letter;
    letterSignature.textContent = cfg.signature;
    letterNameTag.textContent = `Dệt từ hàng vạn nét chữ "${cfg.name}"`;
    document.title = `${cfg.recipient} · Bó hoa kết từ tên ${cfg.name}`;
    shareLinkOutput.value = fullUrl;

    uploadWordTexture(cfg.name);
    buildStartSec = performance.now() * 0.001;
  }

  btnStudio.addEventListener("click", () => {
    inputName.value = cfg.name;
    inputRecipient.value = cfg.recipient;
    inputSignature.value = cfg.signature;
    inputSubtitle.value = cfg.subtitle;
    inputLetter.value = cfg.letter;
    selectedMoodId = cfg.mood.id;
    renderMoodGrid();
    if (!studioDialog.open) studioDialog.showModal();
  });

  btnCopyShare.addEventListener("click", async () => {
    const ok = await copyText(shareLinkOutput.value);
    showToast(ok ? "Đã sao chép link gửi người yêu!" : "Hãy chọn và sao chép link phía trên");
  });

  studioForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const payload = {
      name: inputName.value.trim() || "Thư",
      recipient: inputRecipient.value.trim(),
      signature: inputSignature.value.trim(),
      subtitle: inputSubtitle.value.trim(),
      letter: inputLetter.value.trim(),
      mood: selectedMoodId,
    };

    if (STATIC_MODE) {
      const updatedCfg = {
        ...cfg,
        name: payload.name,
        recipient: payload.recipient || cfg.recipient,
        signature: payload.signature || `Vẽ bởi tên ${payload.name}`,
        subtitle: payload.subtitle || cfg.subtitle,
        letter: payload.letter || cfg.letter,
        mood: moodMap[payload.mood] || cfg.mood,
      };
      const fullUrl = encodeStaticGiftUrl(payload);
      applyConfig(updatedCfg, fullUrl);
      window.history.replaceState({}, "", fullUrl);
      await copyText(fullUrl);
      studioDialog.close();
      showToast("Đã cập nhật bó hoa & sao chép link 24/7 gửi người yêu!");
      return;
    }

    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("share failed");
      const data = await res.json();
      applyConfig(data.config, data.full_url);
      window.history.replaceState({}, "", data.path);
      await copyText(data.full_url);
      studioDialog.close();
      showToast("Đã cập nhật bó hoa & sao chép link tặng!");
    } catch {
      showToast("Không thể cập nhật bó hoa, hãy thử lại.");
    }
  });

  // --- Boot ---
  async function boot() {
    resize();
    cam.zoom = getBaseZoom();
    cam.targetZoom = cam.zoom;
    cam.panY = getBasePanY();
    cam.targetPanY = cam.panY;
    window.addEventListener("resize", resize);

    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 900)),
      ]);
    }
    uploadWordTexture(cfg.name);

    if (STATIC_MODE) {
      applyConfig(cfg, window.location.href);
    }

    const particlesUrl = STATIC_MODE ? "./particles.bin" : "/api/particles.bin";
    const butterflyUrl = STATIC_MODE ? "./butterfly.bin" : "/api/butterfly.bin";

    const [bqRes, bfRes] = await Promise.all([
      fetch(particlesUrl),
      fetch(butterflyUrl),
    ]);
    const [bqArr, bfArr] = await Promise.all([
      bqRes.arrayBuffer(),
      bfRes.arrayBuffer(),
    ]);

    const bqData = unpackBinaryParticles(bqArr);
    const bfData = unpackBinaryParticles(bfArr);
    bouquetCount = bqData.count;
    butterflyCount = bfData.count;

    uploadGeometry(bouquetBuf, bqData);
    uploadGeometry(butterflyBuf, bfData);

    buildStartSec = performance.now() * 0.001;
    requestAnimationFrame(renderFrame);
  }

  boot();
})();
