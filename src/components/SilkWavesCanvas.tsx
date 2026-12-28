import React, { useEffect, useRef } from 'react';

export type DinacoTheme = 'liquid' | 'eclipse' | 'glacier' | 'oled';

export interface ThemeMeta {
  id: DinacoTheme;
  name: string;
  desc: string;
  swatch: string;
  isWave: boolean;
  isLight: boolean;
}

export const THEME_CATALOG: ThemeMeta[] = [
  {
    id: 'liquid',
    name: 'Liquid Silk',
    desc: 'Мягкие шёлковые волны',
    swatch: 'linear-gradient(135deg, #04070e 0%, #0b2d52 48%, #22d3ee 82%, #bae6fd 100%)',
    isWave: true,
    isLight: false,
  },
  {
    id: 'eclipse',
    name: 'Solar Eclipse',
    desc: 'Спокойное сияние затмения',
    swatch: 'linear-gradient(135deg, #040307 0%, #3b0d14 48%, #f97316 80%, #fde68a 100%)',
    isWave: true,
    isLight: false,
  },
  {
    id: 'glacier',
    name: 'Glacier Pearl',
    desc: 'Светлые мягкие волны',
    swatch: 'linear-gradient(135deg, #e0f2fe 0%, #f4f8fc 52%, #7dd3fc 84%, #0284c7 100%)',
    isWave: true,
    isLight: true,
  },
  {
    id: 'oled',
    name: 'Pure OLED',
    desc: 'Чистый чёрный · 0% GPU',
    swatch: 'linear-gradient(135deg, #000000 0%, #0b0d12 72%, #38bdf8 100%)',
    isWave: false,
    isLight: false,
  },
];

const VS_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const COMMON_HEADER = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec2 uPointer;
  uniform float uVelocity;
  uniform float uScroll;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }
`;

// 1. LIQUID SILK — Broad sweeping silky waves + soft cyan contours + gentle cursor response
const FS_LIQUID = COMMON_HEADER + `
  float fbm2(vec2 p) {
    float v = 0.0;
    v += 0.65 * noise(p);
    v += 0.35 * noise(p * 1.9 + vec2(3.1, 1.7));
    return v;
  }
  void main() {
    vec2 uv = vUv;
    float aspect = uRes.x / max(1.0, uRes.y);
    vec2 p = (uv - 0.5) * vec2(aspect * 1.8, 1.8);
    p.y += uScroll * 0.0005;

    vec2 pUv = uPointer * 0.5 + 0.5;
    vec2 toPtr = (uv - pUv) * vec2(aspect, 1.0);
    float dPtr = length(toPtr);
    float vortex = exp(-dPtr * 2.8);
    p += toPtr * vortex * (0.20 + uVelocity * 0.45);

    float t = uTime * 0.22;
    float drift = fbm2(p * 0.7 + vec2(t * 0.35, -t * 0.25)) * 0.32;
    float w = sin(p.x * 1.05 + p.y * 0.55 + t + drift * 2.0) * 0.45
            + cos(p.y * 1.15 - p.x * 0.48 - t * 0.78 + drift * 1.4) * 0.35
            + sin((p.x - p.y) * 0.62 + t * 0.52) * 0.20;
    float h = clamp((w + 1.05) * 0.48 + vortex * 0.06, 0.0, 1.0);

    float ld = abs(fract(h * 5.2 - uTime * 0.08) - 0.5);
    float core = 1.0 - smoothstep(0.0, 0.028, ld);
    float halo = 1.0 - smoothstep(0.0, 0.14, ld);

    vec3 deep = vec3(0.012, 0.022, 0.048);
    vec3 mid  = vec3(0.024, 0.095, 0.195);
    vec3 high = vec3(0.052, 0.265, 0.440);
    vec3 col = mix(deep, mid, smoothstep(0.18, 0.70, h));
    col = mix(col, high, smoothstep(0.55, 0.98, h) * 0.55);

    vec3 lineCol = mix(vec3(0.14, 0.68, 0.92), vec3(0.56, 0.90, 1.0), smoothstep(0.35, 0.9, h));
    col += lineCol * (core * 0.20 + halo * 0.07) * smoothstep(0.24, 0.85, h);
    col += vec3(0.24, 0.80, 0.98) * (vortex * 0.10);

    float vig = 1.0 - smoothstep(0.52, 1.40, length((uv - 0.5) * vec2(1.15, 1.0)));
    col *= (0.76 + 0.24 * clamp(vig, 0.0, 1.0));
    col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

// 2. SOLAR ECLIPSE — Calm pitch-dark eclipse disk + soft amber corona + smooth cursor shift
const FS_ECLIPSE = COMMON_HEADER + `
  void main() {
    vec2 uv = vUv;
    float aspect = uRes.x / max(1.0, uRes.y);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    vec2 pUv = uPointer * 0.5 + 0.5;
    vec2 center = vec2(0.16, -0.04) + (pUv - 0.5) * 0.12;
    vec2 d = p - center;
    float r = length(d);
    float ang = atan(d.y, d.x);

    float orbR = 0.255;

    // Gentle low-frequency solar plasma
    float plasma = fbm(vec2(ang * 1.8 + uTime * 0.11, r * 4.2 - uTime * 0.18));
    float flare = 0.72 + 0.34 * plasma;

    float edgeDist = max(0.0, r - orbR);
    float ring = exp(-edgeDist * 18.0) * flare;
    float halo = exp(-edgeDist * 3.8) * (0.72 + 0.22 * sin(ang * 2.0 - uTime * 0.16));
    float rim = smoothstep(orbR + 0.014, orbR - 0.004, r) * smoothstep(orbR - 0.012, orbR + 0.003, r);

    vec3 col = vec3(0.016, 0.010, 0.020);
    vec3 cCore = vec3(1.00, 0.84, 0.52);
    vec3 cMid  = vec3(0.92, 0.38, 0.14);
    vec3 cDeep = vec3(0.50, 0.07, 0.15);

    vec3 corona = mix(cDeep, cMid, clamp(halo * 1.2, 0.0, 1.0));
    corona = mix(corona, cCore, clamp(ring * 0.95, 0.0, 1.0));
    col += corona * (halo * 0.45 + ring * 0.62);
    col += vec3(1.0, 0.90, 0.72) * rim * 0.55;

    float mask = smoothstep(orbR - 0.007, orbR + 0.007, r);
    col = mix(vec3(0.012, 0.008, 0.014), col, mask);

    col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

// 3. GLACIER PEARL (Light) — Calm pearl-white silk waves + delicate cobalt contours + soft cursor lift
const FS_GLACIER = COMMON_HEADER + `
  void main() {
    vec2 uv = vUv;
    float aspect = uRes.x / max(1.0, uRes.y);
    vec2 p = (uv - 0.5) * vec2(aspect * 2.1, 2.1);
    p.y += uScroll * 0.0005;

    vec2 pUv = uPointer * 0.5 + 0.5;
    float dPtr = length((uv - pUv) * vec2(aspect, 1.0));
    float ptrLift = exp(-dPtr * 3.4) * (0.14 + uVelocity * 0.16);

    float phase = uTime * 0.22;
    float e = sin(p.x * 0.85 + phase + p.y * 0.44) * 0.50
            + cos(p.y * 0.92 - phase * 0.70 + p.x * 0.36) * 0.40
            + sin((p.x - p.y) * 0.58 + phase * 0.52) * 0.24
            + ptrLift;

    float h = clamp((e + 1.24) * 0.42, 0.0, 1.0);
    float ld = abs(fract(e * 1.85 - uTime * 0.09) - 0.5);
    float core = 1.0 - smoothstep(0.0, 0.028, ld);
    float halo = 1.0 - smoothstep(0.0, 0.12, ld);

    vec3 shadow = vec3(0.81, 0.90, 0.98);
    vec3 mid    = vec3(0.925, 0.965, 0.996);
    vec3 crest  = vec3(0.995, 0.998, 1.0);
    vec3 col = mix(shadow, mid, smoothstep(0.08, 0.65, h));
    col = mix(col, crest, smoothstep(0.50, 0.95, h) * 0.90);
    col = mix(col, vec3(0.06, 0.48, 0.84), (core * 0.14 + halo * 0.05) * smoothstep(0.22, 0.86, h));

    col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

const FRAG_MAP: Partial<Record<DinacoTheme, string>> = {
  liquid: FS_LIQUID,
  eclipse: FS_ECLIPSE,
  glacier: FS_GLACIER,
};

interface Props {
  theme: DinacoTheme;
  perfMode: boolean;
}

export const SilkWavesCanvas: React.FC<Props> = ({ theme, perfMode }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<DinacoTheme>(theme);
  const perfRef = useRef<boolean>(perfMode);
  themeRef.current = theme;
  perfRef.current = perfMode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const vs = gl.createShader(gl.VERTEX_SHADER);
    if (!vs) return;
    gl.shaderSource(vs, VS_SRC);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const programs = new Map<DinacoTheme, { prog: WebGLProgram; aPos: number; locs: Record<string, WebGLUniformLocation | null> }>();

    const getProgram = (t: DinacoTheme) => {
      if (programs.has(t)) return programs.get(t)!;
      const fsSrc = FRAG_MAP[t];
      if (!fsSrc) return null;
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      if (!fs) return null;
      gl.shaderSource(fs, fsSrc);
      gl.compileShader(fs);
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
        console.warn('Shader error:', t, gl.getShaderInfoLog(fs));
        return null;
      }
      const prog = gl.createProgram();
      if (!prog) return null;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

      const entry = {
        prog,
        aPos: gl.getAttribLocation(prog, 'aPos'),
        locs: {
          uTime: gl.getUniformLocation(prog, 'uTime'),
          uRes: gl.getUniformLocation(prog, 'uRes'),
          uPointer: gl.getUniformLocation(prog, 'uPointer'),
          uVelocity: gl.getUniformLocation(prog, 'uVelocity'),
          uScroll: gl.getUniformLocation(prog, 'uScroll'),
        },
      };
      programs.set(t, entry);
      return entry;
    };

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 4.2;
    const ptr = { tx: 0, ty: 0, x: 0, y: 0, vel: 0 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
      const w = Math.max(1, Math.round(window.innerWidth * dpr));
      const h = Math.max(1, Math.round(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    const draw = () => {
      const curTheme = themeRef.current;
      const entry = getProgram(curTheme);
      if (!entry) return;
      gl.useProgram(entry.prog);
      if (entry.aPos >= 0) {
        gl.enableVertexAttribArray(entry.aPos);
        gl.vertexAttribPointer(entry.aPos, 2, gl.FLOAT, false, 0, 0);
      }

      const scroller = document.querySelector('main');
      const scrollY = scroller ? scroller.scrollTop : 0;

      gl.uniform1f(entry.locs.uTime, elapsed);
      gl.uniform2f(entry.locs.uRes, canvas.width, canvas.height);
      gl.uniform2f(entry.locs.uPointer, ptr.x, ptr.y);
      gl.uniform1f(entry.locs.uVelocity, ptr.vel);
      gl.uniform1f(entry.locs.uScroll, scrollY);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (FRAG_MAP[themeRef.current]) {
        const dx = ptr.tx - ptr.x;
        const dy = ptr.ty - ptr.y;
        const spd = Math.hypot(dx, dy);
        ptr.vel = ptr.vel * 0.88 + Math.min(1.5, spd * 4.0) * 0.12;
        ptr.x += dx * Math.min(1, dt * 5.0);
        ptr.y += dy * Math.min(1, dt * 5.0);
        if (!perfRef.current) elapsed += dt;
        draw();
      }
      rafId = requestAnimationFrame(loop);
    };

    const onMove = (e: MouseEvent) => {
      ptr.tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      ptr.ty = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    };

    resize();
    draw();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMove, { passive: true });
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);

  return (
    <div className="wave-bg" aria-hidden="true">
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
    </div>
  );
};
