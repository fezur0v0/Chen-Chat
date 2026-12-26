// Liquid Glass WebGL2 3D optical lens engine for Chenxin chat bubbles & cards.
// Faithfully adapts the 3D dome height field, thick-glass inner bevel shading,
// studio rim + Fresnel + bottom caustic, optical luminance press glow, two-layer
// elevated drop shadow, and damped spring/gel-pull physics from
// bilalgursen/liquid-glass (MIT — https://github.com/bilalgursen/liquid-glass).
// Decoupled from Appearance frosted opacity/blur; uses one shared WebGL2 context
// and cached wallpaper texture so mobile scrolling stays fast and battery-friendly.

import { createLiquidControls } from './controls.js';
import { createGiftCrystal } from './crystal.js';

// ============================================================================
// 液态玻璃手动调参区（改完保存，浏览器刷新即生效；无需改其他任何文件）
// ============================================================================
const TUNING = {
  light: {
    baseGlow: 0.34,     // 平时常态整体提亮（越大越亮，建议 0.15 ~ 0.70）
    veil: 0.09,         // 表面柔白底纱（越小越透，建议 0.03 ~ 0.16）
    topRefl: 0.20,      // 上半部分立体压暗（越小越亮，越大越有 3D 穹顶感）
    topBase: 0.014,     // 基础立体压暗
    inner: 0.085,       // 内壁厚玻璃暗边（越小越清透，越大边越厚）
    rim: 0.66,          // 环绕边缘高光强度
    fresnel: 0.034,     // 边缘光泽过渡
    caustic: 0.13,      // 下边缘暖亮焦散光带
    bezelShine: 0.38,   // 左上 / 右下细亮边
    shadow: 0.105,      // 底部悬浮阴影深浅
  },
  dark: {
    baseGlow: 0.16,     // 夜间常态提亮（越大越亮，建议 0.05 ~ 0.40）
    veil: 0.12,         // 夜间深底通透度（越小越透，越大字越稳）
    topRefl: 0.18,      // 夜间立体压暗
    topBase: 0.012,     // 夜间基础压暗
    inner: 0.098,       // 夜间内壁厚边
    rim: 0.52,          // 夜间边缘高光
    fresnel: 0.046,     // 夜间边缘光泽
    caustic: 0.09,      // 夜间下边缘聚光
    bezelShine: 0.30,   // 夜间左上 / 右下细亮边
    shadow: 0.17,       // 夜间悬浮阴影
  },
  press: {
    glow: 0.48,         // 点击按住时额外的水光亮度（改 0 则点击不变亮）
    gleam: 0.12,        // 点击按住时指尖白光（改 0 则无指尖白光）
  },
};

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

const FRAG = `#version 300 es
precision highp float;

uniform vec2 uSize;           // canvas physical pixel size
uniform vec2 uViewportSize;   // shell size in CSS px for shared backdrop UV
uniform vec2 uOriginPx;       // lens canvas top-left in shell CSS px
uniform float uUnit;          // physical px per design unit (unit * dpr)
uniform float uDpr;           // device pixel ratio
uniform float uCssPx;         // 1 / unit (design units per CSS px)
uniform float uDevicePx;      // 1 / (unit * dpr)
uniform vec2 uCenter;         // body center in design units
uniform vec2 uHalf;           // body half-width, half-height in design units
uniform vec4 uCorners;        // tl, tr, br, bl radii in design units
uniform vec4 uFieldCorners;   // softened corner radii (at least band) for crease-free bend
uniform float uTicketPart;    // 0 rectangle, 1 body, 2 stub
uniform float uBevel;         // dome bevel width in design units
uniform float uBand;          // bend field band width in design units (0 on pills)
uniform float uDark;          // 0 light, 1 dark
uniform vec3 uTint;           // subtle crystal tint color
uniform float uTintAmount;    // 0 peer, ~0.09 user, ~0.16 redpacket
uniform float uRefract;       // edge refraction in design units
uniform float uMag;           // center optical dome magnification
uniform float uDisp;          // chromatic color split
uniform float uBlurCenter;    // center mip blur (0.15 crisp)
uniform float uBlurEdge;      // rim mip blur (2.0 silky optical bevel)
uniform float uBlurShift;     // screen-density mip shift
uniform float uRim;           // studio rim light intensity
uniform float uFresnel;       // grazing Fresnel intensity
uniform float uInner;         // thick-glass inner bevel shading
uniform float uTopRefl;       // top studio dome shading
uniform float uTopBase;       // base dome shading
uniform float uCaustic;       // warm bottom caustic pool
uniform float uBezelShine;    // iOS crisp edge gleam on upper-left / lower-right
uniform float uBaseGlow;      // baseline optical crystal brightness lift
uniform float uVeil;          // surface veil mix (from TUNING)
uniform vec2 uLightDir;       // cursor/scroll-aimed light direction
uniform float uLightMix;      // how much rim light leans toward uLightDir
uniform float uShadow;        // drop shadow strength
uniform float uShadowSoft;    // drop shadow softness in design units
uniform float uShadowOffset;  // drop shadow vertical offset in design units
uniform vec4 uGlow;           // press optical glow: xy (design units), radius, amount
uniform vec4 uPointerLight;   // press surface gleam: xy (design units), radius, amount
uniform sampler2D uBack;      // shared full-shell wallpaper texture

out vec4 outColor;

float dim(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }
vec3 dim(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(1.0 / 2.2)); }

float roundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float bodyRect(vec2 p, vec4 r) {
  return roundRect(p, uHalf, p.x < 0.0 ? (p.y < 0.0 ? r.x : r.w) : (p.y < 0.0 ? r.y : r.z));
}

float ticketShape(vec2 p, float dist) {
  float part = uTicketPart;
  if (part < 0.5) return dist;
  // Each piece has quarter-circle cutouts at the joint. The stub's free
  // edge has five round perforations; all cut edges use the same optics.
  float seam = part < 1.5 ? uHalf.x : -uHalf.x;
  // CSS cuts the same eight slots in both faces. A full bevel on
  // both touching edges would overpower the transparent perforations.
  if (p.x * seam > 0.0) {
    dist = abs(p.y) - uHalf.y;
  }
  float notch = 8.0 * uCssPx;
  dist = max(dist, notch - length(p - vec2(seam, -uHalf.y)));
  dist = max(dist, notch - length(p - vec2(seam, uHalf.y)));
  if (part > 1.5) {
    for (int i = 0; i < 5; ++i) {
      float y = (-0.76 + 0.38 * float(i)) * uHalf.y;
      dist = max(dist, 4.0 * uCssPx - length(p - vec2(uHalf.x, y)));
    }
  }
  return dist;
}

float shape(vec2 p) { return ticketShape(p, bodyRect(p, uCorners)); }
float field(vec2 p) { return ticketShape(p, bodyRect(p, uFieldCorners)); }

// Smooth dome height profile from bilalgursen/liquid-glass (engine.ts).
float height(vec2 p, float bevel) {
  float t = pow(clamp(-shape(p) / bevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t));
}

// Convert design-unit point on this canvas -> shared full-shell wallpaper UV.
vec2 toUv(vec2 d) {
  vec2 cssInCanvas = d * (uUnit / uDpr);
  vec2 shellCss = uOriginPx + cssInCanvas;
  vec2 uv = shellCss / max(uViewportSize, vec2(1.0));
  return clamp(vec2(uv.x, 1.0 - uv.y), vec2(0.001), vec2(0.999));
}

vec3 backdrop(vec2 st, float lod) {
  return textureLod(uBack, st, max(lod, 0.0)).rgb;
}

// Sharp optical bend with delicate RGB chromatic dispersion.
vec3 bent(vec2 p, vec2 bend, float split, float lod) {
  return vec3(
    backdrop(toUv(p + bend * (1.0 + split)), lod).r,
    backdrop(toUv(p + bend), lod).g,
    backdrop(toUv(p + bend * (1.0 - split)), lod).b
  );
}

void main() {
  // gl_FragCoord origin is bottom-left; convert to top-left physical px, then design units.
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 local = px / uUnit - uCenter;
  float dist = shape(local);
  float ny = local.y / max(uHalf.y, 1.0);
  float nx = local.x / max(uHalf.x, 1.0);

  // Two-layer elevated floating drop shadow (near + far), smoothly faded well inside canvas pad.
  float vFade = smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08;
  float outside = smoothstep(-4.0, 14.0, dist);
  float near = 1.0 - smoothstep(-6.0, uShadowSoft, shape(local - vec2(0.0, uShadowOffset)));
  float far = 1.0 - smoothstep(-10.0, uShadowSoft * 1.5, shape(local - vec2(0.0, uShadowOffset * 1.6)));
  float border = min(min(px.x, px.y), min(uSize.x - px.x, uSize.y - px.y));
  float sh = clamp((near + far) * uShadow * vFade * outside, 0.0, 0.85) * smoothstep(0.0, 16.0 * uDpr, border);
  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));

  float aa = max(fwidth(dist), uDevicePx * 0.75);
  float mask = 1.0 - smoothstep(-aa, aa, dist);
  if (mask <= 0.001) {
    outColor = outsideCol;
    return;
  }

  // 1. 3D dome surface normal & bevel edge factor.
  float e = 1.25;
  float h = height(local, uBevel);
  vec2 grad = vec2(height(local + vec2(e, 0.0), uBevel) - h, height(local + vec2(0.0, e), uBevel) - h) / e;
  vec3 normal = normalize(vec3(-grad * 42.0, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, uBevel * 0.35, -dist);
  vec2 dir = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);

  // 2. Clean dome magnification + silky curved-rim refraction (zero wavy wobble!).
  float bendEdge = edge;
  vec2 bendDir = dir;
  if (uBand > 0.0) {
    float fd = field(local);
    bendDir = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
    bendEdge = 1.0 - smoothstep(0.0, uBand, -fd);
  }
  vec2 magnified = local / (uMag * h + 1.0);
  vec2 bend = -bendDir * uRefract * pow(bendEdge, 1.6);
  float split = uDisp * 0.35;
  float lod = max(mix(uBlurCenter, uBlurEdge, pow(bendEdge, 1.3)) + uBlurShift, 0.0);
  vec3 glass = bent(uCenter + magnified, bend, split, lod);

  // Lively crystal vibrancy through clear optical glass.
  float luma = dot(glass, vec3(0.2126, 0.7152, 0.0722));
  glass = max(mix(vec3(luma), glass, 1.20), 0.0);

  // Pure neutral crystal veil (decoupled from accent color).
  if (uDark > 0.5) {
    glass = mix(glass, vec3(0.06, 0.08, 0.12), uVeil);
  } else {
    glass = mix(glass, vec3(1.0), uVeil);
  }
  if (uTintAmount > 0.001) {
    glass = mix(glass, uTint, uTintAmount * mix(0.65, 1.0, h));
  }

  // 3. Top studio dome reflection (creates plump convex 3D curvature even on flat backgrounds).
  float top = (1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * uTopRefl * 0.6 + uTopBase;
  glass *= dim(1.0 - vec3(1.0, 1.0, 0.72) * top);

  // 4. Thick-glass inner bevel shading (innerBand + deepBand + concentric ring — real glass volume!).
  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float innerBand = smoothstep(uBevel * -0.19, uBevel * -0.024, dist);
  glass *= dim(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * uInner * 2.2);
  float deepBand = smoothstep(uBevel * -0.73, uBevel * -0.13, dist);
  glass *= dim(1.0 - deepBand * left * uInner * 2.0);
  float hx = (dist + uBevel * 0.45) / (uBevel * 0.26);
  float ring = exp(-hx * hx);
  glass *= dim(1.0 - ring * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * uInner * 1.5);

  // 5. Studio rim light + Fresnel (leans subtly toward cursor / scroll movement).
  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(uDevicePx * 1.1, 1.0);
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float fall = exp(-(local.y / 30.0) * (local.y / 30.0));
  float studio = right * right * fall * 0.9 + down * down * 0.25 + left * left * 0.55;
  float lightCos = dot(dir, uLightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float aimed = facing * facing * 0.9 + away * away * 0.55;
  float lean = uLightMix * 0.45;
  float rimDir = mix(studio, aimed, lean);
  float front = mix(right, facing, lean);
  vec3 rimCol = mix(vec3(1.0), mix(vec3(1.0), uTint, 0.22), step(0.02, uTintAmount));
  glass += rimCol * (rimLine * rimDir * uRim + fresnel * front * uFresnel);

  // 6. Baseline crystal luminescence + interactive press optical glow & fingertip gleam.
  float totalGlow = uBaseGlow;
  if (uGlow.w > 0.002) {
    vec2 gd = (local - uGlow.xy) / max(uGlow.z, 1.0);
    totalGlow += uGlow.w * exp(-dot(gd, gd));
  }
  if (totalGlow > 0.002) {
    float glassL = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
    glass *= pow(glassL, 1.0 / (1.0 + totalGlow)) / glassL;
  }
  if (uPointerLight.w > 0.002) {
    float white = uPointerLight.w * max(1.0 - length(local - uPointerLight.xy) / max(uPointerLight.z, 1e-3), 0.0);
    if (white > 0.0) glass = mix(glass, vec3(1.0), min(white, 0.32));
  }

  // 7. Warm focused caustic pool inside the lower curved glass lip.
  glass += vec3(1.0, 0.94, 0.88) * smoothstep(0.68, 0.98, depth) * down * uCaustic;

  // 8. Crisp iOS bezel edge gleam on upper-left & opposing lower-right curves (zero dead 360° stroke).
  if (uBezelShine > 0.0) {
    float toLight = abs(dir.x + dir.y);
    float along = max(-dist, 0.0) / (1.35 * uCssPx * sqrt(max(1.0, toLight)));
    if (along < 1.0) {
      glass = mix(glass, vec3(1.0), uBezelShine * pow(min(1.0, toLight), 1.5) * (1.0 - pow(along, 1.5)));
    }
  }

  outColor = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask);
}
`;

const SURFACE_SELECTOR = [
  '.message.user > .bubble:not(.voice-only)',
  '.live-stack > .bubble:not(.live-image)',
  '.message.user > .bubble.voice-only > .voice-message',
  '.message.assistant > .bubble.voice-only > .voice-message',
  '.live-stack > .live-transfer',
  '.live-stack > .live-gift',
  '.live-stack > .live-share-card',
  '.live-stack > .ticket-card .ticket-face',
  '.composer-wrap > .composer',
].join(',');

const OVERLAY_SELECTOR = 'dialog.message-dialog[open]:not(.editing), dialog.gift-dialog[open] .gift-detail-panel, dialog.ticket-dialog[open] .ticket-face, .chat-view > .spark-tray, #notice.visible, .gallery-app .gallery-capsule, .lg-thumb-lens';

// Official bilalgursen/liquid-glass spring presets (omega, zeta).
const SPRING_PRESS = { omega: 16, zeta: 0.6 };
const SPRING_PULL = { omega: 24, zeta: 0.58 };
const SPRING_HOVER_X = { omega: 17, zeta: 0.42 };
const SPRING_HOVER_Y = { omega: 12, zeta: 0.34 };

function stepSpring(s, goal, { omega, zeta }, dt) {
  const f = -omega * omega * (s.x - goal) - 2 * zeta * omega * s.v;
  s.v += f * dt;
  s.x += s.v * dt;
  if (Math.abs(goal - s.x) < 0.0015 && Math.abs(s.v) < 0.004) {
    s.x = goal;
    s.v = 0;
    return false;
  }
  return true;
}

function rubberBand(d, limit) {
  const s = Math.sign(d), a = Math.abs(d);
  return s * (limit * a) / (limit + a * 0.55);
}

function parseColor(css, fallback = [0.48, 0.53, 0.60]) {
  const m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(css || '');
  if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
  const hex = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec((css || '').trim());
  if (hex) return [parseInt(hex[1], 16) / 255, parseInt(hex[2], 16) / 255, parseInt(hex[3], 16) / 255];
  return fallback;
}

function cornerRadii(style, w, h) {
  const cap = Math.min(w, h) / 2;
  const read = prop => Math.min(cap, Math.max(0, parseFloat(style[prop]) || 0));
  return [
    read('borderTopLeftRadius'),
    read('borderTopRightRadius'),
    read('borderBottomRightRadius'),
    read('borderBottomLeftRadius'),
  ];
}

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('LiquidGlass shader error: ' + log);
  }
  return sh;
}

class LiquidGlassEngine {
  constructor() {
    this.active = false;
    this.root = null;
    this.scroller = null;
    this.glCanvas = null;
    this.gl = null;
    this.giftCrystal = null;
    this.program = null;
    this.uniforms = {};
    this.backTex = null;
    this.backCanvas = null;
    this.backKey = '';
    this.surfaces = new Map();
    this.visible = new Set();
    this.raf = 0;
    this.lastTime = 0;
    this.io = null;
    this.ro = null;
    this.mo = null;
    this.imgToken = 0;
    this.shellRect = { left: 0, top: 0, width: 390, height: 844 };

    this.pointerX = 0.25;
    this.pointerY = -0.35;
    this.lightMix = 0;
    this.lightMixTarget = 0;
    this.pressed = null;
    this.hovered = null;
    this.controls = createLiquidControls({
      onLensChange: () => {
        if (this.active && this.root) this.sync(this.root);
      },
    });

    this._onScroll = () => this.requestDraw(true);
    this._onResize = () => { this.backKey = ''; this.requestDraw(true); };
    this._onPointerDown = e => this.handlePointerDown(e);
    this._onPointerMove = e => this.handlePointerMove(e);
    this._onPointerUp = () => this.handlePointerUp();
    this._onPointerLeave = () => {
      this.lightMixTarget = 0;
      if (this.hovered) { this.hovered.hoverTarget = 0; this.hovered = null; }
      this.requestDraw();
    };
    this._onOrientation = e => this.handleOrientation(e);
    this._onUiSync = () => {
      if (this.active && this.root) this.sync(this.root);
    };
  }

  initGL() {
    if (this.gl) return true;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2', {
        alpha: true, antialias: false, depth: true, stencil: false,
        premultipliedAlpha: true, preserveDrawingBuffer: false,
      });
      if (!gl) return false;
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      const names = [
        'uSize', 'uViewportSize', 'uOriginPx', 'uUnit', 'uDpr', 'uCssPx', 'uDevicePx',
        'uCenter', 'uHalf', 'uCorners', 'uFieldCorners', 'uTicketPart', 'uBevel', 'uBand',
        'uDark', 'uTint', 'uTintAmount',
        'uRefract', 'uMag', 'uDisp', 'uBlurCenter', 'uBlurEdge', 'uBlurShift',
        'uRim', 'uFresnel', 'uInner', 'uTopRefl', 'uTopBase', 'uCaustic', 'uBezelShine', 'uBaseGlow', 'uVeil',
        'uLightDir', 'uLightMix',
        'uShadow', 'uShadowSoft', 'uShadowOffset',
        'uGlow', 'uPointerLight', 'uBack',
      ];
      this.uniforms = Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)]));
      this.glCanvas = canvas;
      this.gl = gl;
      this.program = prog;
      this.backTex = tex;
      this.backCanvas = document.createElement('canvas');
      canvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        this.releaseGL();
        this.markFallback();
      });
      return true;
    } catch {
      return false;
    }
  }

  releaseGL() {
    if (this.gl) {
      try { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
    }
    this.gl = null;
    this.giftCrystal = null;
    this.glCanvas = null;
    this.program = null;
    this.backTex = null;
    this.backKey = '';
  }

  markFallback() {
    for (const [el, entry] of this.surfaces) {
      el.removeAttribute('data-lg-ready');
      entry.motionHost.style.removeProperty('--lg-tx');
      entry.motionHost.style.removeProperty('--lg-ty');
      entry.motionHost.style.removeProperty('--lg-sx');
      entry.motionHost.style.removeProperty('--lg-sy');
      entry.canvas?.remove();
      el.querySelector('.gift-envelope-seal')?.removeAttribute('data-crystal-ready');
    }
    this.surfaces.clear();
    this.visible.clear();
  }

  sync(appRoot) {
    if (!this.active) window.addEventListener('chenxin:ui-sync', this._onUiSync);
    this.active = true;
    this.root = appRoot;
    this.controls.attach(appRoot);

    const chatView = appRoot?.querySelector('.chat-view') || null;
    const messages = chatView?.querySelector('#messages') || null;
    const overlays = [...document.querySelectorAll(OVERLAY_SELECTOR)];
    const chatSurfaces = chatView ? [...chatView.querySelectorAll(SURFACE_SELECTOR)] : [];

    if (!chatSurfaces.length && !overlays.length) {
      this.detachChat();
      return;
    }
    if (!this.initGL()) return;

    if (this.chatEl !== chatView || this.scroller !== messages) {
      this.detachListeners();
      this.chatEl = chatView;
      this.scroller = messages;
      messages?.addEventListener('scroll', this._onScroll, { passive: true });
      const pointerHost = chatView || appRoot;
      this.pointerHost = pointerHost;
      pointerHost?.addEventListener('pointerdown', this._onPointerDown, { passive: true });
      pointerHost?.addEventListener('pointermove', this._onPointerMove, { passive: true });
      pointerHost?.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
      window.addEventListener('pointerup', this._onPointerUp, { passive: true });
      window.addEventListener('pointercancel', this._onPointerUp, { passive: true });
      window.addEventListener('resize', this._onResize, { passive: true });
      if (typeof window.DeviceOrientationEvent !== 'undefined') {
        window.addEventListener('deviceorientation', this._onOrientation, { passive: true });
      }

      if (chatView && typeof IntersectionObserver !== 'undefined') {
        this.io = new IntersectionObserver(entries => {
          let changed = false;
          for (const e of entries) {
            if (e.isIntersecting) { this.visible.add(e.target); changed = true; }
            else if (!this.surfaces.get(e.target)?.pinned) this.visible.delete(e.target);
          }
          if (changed) this.requestDraw(true);
        }, { root: chatView, rootMargin: '140px 0px' });
      }
      if (typeof ResizeObserver !== 'undefined') {
        this.ro = new ResizeObserver(() => this.requestDraw(true));
        if (chatView) this.ro.observe(chatView);
      }
      if (!this.mo && typeof MutationObserver !== 'undefined') {
        this.mo = new MutationObserver(() => { this.backKey = ''; this.requestDraw(true); });
        this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-wallpaper', 'style'] });
      }
    }

    const found = new Set([...chatSurfaces, ...overlays]);
    for (const [el, entry] of this.surfaces) {
      if (!found.has(el) || !el.isConnected) {
        this.io?.unobserve(el);
        this.ro?.unobserve(el);
        this.visible.delete(el);
        entry.canvas.remove();
        el.querySelector('.gift-envelope-seal')?.removeAttribute('data-crystal-ready');
        el.removeAttribute('data-lg-ready');
        entry.motionHost.style.removeProperty('--lg-tx');
        entry.motionHost.style.removeProperty('--lg-ty');
        entry.motionHost.style.removeProperty('--lg-sx');
        entry.motionHost.style.removeProperty('--lg-sy');
        this.surfaces.delete(el);
      }
    }
    for (const el of found) {
      if (this.surfaces.has(el)) continue;
      const clipped = el.matches('.live-transfer,.live-redpacket,.live-gift,.live-share-card,.ticket-face,.gift-detail-panel,.spark-tray');
      const isStatic = el.matches('.composer, dialog.message-dialog, .gift-detail-panel, dialog.ticket-dialog .ticket-face, .spark-tray, #notice, .gallery-capsule, .lg-thumb-lens');
      const canvas = document.createElement('canvas');
      canvas.className = 'lg-lens-canvas' + (clipped ? ' is-flush' : '');
      canvas.setAttribute('aria-hidden', 'true');
      el.prepend(canvas);
      const entry = {
        el,
        canvas,
        // One spring drives both lenses. The detachable stub keeps its own rotation.
        motionHost: el.matches('.ticket-card > .ticket-main') ? el.parentElement : el,
        ctx: canvas.getContext('2d'),
        clipped,
        pinned: isStatic,
        noSwell: isStatic || el.matches('.incoming-call,.ticket-stub'),
        pad: clipped ? 0 : 26,
        ready: false,
        lastSig: '',
        settleUntil: el.matches('dialog.ticket-dialog .ticket-face') ? performance.now() + 500 : el.matches('.spark-tray, dialog.message-dialog, .gift-detail-panel, #notice') ? performance.now() + 380 : 0,
        press: { x: 0, v: 0 },
        pressTarget: 0,
        hoverX: { x: 0, v: 0 },
        hoverY: { x: 0, v: 0 },
        hoverTarget: 0,
        pullX: { x: 0, v: 0 },
        pullY: { x: 0, v: 0 },
        pullGoalX: 0,
        pullGoalY: 0,
        downClientX: 0,
        downClientY: 0,
        glow: 0,
        glowTarget: 0,
        glowX: 0,
        glowY: 0,
      };
      this.surfaces.set(el, entry);
      this.visible.add(el);
      if (!isStatic && this.io) this.io.observe(el);
      this.ro?.observe(el);
    }

    this.ensureBackdrop();
    this.requestDraw(true);
  }

  detachListeners() {
    this.scroller?.removeEventListener('scroll', this._onScroll);
    this.pointerHost?.removeEventListener('pointerdown', this._onPointerDown);
    this.pointerHost?.removeEventListener('pointermove', this._onPointerMove);
    this.pointerHost?.removeEventListener('pointerleave', this._onPointerLeave);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('deviceorientation', this._onOrientation);
    this.io?.disconnect(); this.io = null;
    this.ro?.disconnect(); this.ro = null;
    this.scroller = null;
    this.chatEl = null;
    this.pointerHost = null;
  }

  detachChat() {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    this.detachListeners();
    this.pressed = null;
    this.hovered = null;
    this.markFallback();
  }

  destroy() {
    this.active = false;
    window.removeEventListener('chenxin:ui-sync', this._onUiSync);
    this.controls.detach();
    this.detachChat();
    this.mo?.disconnect(); this.mo = null;
    this.releaseGL();
  }

  handleOrientation(e) {
    if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
    const nx = Math.max(-1, Math.min(1, e.gamma / 35));
    const ny = Math.max(-1, Math.min(1, (e.beta - 45) / 45));
    const len = Math.hypot(nx, ny);
    if (len > 0.08) {
      this.pointerX = nx / len;
      this.pointerY = ny / len;
      this.lightMixTarget = Math.min(0.85, len);
      this.requestDraw();
    }
  }

  pointerSurface(target) {
    const card = target?.closest?.('.ticket-card');
    return card ? card.querySelector('.ticket-main') : target?.closest?.(SURFACE_SELECTOR);
  }

  handlePointerDown(e) {
    const el = this.pointerSurface(e.target);
    if (!el || !this.surfaces.has(el)) return;
    const entry = this.surfaces.get(el);
    if (entry.noSwell) {
      this.updatePointerLight(e);
      this.requestDraw();
      return;
    }
    const rect = el.getBoundingClientRect();
    entry.downClientX = e.clientX;
    entry.downClientY = e.clientY;
    entry.glowX = e.clientX - (rect.left + rect.width / 2);
    entry.glowY = e.clientY - (rect.top + rect.height / 2);
    entry.glowTarget = 1;
    entry.pressTarget = 1;
    if (entry.motionHost !== el) entry.press.v = 9;
    entry.hoverTarget = 1;
    entry.pullGoalX = 0;
    entry.pullGoalY = 0;
    this.pressed = entry;
    this.updatePointerLight(e);
    this.requestDraw();
  }

  handlePointerMove(e) {
    this.updatePointerLight(e);
    const overEl = this.pointerSurface(e.target);
    const rawEntry = overEl && this.surfaces.has(overEl) ? this.surfaces.get(overEl) : null;
    const overEntry = rawEntry && !rawEntry.noSwell ? rawEntry : null;
    if (overEntry !== this.hovered) {
      if (this.hovered && this.hovered !== this.pressed) this.hovered.hoverTarget = 0;
      this.hovered = overEntry;
      if (this.hovered) this.hovered.hoverTarget = 1;
    }
    if (this.pressed) {
      const entry = this.pressed;
      const rect = entry.el.getBoundingClientRect();
      entry.glowX = e.clientX - (rect.left + rect.width / 2);
      entry.glowY = e.clientY - (rect.top + rect.height / 2);
      // Gentle rubber-band gel pull when dragging slightly while pressed (clamped so scrolling still wins).
      const dx = e.clientX - entry.downClientX;
      const dy = e.clientY - entry.downClientY;
      entry.pullGoalX = rubberBand(dx, 6.5);
      entry.pullGoalY = rubberBand(dy, 4.5);
    }
    this.requestDraw();
  }

  updatePointerLight(e) {
    const w = Math.max(1, this.shellRect.width);
    const h = Math.max(1, this.shellRect.height);
    const nx = ((e.clientX - this.shellRect.left) / w) * 2 - 1;
    const ny = ((e.clientY - this.shellRect.top) / h) * 2 - 1;
    const len = Math.hypot(nx, ny) || 1;
    this.pointerX = nx / len;
    this.pointerY = ny / len;
    this.lightMixTarget = 1;
  }

  handlePointerUp() {
    if (!this.pressed) return;
    this.pressed.glowTarget = 0;
    this.pressed.pressTarget = 0;
    if (this.pressed !== this.hovered) this.pressed.hoverTarget = 0;
    this.pressed.pullGoalX = 0;
    this.pressed.pullGoalY = 0;
    this.pressed = null;
    this.requestDraw();
  }

  ensureBackdrop() {
    if (!this.gl) return;
    const shell = this.root?.querySelector(':scope > .shell') || document.documentElement;
    const rect = shell.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.shellRect = { left: rect.left, top: rect.top, width: w, height: h };

    const cs = getComputedStyle(document.documentElement);
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const wallVar = cs.getPropertyValue('--wall-image').trim();
    const bg = cs.getPropertyValue('--bg').trim() || (theme === 'dark' ? '#0e1015' : '#eceef3');
    const solid = cs.getPropertyValue('--solid').trim() || (theme === 'dark' ? '#171a21' : '#f7f8fb');
    const tintStr = cs.getPropertyValue('--tint').trim() || '122 135 154';
    const key = `${w}x${h}|${theme}|${bg}|${solid}|${tintStr}|${wallVar.length}|${wallVar.slice(0, 64)}`;
    if (key === this.backKey) return;
    this.backKey = key;

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(2, Math.round(w * scale));
    const ch = Math.max(2, Math.round(h * scale));
    this.backCanvas.width = cw;
    this.backCanvas.height = ch;
    const ctx = this.backCanvas.getContext('2d');

    const paintBase = () => {
      const grad = ctx.createLinearGradient(0, 0, cw * 0.7, ch);
      grad.addColorStop(0, bg);
      grad.addColorStop(1, solid);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      const [tr, tg, tb] = tintStr.split(/[\s,]+/).map(Number);
      const r1 = ctx.createRadialGradient(cw * 0.08, ch * 0.24, 0, cw * 0.08, ch * 0.24, Math.max(cw, ch) * 0.65);
      r1.addColorStop(0, `rgba(${tr || 122}, ${tg || 135}, ${tb || 154}, ${theme === 'dark' ? 0.26 : 0.24})`);
      r1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = r1;
      ctx.fillRect(0, 0, cw, ch);

      const r2 = ctx.createRadialGradient(cw * 0.94, ch * 0.72, 0, cw * 0.94, ch * 0.72, Math.max(cw, ch) * 0.6);
      r2.addColorStop(0, `rgba(${tr || 122}, ${tg || 135}, ${tb || 154}, ${theme === 'dark' ? 0.20 : 0.18})`);
      r2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = r2;
      ctx.fillRect(0, 0, cw, ch);
    };

    const upload = () => {
      if (!this.gl || !this.backTex) return;
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.backTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.backCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const entry of this.surfaces.values()) entry.lastSig = '';
      this.requestDraw(true);
    };

    paintBase();
    upload();
    const urlMatch = /url\(["']?(data:image\/[^"')]+)["']?\)/i.exec(wallVar);
    if (urlMatch) {
      const token = ++this.imgToken;
      const img = new Image();
      img.onload = () => {
        if (!this.active || token !== this.imgToken) return;
        const iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
        const cover = Math.max(cw / iw, ch / ih);
        const dw = iw * cover, dh = ih * cover;
        const dx = (cw - dw) / 2, dy = (ch - dh) / 2;
        ctx.save();
        if (theme === 'dark') ctx.filter = 'brightness(0.56)';
        ctx.drawImage(img, dx, dy, dw, dh);
        ctx.restore();
        if (theme === 'dark') {
          ctx.fillStyle = 'rgba(10, 12, 18, 0.28)';
          ctx.fillRect(0, 0, cw, ch);
        }
        upload();
      };
      img.src = urlMatch[1];
    }
  }

  requestDraw(force = false) {
    if (!this.active || !this.gl) return;
    if (force) {
      for (const el of this.visible) {
        const entry = this.surfaces.get(el);
        if (entry) entry.lastSig = '';
      }
    }
    if (!this.raf) {
      this.lastTime = performance.now();
      this.raf = requestAnimationFrame(t => this.tick(t));
    }
  }

  tick(now) {
    this.raf = 0;
    if (!this.active || !this.gl) return;
    const dt = Math.min(0.05, Math.max(0.004, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.ensureBackdrop();

    const gl = this.gl;
    const u = this.uniforms;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cs = getComputedStyle(document.documentElement);
    const dark = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
    const accent = parseColor(cs.getPropertyValue('--accent'));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    let keepAnimating = false;
    if (reduced) {
      this.lightMix = 0;
    } else {
      const lmDiff = this.lightMixTarget - this.lightMix;
      this.lightMix += lmDiff * Math.min(1, dt * 8);
      if (Math.abs(lmDiff) > 0.005) keepAnimating = true;
      else this.lightMix = this.lightMixTarget;
    }

    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.backTex);
    gl.uniform1i(u.uBack, 0);
    gl.uniform2f(u.uViewportSize, this.shellRect.width, this.shellRect.height);
    gl.uniform1f(u.uDpr, dpr);
    gl.uniform1f(u.uDark, dark);
    gl.uniform2f(u.uLightDir, this.pointerX, this.pointerY);
    gl.uniform1f(u.uLightMix, this.lightMix);

    for (const el of this.visible) {
      const entry = this.surfaces.get(el);
      if (!entry || !el.isConnected) continue;

      if (now < entry.settleUntil) keepAnimating = true;

      if (reduced || entry.noSwell) {
        entry.glow = entry.noSwell ? 0 : entry.glowTarget;
        entry.press.x = entry.press.v = 0;
        entry.hoverX.x = entry.hoverX.v = 0;
        entry.hoverY.x = entry.hoverY.v = 0;
        entry.pullX.x = entry.pullX.v = 0;
        entry.pullY.x = entry.pullY.v = 0;
      } else {
        const gDiff = entry.glowTarget - entry.glow;
        entry.glow += gDiff * Math.min(1, dt * 15);
        if (Math.abs(gDiff) > 0.004) keepAnimating = true;
        else entry.glow = entry.glowTarget;

        if (stepSpring(entry.press, entry.pressTarget, SPRING_PRESS, dt)) keepAnimating = true;
        if (stepSpring(entry.hoverX, entry.hoverTarget, SPRING_HOVER_X, dt)) keepAnimating = true;
        if (stepSpring(entry.hoverY, entry.hoverTarget, SPRING_HOVER_Y, dt)) keepAnimating = true;
        if (stepSpring(entry.pullX, entry.pullGoalX, SPRING_PULL, dt)) keepAnimating = true;
        if (stepSpring(entry.pullY, entry.pullGoalY, SPRING_PULL, dt)) keepAnimating = true;

        const p = Math.max(-0.15, Math.min(1.25, entry.press.x));
        const hxWobble = entry.hoverX.x * 0.018;
        const hyWobble = entry.hoverY.x * 0.024;
        const tx = entry.pullX.x;
        const ty = entry.pullY.x;
        const ticket = entry.motionHost !== el;
        const stretchX = 1 + hxWobble + p * (ticket ? -0.038 : 0.028) + Math.abs(tx) * 0.006 - Math.abs(ty) * 0.003;
        const stretchY = 1 + hyWobble + p * (ticket ? -0.065 : 0.036) + Math.abs(ty) * 0.006 - Math.abs(tx) * 0.003;
        entry.motionHost.style.setProperty('--lg-tx', `${tx.toFixed(2)}px`);
        entry.motionHost.style.setProperty('--lg-ty', `${ty.toFixed(2)}px`);
        entry.motionHost.style.setProperty('--lg-sx', stretchX.toFixed(4));
        entry.motionHost.style.setProperty('--lg-sy', stretchY.toFixed(4));
      }

      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) continue;
      if (rect.bottom < this.shellRect.top - 160 || rect.top > this.shellRect.top + this.shellRect.height + 160) continue;

      const pad = entry.pad;
      const cwCss = rect.width + pad * 2;
      const chCss = rect.height + pad * 2;
      const cw = Math.max(2, Math.round(cwCss * dpr));
      const ch = Math.max(2, Math.round(chCss * dpr));
      const ox = rect.left - this.shellRect.left - pad;
      const oy = rect.top - this.shellRect.top - pad;

      // Pure colorless liquid glass for both sides (independent of app accent color).
      const tint = [1, 1, 1];
      const tintAmount = 0.0;
      const pc = Math.max(0, Math.min(1.2, entry.press.x));

      const sig = `${Math.round(ox * 2)},${Math.round(oy * 2)},${cw}x${ch},${dark},${tintAmount.toFixed(2)},${pc.toFixed(3)},${this.lightMix.toFixed(2)},${this.pointerX.toFixed(2)},${this.pointerY.toFixed(2)},${entry.glow.toFixed(2)},${Math.round(entry.glowX)},${Math.round(entry.glowY)}`;
      if (sig === entry.lastSig) continue;
      entry.lastSig = sig;

      if (this.glCanvas.width !== cw || this.glCanvas.height !== ch) {
        this.glCanvas.width = cw;
        this.glCanvas.height = ch;
      }
      if (entry.canvas.width !== cw || entry.canvas.height !== ch) {
        entry.canvas.width = cw;
        entry.canvas.height = ch;
      }

      // Design-unit scale matched to bilalgursen/liquid-glass (80-120 design-unit dome).
      const minSide = Math.min(rect.width, rect.height);
      const unit = Math.max(0.32, Math.min(0.56, minSide / 88));
      const hx = Math.max(rect.width / 2 / unit, 0.5);
      const hy = Math.max(rect.height / 2 / unit, 0.5);
      const cx = (cwCss / 2) / unit;
      const cy = (chCss / 2) / unit;

      const st = getComputedStyle(el);
      const rCss = cornerRadii(st, rect.width, rect.height);
      const r = rCss.map(v => Math.max(0, Math.min(v / unit, hx - 0.5, hy - 0.5)));
      const minCorner = Math.min(...r);
      const isPill = minCorner >= Math.min(hx, hy) * 0.85;
      const baseBevel = Math.min(54, Math.min(hx, hy) * 0.92);
      const bevel = Math.max(10, isPill ? baseBevel : Math.min(baseBevel, minCorner * 1.18));
      const band = isPill ? 0 : bevel * 0.36;
      const fieldCorner = c => Math.min(Math.max(c, band), Math.max(0, Math.min(hx, hy) - 0.5));

      const refract = 34 + pc * 10;
      const mag = 0.065 + pc * 0.055;
      const disp = 0.13 + pc * 0.05;
      const blurShift = Math.log2(Math.max((unit * dpr) / 2.27, 1e-3));
      const glowRadius = Math.max(hx, hy) * 1.15;

      gl.viewport(0, 0, cw, ch);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.uniform2f(u.uSize, cw, ch);
      gl.uniform2f(u.uOriginPx, ox, oy);
      gl.uniform1f(u.uUnit, unit * dpr);
      gl.uniform1f(u.uCssPx, 1 / unit);
      gl.uniform1f(u.uDevicePx, 1 / (unit * dpr));
      gl.uniform2f(u.uCenter, cx, cy);
      gl.uniform2f(u.uHalf, hx, hy);
      gl.uniform4f(u.uCorners, r[0], r[1], r[2], r[3]);
      gl.uniform4f(u.uFieldCorners, fieldCorner(r[0]), fieldCorner(r[1]), fieldCorner(r[2]), fieldCorner(r[3]));
      const ticketPart = el.matches('.ticket-main') ? 1 : el.matches('.ticket-stub') ? 2 : 0;
      gl.uniform1f(u.uTicketPart, ticketPart);
      gl.uniform1f(u.uBevel, bevel);
      gl.uniform1f(u.uBand, band);
      gl.uniform3f(u.uTint, tint[0], tint[1], tint[2]);
      gl.uniform1f(u.uTintAmount, tintAmount);

      gl.uniform1f(u.uRefract, refract);
      gl.uniform1f(u.uMag, mag);
      gl.uniform1f(u.uDisp, disp);
      gl.uniform1f(u.uBlurCenter, 0.12);
      gl.uniform1f(u.uBlurEdge, 2.05);
      gl.uniform1f(u.uBlurShift, blurShift);

      // Read balanced optical lighting from top-level TUNING config.
      const cfg = dark ? TUNING.dark : TUNING.light;
      gl.uniform1f(u.uRim, cfg.rim);
      gl.uniform1f(u.uFresnel, cfg.fresnel);
      gl.uniform1f(u.uInner, cfg.inner);
      gl.uniform1f(u.uTopRefl, cfg.topRefl);
      gl.uniform1f(u.uTopBase, cfg.topBase);
      gl.uniform1f(u.uCaustic, cfg.caustic);
      gl.uniform1f(u.uBezelShine, cfg.bezelShine);
      gl.uniform1f(u.uBaseGlow, cfg.baseGlow);
      gl.uniform1f(u.uVeil, cfg.veil);

      // Soft elevated 2-layer drop shadow (disabled inside clipped cards which use CSS shadow).
      gl.uniform1f(u.uShadow, entry.clipped ? 0 : cfg.shadow * (0.72 + pc * 0.28));
      gl.uniform1f(u.uShadowSoft, 28 * (0.78 + pc * 0.22));
      gl.uniform1f(u.uShadowOffset, 14 * (0.72 + pc * 0.28));

      gl.uniform4f(u.uGlow, entry.glowX / unit, entry.glowY / unit, glowRadius, entry.glow * TUNING.press.glow);
      gl.uniform4f(u.uPointerLight, entry.glowX / unit, entry.glowY / unit, glowRadius * 0.85, entry.glow * TUNING.press.gleam);

      gl.drawArrays(gl.TRIANGLES, 0, 3);

      entry.ctx.clearRect(0, 0, cw, ch);
      entry.ctx.drawImage(this.glCanvas, 0, 0);
      const seal = el.querySelector('.gift-envelope-seal');
      if (seal && !el.classList.contains('is-unwrapping') && this.giftCrystal !== false) {
        try {
          this.giftCrystal ??= createGiftCrystal(gl, compileShader);
          this.giftCrystal.draw({
            canvas: seal.querySelector('.gift-crystal-model'),
            seal,
            rect: seal.getBoundingClientRect(),
            shell: this.shellRect,
            dark, dpr,
            lightX: this.pointerX * this.lightMix,
            lightY: this.pointerY * this.lightMix,
          });
        } catch (error) {
          console.warn('Gift crystal rendering unavailable', error);
          this.giftCrystal = false;
          for (const gift of this.surfaces.keys()) {
            gift.querySelector('.gift-envelope-seal')?.removeAttribute('data-crystal-ready');
          }
        } finally {
          gl.useProgram(this.program);
        }
      }
      if (!entry.ready) {
        entry.ready = true;
        el.setAttribute('data-lg-ready', '');
      }
    }

    if (keepAnimating) {
      this.raf = requestAnimationFrame(t => this.tick(t));
    }
  }
}

let singleton = null;
export function syncLiquidGlass(appRoot) {
  if (!singleton) singleton = new LiquidGlassEngine();
  singleton.sync(appRoot);
}
export function destroyLiquidGlass() {
  singleton?.destroy();
  singleton = null;
}
