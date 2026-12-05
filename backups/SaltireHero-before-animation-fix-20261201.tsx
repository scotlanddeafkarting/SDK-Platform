'use client';
import { useEffect, useRef } from 'react';

/**
 * Full-width silk Saltire — real-time WebGL shader (no libraries).
 * - Saltire geometry: white diagonal cross, band width 1/5 of the flag height.
 * - Cloth: layered travelling waves + fine weave, with diffuse light and a silk sheen.
 * - Pauses off-screen. Draws ONE still frame when "reduce motion" is on.
 * - If WebGL is unavailable, the CSS gradient behind the canvas shows instead.
 */
const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;

const FRAG = `
precision highp float;
uniform vec2 res; uniform float t;

float wave(vec2 q, out vec2 g){
  // height field of the cloth and its gradient
  float a1 = q.x*2.6 - t*1.15 + q.y*1.3;
  float a2 = q.x*5.3 - t*1.9 - q.y*0.8;
  float a3 = q.x*1.2 + q.y*3.1 - t*0.7;
  float h = 0.16*sin(a1) + 0.05*sin(a2) + 0.07*sin(a3);
  g = vec2(0.16*2.6*cos(a1) + 0.05*5.3*cos(a2) + 0.07*1.2*cos(a3),
           0.16*1.3*cos(a1) - 0.05*0.8*cos(a2) + 0.07*3.1*cos(a3));
  return h;
}

void main(){
  vec2 uv = gl_FragCoord.xy / res;
  float aspect = res.x / res.y;
  // flag space: centred right of middle, slightly rotated
  vec2 q = (uv - vec2(0.63, 0.50)) * vec2(aspect, 1.0);
  float r = -0.10; q = mat2(cos(r), -sin(r), sin(r), cos(r)) * q;

  vec2 g; float h = wave(q, g);
  // ripple the pattern with the cloth (fold displacement)
  vec2 f = q + vec2(0.0, h*0.55) + g*0.025;

  // Saltire: rectangle half-size W x H, diagonals corner to corner
  float W = 0.95, H = 0.57;
  float len = sqrt(W*W + H*H);
  float d1 = abs(f.x*H - f.y*W) / len;
  float d2 = abs(f.x*H + f.y*W) / len;
  float band = (2.0*H) / 5.0 * 0.5;           // half of 1/5 of height
  float aa = 0.004;
  float cross = 1.0 - smoothstep(band - aa, band + aa, min(d1, d2));

  vec3 blue = mix(vec3(0.00, 0.13, 0.42), vec3(0.00, 0.40, 0.95), 0.55 + 0.45*uv.y);
  vec3 white = vec3(0.88, 0.93, 1.0);
  vec3 base = mix(blue, white, cross);

  // lighting
  vec3 n = normalize(vec3(-g*0.9, 1.0));
  vec3 L = normalize(vec3(-0.45, 0.55, 0.75));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 Hh = normalize(L + V);
  float spec = pow(clamp(dot(n, Hh), 0.0, 1.0), 38.0);
  float sheen = pow(1.0 - abs(n.z), 1.6);

  // fine weave so it reads as fabric
  float weave = 0.5 + 0.5*sin(f.x*300.0 + h*20.0);
  float threads = 0.5 + 0.5*sin((f.x - f.y)*140.0 + h*60.0);

  vec3 col = base * (0.30 + 0.95*diff);
  col += spec * mix(vec3(0.35, 0.6, 1.0), vec3(1.0), cross) * 0.85;
  col += sheen * vec3(0.10, 0.30, 0.90) * 0.6;
  col *= 0.95 + 0.03*weave + 0.03*threads;

  // motorsport light streaks, bottom right
  float s = uv.x*0.55 - uv.y + 0.02;
  float streak = exp(-pow((s - 0.18)*60.0, 2.0)) + 0.6*exp(-pow((s - 0.24)*90.0, 2.0));
  col += streak * vec3(0.25, 0.55, 1.0) * smoothstep(0.35, 0.95, uv.x) * 0.9;

  // darken left side for text readability, vignette top/bottom
  float shade = smoothstep(0.02, 0.62, uv.x);
  col *= mix(0.16, 1.0, shade);
  col *= 0.75 + 0.25*smoothstep(0.0, 0.35, uv.y) * smoothstep(1.0, 0.7, uv.y);
  col = mix(vec3(0.02, 0.05, 0.12), col, 0.94);
  gl_FragColor = vec4(col, 1.0);
}`;

export function SaltireHero({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!gl) return; // CSS fallback stays visible

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, 'res');
    const uT = gl.getUniformLocation(prog, 't');

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0, visible = true;
    const t0 = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const r = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    const draw = (now: number) => {
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uT, reduce.matches ? 2.0 : (now - t0) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.style.opacity = '1';
      if (!reduce.matches && visible) raf = requestAnimationFrame(draw);
    };
    const restart = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };

    resize();
    restart();
    const ro = new ResizeObserver(() => { resize(); restart(); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e?.isIntersecting ?? true; restart(); });
    io.observe(canvas);
    reduce.addEventListener('change', restart);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); reduce.removeEventListener('change', restart); };
  }, []);

  return (
    <div className={`absolute inset-0 bg-[radial-gradient(ellipse_at_65%_40%,#0b4fd0_0%,#06235f_45%,#030b1c_100%)] ${className}`} aria-hidden="true">
      <canvas ref={ref} className="h-full w-full opacity-0 transition-opacity duration-700" />
    </div>
  );
}
