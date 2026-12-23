// The TDCC field: one set of points that rearranges itself into every part of
// the product as the page scrolls. Cold points are idle capacity, hot points
// are work. Plain WebGL2, no dependencies.
//
//   <section data-field>
//     <div class="stage" aria-hidden="true"></div>
//     <div class="chap" data-scene="globe" data-theme="cold">…text…</div>
//     <div class="chap" data-scene="gpu" data-theme="cold">…</div>
//   </section>
//
// Each .chap names an object from SCENES below. While the next chapter scrolls
// into view the points travel from one object to the other. A stage may hold
// <span class="pin" data-scene="gpu" data-at="x,y,z"> labels, which stay tied
// to that place on the object. Without WebGL, the text stands on its own.
(() => {
  const roots = [...document.querySelectorAll('[data-field]')];
  if (!roots.length) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- maths ----------
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const size = (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
  const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
  const all = (...m) => m.reduce(mul);
  const apply = (m, p, w = 1) => [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r] * w);
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  // Repeatable random numbers, so every visit builds the same objects.
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // ---------- modelling ----------
  // Nine numbers per vertex: position, normal, heat, tint (0 aluminium,
  // 1 graphite) and the fan it turns with (0 = fixed).
  const FAN = (n) => (n - 2) * 0.86;
  class Model {
    constructor() { this.v = []; this.m = null; this.heat = 0; this.tint = 0; this.fan = 0; }
    with(o, draw) { const keep = [this.m, this.heat, this.tint, this.fan]; if (o.m) this.m = this.m ? mul(this.m, o.m) : o.m; for (const k of ['heat', 'tint', 'fan']) if (o[k] !== undefined) this[k] = o[k]; draw(this); [this.m, this.heat, this.tint, this.fan] = keep; return this; }
    vert(p, n) { if (this.m) { p = apply(this.m, p); n = unit(apply(this.m, n, 0).slice(0, 3)); } this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], this.heat, this.tint, this.fan); }
    tri(a, b, c, na, nb = na, nc = na) { this.vert(a, na); this.vert(b, nb); this.vert(c, nc); }
    quad(a, b, c, d, na, nb = na, nc = na, nd = na) { this.tri(a, b, c, na, nb, nc); this.tri(a, c, d, na, nc, nd); }
    // A plate with rounded corners and a bevelled edge, facing +z.
    plate(x, y, z, w, h, d, r = 0.04, e = 0.012) {
      r = Math.min(r, w / 2, h / 2); e = Math.min(e, r || e, d / 2);
      const seg = r > 0.05 ? 7 : 3, ring = [];
      [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, q]) => { for (let i = 0; i <= seg; i++) { const a = (q + i / seg) * TAU / 4; ring.push([sx * (w / 2 - r), sy * (h / 2 - r), Math.cos(a), Math.sin(a)]); } });
      const at = (p, k, zz) => [x + p[0] + p[2] * (r - k), y + p[1] + p[3] * (r - k), z + zz];
      const f = d / 2, n = ring.length;
      for (let i = 0; i < n; i++) {
        const p = ring[i], q = ring[(i + 1) % n], np = [p[2], p[3], 0], nq = [q[2], q[3], 0];
        this.tri([x, y, z + f], at(p, e, f), at(q, e, f), [0, 0, 1]);
        this.tri([x, y, z - f], at(q, e, -f), at(p, e, -f), [0, 0, -1]);
        this.quad(at(p, 0, f - e), at(q, 0, f - e), at(q, e, f), at(p, e, f), unit([p[2], p[3], 1]), unit([q[2], q[3], 1]), unit([q[2], q[3], 1]), unit([p[2], p[3], 1]));
        this.quad(at(p, 0, e - f), at(q, 0, e - f), at(q, 0, f - e), at(p, 0, f - e), np, nq, nq, np);
      }
      return this;
    }
    ring(x, y, z, inner, outer, d, seg = 40) {
      for (let i = 0; i < seg; i++) {
        const a = i / seg * TAU, b = (i + 1) / seg * TAU, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)];
        const P = (k, r, zz) => [x + k[0] * r, y + k[1] * r, z + zz], f = d / 2;
        if (inner) { this.quad(P(A, inner, f), P(A, outer, f), P(B, outer, f), P(B, inner, f), [0, 0, 1]); this.quad(P(A, inner, f), P(B, inner, f), P(B, inner, -f), P(A, inner, -f), [-A[0], -A[1], 0], [-B[0], -B[1], 0], [-B[0], -B[1], 0], [-A[0], -A[1], 0]); }
        else this.tri([x, y, z + f], P(A, outer, f), P(B, outer, f), [0, 0, 1]);
        this.quad(P(A, outer, -f), P(B, outer, -f), P(B, outer, f), P(A, outer, f), [A[0], A[1], 0], [B[0], B[1], 0], [B[0], B[1], 0], [A[0], A[1], 0]);
      }
      return this;
    }
    ball(x, y, z, r, seg = 32) {
      const P = (i, j) => { const a = i / seg * TAU, b = j / (seg / 2) * Math.PI; return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; };
      const at = (n) => [x + n[0] * r, y + n[1] * r, z + n[2] * r];
      for (let i = 0; i < seg; i++) for (let j = 0; j < seg / 2; j++) { const n = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; this.quad(...n.map(at), ...n); }
      return this;
    }
    // A sheet bent along a function of (u, v), visible from both sides.
    sheet(f, nu, nv) {
      const e = 1e-3, N = (u, v) => { const p = f(u, v), a = f(u + e, v), b = f(u, v + e); const s = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], t = [b[0] - p[0], b[1] - p[1], b[2] - p[2]]; return unit([s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]); };
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / nu, b / nv]); this.quad(...q.map((k) => f(...k)), ...q.map((k) => N(...k))); }
      return this;
    }
    mesh() { return new Float32Array(this.v); }
    // n points spread over the surface by area; hot parts get more of them.
    points(n) {
      const v = this.v, T = v.length / 27, sum = new Float32Array(T); let s = 0;
      for (let i = 0; i < T; i++) { const o = i * 27, a = [v[o + 9] - v[o], v[o + 10] - v[o + 1], v[o + 11] - v[o + 2]], b = [v[o + 18] - v[o], v[o + 19] - v[o + 1], v[o + 20] - v[o + 2]]; s += Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) * (1 + v[o + 6] * 2.5); sum[i] = s; }
      const out = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) {
        const g = rnd() * s; let lo = 0, hi = T - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < g) lo = m + 1; else hi = m; }
        let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const o = lo * 27, c = 1 - a - b;
        for (let k = 0; k < 9; k++) out[i * 9 + k] = k < 6 ? v[o + k] * c + v[o + 9 + k] * a + v[o + 18 + k] * b : v[o + k];
      }
      return out;
    }
  }

  // Land at 1.5 degrees, one bit per cell. From Natural Earth (public domain).
  const LAND = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj/z////3EAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/++f///wcAAPADgAEAAOADAAAAAAAAAAAAAAAg3N4f/v///wcAAB8AAAAAAAA4AAAAAAAAAAAAAAADAOAH/P///wcAAA4AAAAAAAAwAAAAAAAAAAAAAAC8cQwBAP///wcAAAAAAIAHAMD/DwDwAAAAAAAAAOAAAAAAAPz//wMAAAAAAGAAAPz/AQAAAAAAAAAAAOBdc/MDAPj//wEAAAAAABjAwP///z9gAAAAA4AAAED8A/P/AOD//wEAAAAAADjg/v///z//HwCAAPj/A0/8X4PwB/D//wAAAOA/AADh/v///////wM+A/7///8Pw56BB+D/DwAAAPz/Y+zf/f//////////N/D///////+Bf/D/AQAAAP7/x////v//////////GP7//////7/wJ+AfAH4AAD9++P//////////////AOD//////88GH8AfAAwAwJ////////////////9/APz//////wNxDIAPAAAA8M///////////////98/APzf/////wHwAwAGAAAA+M///////////////+ADAPAB+P///wHwMwAAAAAA8A//////////////ZBgAAIACgP///wPgfwAAAAAQAAf///////////8fAA4AACAAAP///z/gfwAAAAAwYMf///////////8PAB8AAAQAAP7////5/wMAAABoQOj///////////8DAA8AAAAAgPz////5/wcAAADs+P////////////9/AAcAAAAAAPj////7/wMAAADg+f////////////9/AAEAAAAAAPj/////zwAAAAAw/v////////////+/AAAAAAAAAPD/////Gw4AAACg//////////////8fAAAAAAAAAOD/////HxAAAADA//////////////8fAAAAAAAAAOD//////wAAAACA//9P/vj///////8PAAAAAAAAAOD/////EwAAAACA//wHfPz////////HAAAAAAAAAOD/////AQAAAAD8g/EH8Pj////////gAAAAAAAAAOD/////AAAAAAD8Aebn+fH//////z8AAAAAAAAAAOD///9/AAAAAAD8AGT8//H//////xpgAAAAAAAAAMD///8/AAAAAAD8AMT8//H/////fzggAAAAAAAAAID///8fAAAAAABwdAD8/////////zE4AAAAAAAAAID///8fAAAAAACwfwBD/////////zA/AAAAAAAAAAD+//8PAAAAAAD4fwAA/////////wAHAAAAAAAAAAD8//8DAAAAAAD8/2OA/////////4EAAAAAAAAAAADo//8DAAAAAAD8/+///////////wEAAAAAAAAAAADo/wkCAAAAAAD+//////z//////wEAAAAAAAAAAADYfwACAAAAAID///8///n//////wEAAAAAAAAAAACgfwAWAAAAAMD///9//+H//////wAAAAAAAAAAAAAgfwAAAAAAAMD///9//jPg////fwAAAAAAAAAAAAAAfgAAAAAAAOD//////H/A////PwEAAAAAAAAAAAAAfAAIAAAAAOD//////f/A/+f/BwAAAAAAAAAAAAAAfDBwAAAAAOD/////+X8A/sN/AAAAAAAAAAAAAAAA+DgAAwAAAOD/////+T8A/oB/AwAAAAAAAAAAAAAA4B8AAAAAAOD/////8x8AfoB/AAMAAAAAAAAAAAAAgPwAAAAAAOD/////8wcAPoD+AAEAAAAAAAAAAAAAAPgBAAAAAOD/////7wEAHAD+AQEAAAAAAAAAAAAAAMAAAAAAAOD/////PwAAHAD8AQQAAAAAAAAAAAAAAICAAgAAAMD/////HwMAGADgAAoAAAAAAAAAAAAAAADBfgAAAID//////wMAGABAAAAAAAAAAAAAAAAAAADy/wAAAID//////wEAIAAGAAwAAAAAAAAAAAAAAADw/wEAAAD//////wEAIAAIAAgAAAAAAAAAAAAAAADw/x8AAAD8+P///wAAAAAZYAAAAAAAAAAAAAAAAADg/z8AAAAAwP///wAAAAAbMAAAAAAAAAAAAAAAAADw/z8AAAAAwP//fwAAAAAWfAAAAAAAAAAAAAAAAAD4/38AAAAAwP//HwAAAAAcficAAAAAAAAAAAAAAAD8//8BAAAAwP//DwAAAAAYPiABAAAAAAAAAAAAAAD8//8DAAAAwP//BwAAAAA4vgEaAAAAAAAAAAAAAAD8//8/AAAAgP//BwAAAABwEBL+AAAAAAAAAAAAAAD8////AAAAAP//AwAAAABgAADwAQAAAAAAAAAAAAD8////AQAAAP//AwAAAADABADyAwEAAAAAAAAAAAD4////AQAAAP7/AwAAAAAAHADwBgQAAAAAAAAAAADw////AAAAAP7/BwAAAAAAAAQADAAAAAAAAAAAAADw//9/AAAAAP7/BwAAAAAAAAAAAAAAAAAAAAAAAADg//9/AAAAAP7/BwAAAAAAAICHAAAAAAAAAAAAAADg//8/AAAAAP//BwEAAAAAANDHAAAAAAAAAAAAAADA//8/AAAAAP//hwMAAAAAAPjHAQAAAAAAAAAAAAAA//8/AAAAAP//4QEAAAAAAPzfAQAAAAAAAAAAAAAA/v8/AAAAAP//4AEAAAAAAP7/AwAAAAAAAAAAAAAA/v8fAAAAAP5/wAAAAAAAgP//ByAAAAAAAAAAAAAA/v8fAAAAAP7/4AAAAAAA4P//D0AAAAAAAAAAAAAA/v8HAAAAAPz/4AAAAAAA8P//HwAAAAAAAAAAAAAA/v8AAAAAAPx/YAAAAAAA8P//PwAAAAAAAAAAAAAA/v8AAAAAAPw/AAAAAAAA8P//PwAAAAAAAAAAAAAA/v8AAAAAAPw/AAAAAAAA8P//PwAAAAAAAAAAAAAA/38AAAAAAPgfAAAAAAAA4P//PwAAAAAAAAAAAAAA/z8AAAAAAPAPAAAAAAAA4P//PwAAAAAAAAAAAAAA/x8AAAAAAPAHAAAAAAAA4B/+PwAAAAAAAAAAAAAA/w8AAAAAAPABAAAAAAAA4Af0HwAAAAAAAAAAAAAA/wMAAAAAAAAAAAAAAAAAAADwDwAIAAAAAAAAAACA/wMAAAAAAAAAAAAAAAAAAADgDwAQAAAAAAAAAACA/wEAAAAAAAAAAAAAAAAAAADAAgBwAAAAAAAAAACAfwAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAACAHwAAAAAAAAAAAAAAAAAAAAAABgAQAAAAAAAAAACAHwAAAAAAAAAAAAAAAAAAAAAABgAMAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAADABwAAAAAAAAAAAAAAAAAAAAAAAIADAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAgwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

  // ---------- the objects ----------
  const MAKE = {
    globe() {
      const R = 1.2, g = new Model().ball(0, 0, 0, R - 0.012, 72);
      g.points = (n) => {
        const bits = Uint8Array.from(atob(LAND), (c) => c.charCodeAt(0)), cells = [];
        for (let y = 0; y < 120; y++) for (let x = 0; x < 240; x++) if (bits[(y * 240 + x) >> 3] >> ((y * 240 + x) & 7) & 1) cells.push([y, x, Math.cos((90 - (y + 0.5) * 1.5) * Math.PI / 180)]);
        const pick = () => { for (;;) { const c = cells[Math.floor(rnd() * cells.length)]; if (rnd() < c[2]) return c; } };
        const dir = (lat, lon) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return [Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)]; };
        const hosts = Array.from({ length: 64 }, () => { const c = pick(); return { d: dir(90 - (c[0] + 0.5) * 1.5, -180 + (c[1] + 0.5) * 1.5), h: 0.05 + rnd() ** 2 * 0.24 }; });
        const links = Array.from({ length: 34 }, () => { let a, b, k; do { a = hosts[Math.floor(rnd() * 64)].d; b = hosts[Math.floor(rnd() * 64)].d; k = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; } while (k > 0.97 || k < 0.1); return [a, b, Math.acos(k)]; });
        const out = new Float32Array(n * 9);
        for (let i = 0; i < n; i++) {
          const t = i / n; let p, d, heat = 0, tint = 0;
          if (t < 0.7) { const c = pick(); d = dir(90 - (c[0] + rnd()) * 1.5, -180 + (c[1] + rnd()) * 1.5); p = d.map((q) => q * R); tint = -1; }
          else if (t < 0.8) { d = unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]); p = d.map((q) => q * R); }
          else if (t < 0.9) { const h = hosts[i % 64], w = 0.012; d = h.d; const r = R + rnd() * h.h; p = d.map((q) => q * r + (rnd() - 0.5) * w); heat = 1; }
          else { const [a, b, w] = links[i % 34], k = rnd(), s = Math.sin(w), x = Math.sin((1 - k) * w) / s, y = Math.sin(k * w) / s, r = R * (1 + Math.sin(k * Math.PI) * w * 0.2); d = a.map((q, j) => q * x + b[j] * y); p = d.map((q) => q * r); heat = 0.8; }
          out.set([...p, ...d, heat, tint, 0], i * 9);
        }
        return out;
      };
      return g;
    },
    rack() {
      const g = new Model();
      for (let r = 0; r < 3; r++) {
        const x = (r - 1) * 0.86;
        g.with({ tint: 1 }, () => { g.plate(x, 1.27, 0, 0.8, 0.06, 0.92, 0.02); g.plate(x, -1.27, 0, 0.8, 0.06, 0.92, 0.02); g.plate(x - 0.385, 0, 0, 0.03, 2.5, 0.92, 0.01); g.plate(x + 0.385, 0, 0, 0.03, 2.5, 0.92, 0.01); });
        for (let u = 0; u < 9; u++) {
          const y = -1.09 + u * 0.272, busy = (r * 5 + u * 3) % 7 < 3;
          g.plate(x, y, 0.02 + (busy ? 0.05 : 0), 0.72, 0.235, 0.86, 0.015, 0.008);
          const z = 0.452 + (busy ? 0.05 : 0);
          g.with({ tint: 1 }, () => { for (let k = 0; k < 9; k++) g.plate(x - 0.29 + k * 0.045, y, z, 0.018, 0.15, 0.012, 0.004, 0.002); });
          g.with(busy ? { heat: 1 } : { tint: 0.7 }, () => { for (let k = 0; k < 4; k++) g.plate(x + 0.16 + k * 0.05, y, z, 0.03, busy ? 0.15 : 0.03, 0.014, 0.004, 0.002); });
        }
      }
      return g;
    },
    gpu() {
      const g = new Model();
      g.plate(0, 0, 0.06, 2.72, 1.14, 0.26, 0.07, 0.03);
      g.with({ tint: 1 }, () => { g.plate(0, 0, -0.2, 2.72, 1.14, 0.04, 0.05); g.plate(0, -0.04, -0.17, 2.6, 1.2, 0.03, 0.02); });
      g.with({ heat: 0.55 }, () => { for (let i = 0; i < 46; i++) g.plate(-1.27 + i * 0.0565, 0, -0.12, 0.016, 1.06, 0.12, 0.004, 0.002); });
      for (let n = 1; n <= 3; n++) {
        const x = FAN(n);
        g.with({ tint: 1 }, () => { g.ring(x, 0, 0.196, 0, 0.415, 0.004); g.ring(x, 0, 0.205, 0.4, 0.43, 0.03); });
        g.with({ fan: n }, () => {
          g.ring(x, 0, 0.225, 0, 0.12, 0.05, 28);
          g.with({ heat: 1 }, () => g.ring(x, 0, 0.252, 0.05, 0.075, 0.006, 24));
          for (let b = 0; b < 9; b++) { const a0 = b / 9 * TAU; g.sheet((u, v) => { const r = 0.115 + u * 0.275, a = a0 + u * 0.5 + v * 0.42; return [x + Math.cos(a) * r, Math.sin(a) * r, 0.206 + v * 0.036]; }, 5, 3); }
        });
      }
      g.with({ heat: 0.35 }, () => { for (let i = 0; i < 30; i++) if (i !== 9) g.plate(-0.78 + i * 0.036, -0.68, -0.17, 0.024, 0.1, 0.034, 0.003, 0.002); });
      g.with({ tint: 0.35 }, () => { g.plate(-1.41, -0.05, -0.02, 0.03, 1.3, 0.5, 0.01); });
      g.with({ tint: 1 }, () => { for (let i = 0; i < 3; i++) g.plate(-1.428, 0.28 - i * 0.26, 0, 0.012, 0.16, 0.1, 0.005, 0.002); g.plate(1.0, 0.585, -0.02, 0.3, 0.05, 0.12, 0.01); });
      return g;
    },
    chat() {
      const g = new Model();
      const bubble = (x, y, z, w, h, tail) => { g.plate(x, y, z, w, h, 0.26, 0.26, 0.05); const s = tail; g.with({ m: all(move(x + s * (w / 2 - 0.36), y - h / 2 - 0.03, z), rotZ(TAU / 8)) }, () => g.plate(0, 0, 0, 0.26, 0.26, 0.24, 0.05, 0.03)); };
      g.with({ tint: 1 }, () => bubble(0.42, 0.72, -0.34, 1.5, 0.62, 1));
      g.with({ tint: 0.1 }, () => { for (let i = 0; i < 2; i++) g.plate(0.42 - i * 0.14, 0.81 - i * 0.17, -0.2, 1.06 - i * 0.28, 0.06, 0.02, 0.03, 0.006); });
      bubble(-0.16, -0.28, 0.16, 2.3, 1.06, -1);
      const W = [[0.5, 0.36, 0.62], [0.34, 0.7, 0.24, 0.3], [0.62, 0.28]];
      W.forEach((row, r) => { let x = -1.08; row.forEach((w, i) => { const last = r === 2 && i === 1; g.with(last || (r === 1 && i === 1) ? { heat: 1 } : { tint: 0.85 }, () => g.plate(x + w / 2, -0.02 - r * 0.24, 0.3, w, 0.1, 0.03, 0.05, 0.008)); x += w + 0.09; }); });
      return g;
    },
    receipt() {
      const g = new Model(), W = 1.35, H = 2.5;
      const bend = (x, y) => 0.16 * Math.sin(y * 1.5 + 0.5) + 0.05 * Math.sin(x * 2 + y);
      const at = (u, v, z = 0) => { const x = (u - 0.5) * W; let y = (v - 0.5) * H; if (v < 0.02) y -= 0.055 * Math.abs(((u * 14) % 1) * 2 - 1); return [x, y, bend(x, y) + z]; };
      g.sheet((u, v) => at(u, v), 56, 60);
      const line = (x0, x1, y, h) => g.sheet((u, v) => at(mix(x0, x1, u), y + (v - 0.5) * h, 0.014), 10, 1);
      g.with({ tint: 1 }, () => { line(0.1, 0.62, 0.93, 0.034); line(0.1, 0.4, 0.88, 0.014); for (let i = 0; i < 6; i++) { line(0.1, 0.32 + ((i * 7) % 5) * 0.06, 0.78 - i * 0.062, 0.016); line(0.78 - ((i * 3) % 4) * 0.03, 0.9, 0.78 - i * 0.062, 0.016); } line(0.1, 0.9, 0.4, 0.004); line(0.1, 0.36, 0.345, 0.026); line(0.62, 0.9, 0.345, 0.026); for (let i = 0; i < 26; i++) { const x = 0.1 + i * 0.031; line(x, x + 0.008 + (i * 5 % 3) * 0.006, 0.075, 0.06); } });
      g.with({ heat: 1 }, () => { g.with({ m: all(move(0, -0.62, bend(0, -0.62) + 0.13), rotX(-0.2)) }, () => { g.ring(0, 0, 0, 0.27, 0.31, 0.03, 48); g.with({ m: all(move(-0.075, -0.045, 0), rotZ(TAU / 8)) }, () => g.plate(0, 0, 0, 0.05, 0.15, 0.035, 0.02, 0.008)); g.with({ m: all(move(0.05, 0.012, 0), rotZ(-0.62)) }, () => g.plate(0, 0, 0, 0.05, 0.32, 0.035, 0.02, 0.008)); }); });
      return g;
    },
    chip() {
      const g = new Model();
      g.with({ tint: 1 }, () => g.plate(0, 0, 0, 2.3, 2.3, 0.1, 0.06, 0.02));
      g.with({ tint: 0.15 }, () => { for (let s = 0; s < 4; s++) g.with({ m: rotZ(s * TAU / 4) }, () => { for (let i = 0; i < 26; i++) g.plate(-1.0 + i * 0.08, 1.2, -0.02, 0.036, 0.14, 0.03, 0.006, 0.004); for (let i = 0; i < 7; i++) g.plate(-0.72 + i * 0.24, 0.94, 0.07, 0.13, 0.07, 0.05, 0.01, 0.006); }); });
      g.plate(0, 0, 0.09, 1.52, 1.52, 0.1, 0.03, 0.015);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const hot = y === 5 && x === 2, warm = y === 5; g.with(hot ? { heat: 1 } : warm ? { heat: 0.4 } : { tint: (x * 3 + y * 5) % 4 === 0 ? 0.75 : 0.35 }, () => g.plate(-0.63 + x * 0.18, -0.63 + y * 0.18, 0.15 + (hot ? 0.09 : 0), 0.15, 0.15, hot ? 0.24 : 0.05, 0.012, 0.008)); }
      return g;
    },
    laptops() {
      const g = new Model();
      for (const s of [-1, 1]) g.with({ m: all(move(s * 0.86, -0.35, s * 0.12), rotY(-s * 0.36)) }, () => {
        g.with({ m: rotX(-TAU / 4) }, () => { g.plate(0, 0, 0, 1.46, 1.0, 0.06, 0.06, 0.015); g.with({ tint: 1 }, () => { for (let r = 0; r < 4; r++) for (let k = 0; k < 12; k++) g.plate(-0.578 + k * 0.105, 0.32 - r * 0.115, 0.036, 0.088, 0.096, 0.012, 0.012, 0.004); }); g.with({ tint: 0.25 }, () => g.plate(0, -0.3, 0.032, 0.5, 0.26, 0.006, 0.02, 0.002)); });
        g.with({ m: all(move(0, 0.03, -0.5), rotX(-0.24)) }, () => { g.plate(0, 0.5, 0, 1.46, 0.98, 0.04, 0.05, 0.012); g.with({ tint: 1 }, () => g.plate(0, 0.51, 0.022, 1.38, 0.88, 0.006, 0.02, 0.002)); for (let r = 0; r < 7; r++) { const w = [0.9, 0.62, 1.05, 0.44, 0.8, 0.97, 0.36][(r + (s > 0 ? 3 : 0)) % 7]; g.with(r === 6 || r === 2 ? { heat: 1 } : { tint: 0.12 }, () => g.plate(-0.6 + w / 2, 0.84 - r * 0.108, 0.028, w, 0.036, 0.006, 0.012, 0.002)); } });
      });
      return g;
    },
    // Causal attention: each query (row) can only look back at earlier keys.
    lattice() {
      const g = new Model(), N = 13;
      g.with({ m: rotX(-TAU / 4) }, () => {
        g.with({ tint: 1 }, () => g.plate(0, 0, -0.05, 2.5, 2.5, 0.05, 0.04, 0.01));
        for (let q = 0; q < N; q++) for (let k = 0; k <= q; k++) { const w = Math.exp(-(q - k) * 0.55) * 0.8 + (k === 0 ? 0.5 : 0) + rnd() * 0.18, h = 0.04 + w * 0.85; g.with(w > 0.62 ? { heat: Math.min(1, w) } : { tint: (1 - w) * 0.2 }, () => g.plate(-1.08 + k * 0.18, 1.08 - q * 0.18, h / 2 - 0.02, 0.15, 0.15, h, 0.012, 0.01)); }
      });
      return g;
    },
    // The 404 page: a globe coming apart on one side.
    adrift() {
      const g = new Model(), whole = MAKE.globe();
      g.points = (n) => { const o = whole.points(n); for (let i = 0; i < n * 9; i += 9) { const far = clamp((o[i + 3] * 0.7 + o[i + 4] * 0.6 + 0.35) / 1.2) ** 2 * rnd() ** 2 * 1.5; for (let j = 0; j < 3; j++) o[i + j] += o[i + 3 + j] * far; o[i + 6] = i % 27 ? 0 : o[i + 6]; } return o; };
      return g;
    },
    // Not an object: the points before anything connects them.
    loose() { const g = new Model(); g.points = (n) => { const o = new Float32Array(n * 9); for (let i = 0; i < n; i++) { const d = unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]); o.set([(rnd() - 0.5) * 7, (rnd() - 0.5) * 3.6, (rnd() - 0.5) * 3, ...d, i % 23 ? 0 : 1, 0, 0], i * 9); } return o; }; return g; },
  };

  // How each object is held: tilt, turn, size, height and shadow.
  const SCENES = {
    globe: { x: 0.36, y: -0.5, spin: 0.07, s: 1.06, shade: 0 },
    rack: { x: 0.18, y: -0.5, s: 0.98, floor: -1.36 },
    gpu: { x: 0.34, y: 0.42, z: 0.05, s: 0.86, floor: -1.2 },
    chat: { x: 0.08, y: -0.42, s: 0.9, floor: -1.35 },
    receipt: { x: 0.06, y: 0.5, z: -0.05, s: 0.98, floor: -1.5 },
    chip: { x: -0.92, y: 0, z: 0.62, s: 0.86, shade: 0 },
    laptops: { x: 0.36, y: 0.1, s: 0.86, floor: -0.42 },
    adrift: { x: 0.36, y: -0.9, spin: 0.05, s: 1.02, shade: 0 },
    lattice: { x: 0.6, y: -0.7, s: 0.78, floor: -0.12 },
    loose: { x: 0, y: 0, s: 1, shade: 0 },
  };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const theme = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v]));
  const THEMES = {
    cold: theme({ bg: '#e6e9e8', metal: '#fbfcfc', dark: '#2c3235', ink: '#1d2325', hot: '#f2410c', night: 0 }),
    night: theme({ bg: '#14181a', metal: '#7d8789', dark: '#2a3033', ink: '#d9e0df', hot: '#ff5a1f', night: 1 }),
    hot: theme({ bg: '#f2410c', metal: '#f4511f', dark: '#b52d05', ink: '#fff3ec', hot: '#ffffff', night: 1 }),
  };

  // ---------- shaders ----------
  const TURN = `
    uniform float uT;
    void turn(inout vec3 p, inout vec3 n, float f){ if(f<.5) return; float x=(f-2.)*.86, a=-uT*5.5, c=cos(a), s=sin(a); mat2 r=mat2(c,s,-s,c); p.xy=r*(p.xy-vec2(x,0.))+vec2(x,0.); n.xy=r*n.xy; }`;
  const SOLID_V = `#version 300 es
    layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 m;
    uniform mat4 uP, uM; uniform vec2 uOff; out vec3 vN, vP, vL; out vec2 vM; ${TURN}
    void main(){ vec3 q=p, k=n; turn(q,k,m.z); vec4 w=uM*vec4(q,1.); vP=w.xyz; vL=q; vN=mat3(uM)*k; vM=m.xy; gl_Position=uP*w; gl_Position.xy+=uOff*gl_Position.w; }`;
  const SOLID_F = `#version 300 es
    precision highp float; in vec3 vN, vP, vL; in vec2 vM; out vec4 o;
    uniform vec3 uMetal, uDark, uHot, uBg; uniform float uShow, uNight, uT;
    float h(vec3 p){ p=fract(p*vec3(.1031,.103,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
    void main(){
      if(h(floor(vL*90.)) > uShow) discard;
      vec3 N=normalize(vN), V=normalize(-vP); if(dot(N,V)<0.) N=-N;
      vec3 L=normalize(vec3(-.45,.85,.6)); float d=dot(N,L)*.5+.5, s=pow(max(dot(N,normalize(L+V)),0.),60.), f=pow(1.-max(dot(N,V),0.),3.);
      vec3 c=mix(uMetal,uDark,vM.y);
      c*=mix(.62+.42*d, .38+.75*d*d, uNight);
      c+=s*mix(.22,.35,uNight)+f*mix(uBg*.10,uHot*.10,uNight);
      float beat=.82+.18*sin(uT*2.2+vL.x*7.+vL.y*5.);
      c=mix(c, uHot*(.72+.4*d)*beat+s*.25, vM.x);
      o=vec4(c,1.);
    }`;
  const POINT_V = `#version 300 es
    layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 m;
    layout(location=3) in vec3 p2; layout(location=4) in vec3 n2; layout(location=5) in vec3 m2;
    uniform mat4 uP, uA, uB; uniform vec2 uOff; uniform float uK, uPx, uNight, uCalm; uniform vec3 uInk, uHot; out vec4 vC; ${TURN}
    float h(float x){ return fract(sin(x*12.9898)*43758.5453); }
    void main(){
      float id=float(gl_VertexID), r=h(id), r2=h(id+.37), r3=h(id+.71);
      // The change sweeps across the object, so one takes shape as the other leaves.
      float order=clamp(.5+p.x*.3,0.,1.)*.62+r*.38, k=clamp(uK*3.-order*2.,0.,1.); k=k*k*k*(k*(k*6.-15.)+10.);
      vec3 a=p,na=n,b=p2,nb=n2; turn(a,na,m.z); turn(b,nb,m2.z);
      vec3 A=(uA*vec4(a,1.)).xyz, B=(uB*vec4(b,1.)).xyz, w=mix(A,B,k);
      float fly=sin(k*3.14159);
      vec3 swirl=vec3(sin(w.y*2.1+r*6.3+uT*.5),cos(w.x*1.9+r2*6.3+uT*.4),sin(w.x*1.4+w.y*1.7+r3*6.3));
      w+=swirl*fly*(.05+.26*r2*r2)*uCalm;
      vec3 N=normalize(mix(mat3(uA)*na,mat3(uB)*nb,k)+1e-4); vec2 mm=mix(m.xy,m2.xy,k); float heat=max(mm.x,fly*step(.86,r3));
      vec3 V=normalize(-w); float lit=dot(N,normalize(vec3(-.45,.85,.6)))*.5+.5, edge=pow(1.-abs(dot(N,V)),2.);
      float ink=mix(pow(1.-lit,1.6)*1.1+edge*.45+.16, lit*lit*.95+edge*.55+.1, uNight);
      ink=max(ink, max(-mm.y,0.)*.72);
      ink=mix(ink, .75, fly);
      float beat=.7+.3*sin(uT*2.6+r*6.3);
      vC=vec4(mix(uInk,uHot,smoothstep(.2,.6,heat)), clamp(mix(ink,1.*beat,heat),0.,1.));
      // On graphite parts the ink would vanish, so those points turn light.
      vC.rgb=mix(vC.rgb, vec3(.82,.86,.86), max(mm.y,0.)*(1.-uNight)*(1.-fly)*(1.-heat)*.8);
      gl_Position=uP*vec4(w+V*.012,1.); gl_Position.xy+=uOff*gl_Position.w;
      gl_PointSize=uPx*(.7+.9*ink+heat*.7)*(.7+.6*r2)*(6.4/max(1.,-w.z));
    }`;
  const POINT_F = `#version 300 es
    precision mediump float; in vec4 vC; out vec4 o;
    void main(){ float d=length(gl_PointCoord-.5); float a=vC.a*(1.-smoothstep(.34,.5,d)); if(a<.02) discard; o=vec4(vC.rgb*a,a); }`;
  const SHADE_V = `#version 300 es
    uniform mat4 uP; uniform vec2 uOff; uniform float uY, uW; out vec2 q;
    void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; gl_Position=uP*vec4(q.x*uW,uY,-6.4+q.y*uW*.62,1.); gl_Position.xy+=uOff*gl_Position.w; }`;
  const SHADE_F = `#version 300 es
    precision mediump float; in vec2 q; uniform float uShow; out vec4 o; void main(){ float d=length(q), a=pow(max(0.,1.-d),1.7)*.34*uShow; o=vec4(vec3(.09,.11,.12)*a,a); }`;

  // ---------- one stage ----------
  const DIST = 6.4, FOV = 0.5;
  const COUNT = innerWidth < 800 ? 18000 : 46000;
  const built = {};
  const build = (name) => built[name] || (built[name] = (() => { const g = MAKE[name](); return { mesh: g.v.length ? g.mesh() : null, points: g.points(COUNT) }; })());

  class Stage {
    constructor(root) {
      this.root = root; this.box = root.querySelector('.stage');
      this.chaps = [...root.querySelectorAll('[data-scene].chap')].map((el) => ({ el, scene: el.dataset.scene, theme: THEMES[el.dataset.theme || 'cold'], text: el.querySelector('.chap-in') }));
      this.pins = [...root.querySelectorAll('.pin')].map((el) => ({ el, scene: el.dataset.scene, at: el.dataset.at.split(',').map(Number) }));
      this.canvas = document.createElement('canvas'); this.box.prepend(this.canvas);
      const gl = this.gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
      if (!gl) { this.canvas.remove(); root.classList.add('no-gl'); return; }
      this.mouse = [0, 0]; this.lean = [0, 0]; this.born = null; this.k = null;
      this.setup();
      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); });
      root.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') this.mouse = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; }, { passive: true });
      new ResizeObserver(() => { this.resize(); if (still) this.draw(performance.now()); }).observe(this.box);
      new IntersectionObserver((en) => { this.seen = en[en.length - 1].isIntersecting; if (this.seen) wake(); }, { rootMargin: '20% 0px' }).observe(root);
      root.classList.add('has-gl');
    }
    program(v, f) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; }
    setup() {
      const gl = this.gl; this.solid = this.program(SOLID_V, SOLID_F); this.point = this.program(POINT_V, POINT_F); this.shade = this.program(SHADE_V, SHADE_F);
      this.bufs = {}; this.vao = gl.createVertexArray(); this.empty = gl.createVertexArray(); this.resize();
    }
    buffers(name) {
      const gl = this.gl; if (this.bufs[name]) return this.bufs[name];
      const d = build(name), put = (a) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return b; };
      return (this.bufs[name] = { mesh: d.mesh && put(d.mesh), n: d.mesh ? d.mesh.length / 9 : 0, points: put(d.points) });
    }
    resize() {
      const r = this.box.getBoundingClientRect(); this.w = r.width; this.h = r.height; if (!this.w) return;
      const dpr = Math.min(devicePixelRatio || 1, this.w < 800 ? 2 : 1.75); this.dpr = dpr; this.canvas.width = Math.round(this.w * dpr); this.canvas.height = Math.round(this.h * dpr);
      const f = 1 / Math.tan(FOV / 2), a = this.w / this.h, n = 1, z = 20; this.P = new Float32Array([f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]);
      // Wide: the object sits right of the text. Narrow: above it.
      const wide = this.w >= 900; this.off = wide ? [0.43, 0] : [0, 0.42]; this.fit = wide ? Math.min(1, a * 0.68) : Math.min(0.7, a * 0.92);
      // Sub-page heads give a narrow stage only the space above the title.
      if (!wide && this.root.matches('.page-head')) { this.off = [0, -0.04]; this.fit = Math.min(0.86, a * 0.84); }
      this.pins.forEach((p) => { p.w = p.el.offsetWidth; p.h = p.el.offsetHeight; });
    }
    hold(name, t, turn) {
      const s = SCENES[name], [mx, my] = this.lean, idle = still ? 0 : 1;
      return all(move(0, 0, -DIST), rotX(s.x + my * 0.07 + Math.sin(t * 0.5) * 0.015 * idle), rotY(s.y + mx * 0.13 + turn * 0.4 + Math.sin(t * 0.37) * 0.03 * idle + (s.spin || 0) * t * idle), rotZ(s.z || 0), size(s.s * this.fit));
    }
    // Which two chapters are on screen, and how far between them we are.
    where() {
      const H = innerHeight; let i = 0; const top = this.chaps.map((c) => c.el.getBoundingClientRect().top);
      while (i < this.chaps.length - 1 && top[i + 1] < H) i++;
      const k = i ? clamp(1 - top[i] / H) : 1; return { i, k, top, H };
    }
    draw(now) {
      const gl = this.gl; if (!gl || this.lost || !this.w) return;
      if (this.born === null) this.born = now;
      const t = still ? 2 : now / 1000, { i, k, top, H } = this.where();
      const to = this.chaps[i], from = i ? this.chaps[i - 1] : null;
      // First sight: loose points come together.
      const intro = still ? 1 : clamp((now - this.born) / 2400), entering = i === 0 && intro < 1;
      const a = from && k < 1 ? from.scene : entering ? 'loose' : to.scene, b = to.scene, K = from && k < 1 ? (still ? (k > 0.5 ? 1 : 0) : smooth(0.08, 0.92, k)) : entering ? 1 - (1 - intro) ** 2.2 : 1;
      this.lean[0] += (this.mouse[0] - this.lean[0]) * 0.05; this.lean[1] += (this.mouse[1] - this.lean[1]) * 0.05;
      const turnOf = (n) => clamp(-top[n] / H, -1, 1.5), A = this.hold(a, t, from && k < 1 ? turnOf(i - 1) : 0), B = this.hold(b, t, turnOf(i));
      const T0 = from && k < 1 ? from.theme : to.theme, tk = smooth(0.45, 0.55, k), th = {}; for (const c in to.theme) th[c] = Array.isArray(to.theme[c]) ? to.theme[c].map((v, j) => mix(T0[c][j], v, tk)) : mix(T0[c], to.theme[c], tk);
      this.bg = th.bg.map((v) => Math.round(v * 255)).join(' '); this.root.style.setProperty('--stage', `rgb(${this.bg})`);

      this.night = th.night > 0.5 ? (th.bg[0] > 0.5 ? 'on-hot' : 'on-night') : '';

      const ba = this.buffers(a), bb = this.buffers(b);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const off = this.off, layout = (base) => { for (let j = 0; j < 3; j++) { gl.enableVertexAttribArray(base + j); gl.vertexAttribPointer(base + j, 3, gl.FLOAT, false, 36, j * 12); } };

      // floor shadow
      const shadow = (name, show) => { const s = SCENES[name]; if (s.floor === undefined || show <= 0) return; const { p, u } = this.shade; gl.useProgram(p); gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST); gl.uniformMatrix4fv(u.uP, false, this.P); gl.uniform2fv(u.uOff, off); gl.uniform1f(u.uY, (s.floor - 0.06) * this.fit); gl.uniform1f(u.uW, 2.3 * this.fit); gl.uniform1f(u.uShow, show * (1 - th.night)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      const outK = a === b ? 0 : 1 - smooth(0.02, 0.34, K), inK = smooth(0.66, 0.98, K);
      if (a !== b) shadow(a, outK); shadow(b, inK);

      // solid bodies, present only while the points are at rest on them
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
      const body = (buf, M, show, name) => { if (!buf.mesh || show <= 0) return; if (name === 'globe') { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); } else gl.disable(gl.CULL_FACE); const { p, u } = this.solid; gl.useProgram(p); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf.mesh); layout(0); for (let j = 3; j < 6; j++) gl.disableVertexAttribArray(j); gl.uniformMatrix4fv(u.uP, false, this.P); gl.uniformMatrix4fv(u.uM, false, M); gl.uniform2fv(u.uOff, off); gl.uniform1f(u.uT, t); gl.uniform1f(u.uShow, show >= 0.999 ? 2 : show); gl.uniform1f(u.uNight, th.night); gl.uniform3fv(u.uMetal, th.metal); gl.uniform3fv(u.uDark, th.dark); gl.uniform3fv(u.uHot, th.hot); gl.uniform3fv(u.uBg, th.bg); gl.drawArrays(gl.TRIANGLES, 0, buf.n); };
      if (a !== b) body(ba, A, outK, a); body(bb, B, inK, b);

      // the points
      gl.enable(gl.BLEND); gl.depthMask(false);
      { const { p, u } = this.point; gl.useProgram(p); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, ba.points); layout(0); gl.bindBuffer(gl.ARRAY_BUFFER, bb.points); layout(3); gl.uniformMatrix4fv(u.uP, false, this.P); gl.uniformMatrix4fv(u.uA, false, A); gl.uniformMatrix4fv(u.uB, false, B); gl.uniform2fv(u.uOff, off); gl.uniform1f(u.uT, t); gl.uniform1f(u.uK, a === b ? 1 : K); gl.uniform1f(u.uPx, this.dpr * clamp(this.h / 620, 0.9, 1.5) * 1.35); gl.uniform1f(u.uNight, th.night); gl.uniform1f(u.uCalm, still ? 0 : 1); gl.uniform3fv(u.uInk, th.ink); gl.uniform3fv(u.uHot, th.hot); gl.drawArrays(gl.POINTS, 0, COUNT); }
      gl.depthMask(true);

      // text: each chapter hands over to the next
      if (this.chaps.length > 1) this.chaps.forEach((c, n) => { if (!c.text) return; const inn = n ? smooth(0.52, 0.2, top[n] / H) : 1, out = n < top.length - 1 ? smooth(0.62, 0.9, top[n + 1] / H) : 1, o = inn * out; c.text.style.opacity = o.toFixed(3); c.text.style.visibility = o < 0.02 ? 'hidden' : 'visible'; });

      // labels tied to the object
      for (const q of this.pins) {
        const o = q.scene === b ? inK * (this.chaps[i + 1] ? smooth(0.75, 1, top[i + 1] / H) : 1) : 0; q.el.style.opacity = o; if (!o) continue;
        const c = apply(this.P, apply(B, q.at)), x = ((c[0] / c[3] + off[0]) * 0.5 + 0.5) * this.w, y = (0.5 - (c[1] / c[3] + off[1]) * 0.5) * this.h;
        const left = x + q.w + 60 > this.w; q.el.classList.toggle('left', left); q.el.style.transform = `translate(${(left ? x - q.w + 1 : x - 1).toFixed(1)}px, ${(y - q.h - 30).toFixed(1)}px)`;
      }
    }
    // Build what comes next before the reader reaches it.
    warm() { for (const c of this.chaps) if (!this.bufs[c.scene]) { this.buffers(c.scene); return true; } return false; }
  }

  const stages = roots.map((r) => { try { return new Stage(r); } catch (err) { console.warn('field:', err.message); r.classList.add('no-gl'); r.querySelector('canvas')?.remove(); return null; } }).filter((s) => s && s.gl);
  // The nav takes its colours from whatever stage is behind it.
  const nav = document.querySelector('.nav'); let was = '', wasBg = '';
  const tone = () => { if (!nav) return; const s = stages.find((q) => { const r = q.root.getBoundingClientRect(); return r.top < 40 && r.bottom > 40; }), now = (s && s.night) || '', bg = s && s.bg ? `rgb(${s.bg} / .86)` : ''; if (bg !== wasBg) { wasBg = bg; if (bg) nav.style.setProperty('--nav-bg', bg); else nav.style.removeProperty('--nav-bg'); } if (now === was) return; if (was) nav.classList.remove(was); if (now) nav.classList.add(now); was = now; };
  addEventListener('scroll', tone, { passive: true });
  let running = false;
  const loop = (now) => { running = false; let any = false; for (const s of stages) if (s.seen && !document.hidden) { s.draw(now); any = true; }
    tone(); if (any && !still) wake(); };
  function wake() { if (!running) { running = true; requestAnimationFrame(loop); } }
  if (still) addEventListener('scroll', wake, { passive: true });
  document.addEventListener('visibilitychange', wake);
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 60));
  const warm = () => { for (const s of stages) if (s.warm()) { idle(warm); return; } };
  addEventListener('load', () => setTimeout(() => idle(warm), 400));
})();
