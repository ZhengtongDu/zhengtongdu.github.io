"use strict";

// One set of particles for the whole page. Each section owns a .stage element; the particles
// draw that section's figure inside it and travel to the next stage as the page scrolls.
// Figures are computed on the CPU every frame, the blend between two figures runs in the shader.
(() => {
  const root = document.documentElement;
  const canvas = document.getElementById("field");
  const stages = [...document.querySelectorAll("[data-figure]")];
  const spaces = stages.map(stage => stage.querySelector(".space") || stage);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) { root.classList.add("no-field"); return; }

  const compact = Math.min(innerWidth, screen.width) < 700 || (navigator.hardwareConcurrency || 4) <= 2;
  const N = compact ? 8000 : 15000;
  const STRIDE = 6; // x, y, tone, alpha, size, unused
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };

  let state = 20261222;
  function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const seed = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    seed[3 * i] = .45 * i / N + .55 * random();
    seed[3 * i + 1] = random();
    seed[3 * i + 2] = random();
  }
  const s1 = i => seed[3 * i + 1];
  const s2 = i => seed[3 * i + 2];

  function put(out, i, x, y, tone, alpha, size) {
    const j = i * STRIDE;
    out[j] = x; out[j + 1] = y; out[j + 2] = tone; out[j + 3] = alpha; out[j + 4] = size;
  }

  /* ---------- Hopf fibration ---------- */
  function hopf() {
    const F = 30;
    const heat = new Float32Array(F), circles = new Float32Array(F * 9);
    let first = 4, wait = 7;
    const partner = () => (first + 13) % F;
    heat[first] = heat[partner()] = 1;

    // Stereographic image of the point at angle psi on the fibre over b, a point of the 2-sphere.
    function point(b, psi) {
      const c = Math.sqrt((1 + b[2]) / 2), s = Math.sqrt((1 - b[2]) / 2), phi = Math.atan2(b[1], b[0]);
      const k = 1 / (1 - s * Math.sin(psi));
      return [k * c * Math.cos(psi + phi), k * c * Math.sin(psi + phi), k * s * Math.cos(psi)];
    }
    const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

    // Every fibre projects to a circle. Three points give its centre and two orthogonal radii.
    function circle(b) {
      const A = point(b, 0), u = minus(point(b, TAU / 3), A), v = minus(point(b, 2 * TAU / 3), A);
      const n = cross(u, v), nn = dot(n, n), uu = dot(u, u), vv = dot(v, v);
      const p = cross(v, n), q = cross(n, u);
      const centre = [0, 1, 2].map(m => A[m] + (uu * p[m] + vv * q[m]) / (2 * nn));
      const e = minus(A, centre), f = cross(n, e).map(x => x / Math.sqrt(nn));
      return [centre, e, f];
    }
    return {
      act() { first = (first + 7) % F; wait = 7; if (!running()) { heat.fill(0); heat[first] = heat[partner()] = 1; } },
      fill(out, t, dt, box, view) {
        wait -= dt;
        if (wait < 0) this.act();
        const yaw = view.pan + .12 * t, pitch = clamp(view.tilt + .82 + .16 * Math.sin(.3 * t), -1.5, 1.5);
        const ca = Math.cos(yaw), sa = Math.sin(yaw), cb = Math.cos(pitch), sb = Math.sin(pitch);
        const sway = .3 * Math.sin(.35 * t), cs = Math.cos(sway), ss = Math.sin(sway);
        const k = Math.min(box.w, box.h) / 4.7;
        for (let j = 0; j < F; j++) {
          heat[j] += ((j === first || j === partner() ? 1 : 0) - heat[j]) * (1 - Math.exp(-dt * 3));
          const a = j * TAU / F, h = .2, r = Math.sqrt(1 - h * h);
          const x = r * Math.cos(a), y = r * Math.sin(a);
          circle([x * cs - h * ss, y, x * ss + h * cs]).forEach(([px, py, pz], m) => {
            const u = px * ca + py * sa, d = py * ca - px * sa;
            circles[9 * j + 3 * m] = u;
            circles[9 * j + 3 * m + 1] = d * sb - pz * cb;
            circles[9 * j + 3 * m + 2] = d * cb + pz * sb;
          });
        }
        for (let i = 0; i < N; i++) {
          const place = i * F / N, j = Math.floor(place), c = 9 * j;
          const a = (place - j) * TAU + .16 * t, x = Math.cos(a), y = Math.sin(a);
          const near = circles[c + 2] + x * circles[c + 5] + y * circles[c + 8];
          const p = k * (1 + near * .045), front = clamp(.5 + near / 3.6);
          out[i * STRIDE] = box.x + p * (circles[c] + x * circles[c + 3] + y * circles[c + 6]);
          out[i * STRIDE + 1] = box.y + p * (circles[c + 1] + x * circles[c + 4] + y * circles[c + 7]);
          out[i * STRIDE + 2] = heat[j] + (1 - heat[j]) * .42 * (1 - front);
          out[i * STRIDE + 3] = heat[j] * (.65 + .35 * front) + (1 - heat[j]) * (.2 + .75 * front * front);
          out[i * STRIDE + 4] = 1.45 + .5 * front + 1.1 * heat[j];
        }
      }
    };
  }

  /* ---------- Ulam spiral starting at 41 ---------- */
  function ulam(stage) {
    const SIDE = 45, TOTAL = SIDE * SIDE, START = 41;
    const ticker = stage.querySelector(".ticker");
    const isPrime = n => { for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return n > 1; };
    const cells = [];
    let x = 0, y = 0, dx = 1, dy = 0, run = 1, left = 1, turns = 0;
    for (let k = 0; k < TOTAL; k++) {
      const m = Math.round((Math.sqrt(4 * k + 1) - 1) / 2);
      cells.push({ x, y, k, prime: isPrime(START + k), m: m * (m + 1) === k ? m : -1 });
      x += dx; y += dy;
      if (--left === 0) {
        [dx, dy] = [dy, -dx];
        if (++turns % 2 === 0) run++;
        left = run;
      }
    }
    const cellOf = new Uint16Array(N), radius = new Float32Array(N);
    let used = 0;
    const assign = (k, count) => {
      for (let j = 0; j < count && used < N; j++) {
        cellOf[used] = k;
        radius[used++] = count === 1 ? 0 : Math.sqrt((j + .5) / count);
      }
    };
    const diagonal = cells.filter(c => c.m >= 0 && c.m <= 40);
    const primes = cells.filter(c => c.prime && !(c.m >= 0 && c.m <= 40));
    for (const c of diagonal) assign(c.k, c.m === 40 ? 200 : compact ? 34 : 60);
    for (const c of cells) if (!c.prime && c.m !== 40) assign(c.k, 1);
    const rest = N - used;
    primes.forEach((c, i) => assign(c.k, Math.floor((i + 1) * rest / primes.length) - Math.floor(i * rest / primes.length)));

    let clock = reduced.matches ? 40 : 0;
    let shown = -1;
    return {
      act() { if (running()) clock = 0; },
      fill(out, t, dt, box, view) {
        clock += dt * (clock < 40 ? 4.2 : 1);
        if (clock > 47) clock = 0;
        const n = Math.min(40, Math.floor(clock)), front = n * (n + 1);
        if (n !== shown) {
          shown = n;
          const value = n * n + n + START;
          ticker.textContent = "n = " + n + "  →  " + value + (n === 40 ? " = 41 × 41" : "");
          stage.classList.toggle("failed", n === 40);
        }
        const c = Math.min(box.w, box.h) / (SIDE + 1);
        const yaw = view.pan + .16 * Math.sin(.4 * t), pitch = view.tilt + .14 * Math.cos(.33 * t);
        const ca = Math.cos(yaw), cb = Math.cos(pitch), sa = Math.sin(yaw), sb = Math.sin(pitch);
        for (let i = 0; i < N; i++) {
          const q = cells[cellOf[i]], a = s1(i) * TAU + t * .7;
          const lit = q.k <= front;
          let r = 0, tone = .12, alpha = lit ? .42 : .16, size = 1.7;
          if (q.m === 40) {
            const age = clamp((clock - 40) / .8);
            r = lit ? (.42 + 1.5 * smooth(age)) * (.9 + .1 * radius[i]) : .3 * radius[i];
            tone = .5; alpha = lit ? .9 : .3; size = 1.9;
          } else if (q.m >= 0 && q.m < 40) {
            const pop = lit ? 1 + 1.1 * Math.exp(-(clock - q.m) * 1.1) : 1;
            r = .4 * radius[i] * pop; tone = lit ? 1 : .12; alpha = lit ? .95 : .3; size = 2.3;
          } else if (q.prime) {
            r = .2 * radius[i]; alpha = lit ? .8 : .3; size = 2.5;
          }
          const px = q.x + r * Math.cos(a), py = q.y + r * Math.sin(a);
          const p = c * (1 - (px * sa - py * sb) * .006);
          put(out, i, box.x + px * ca * p, box.y - (py * cb + px * sa * sb) * p, tone, alpha, size);
        }
      }
    };
  }

  /* ---------- Two quantifiers trading places ---------- */
  function quantifiers(stage) {
    const words = ["∀𝑛", "∃𝑝", "𝑛 < 𝑝"];
    const group = new Uint8Array(N), gx = new Float32Array(N), gy = new Float32Array(N);
    let ready = false;
    function sample() {
      const pad = document.createElement("canvas");
      pad.width = 700; pad.height = 260;
      const c = pad.getContext("2d", { willReadFrequently: true });
      c.font = '180px "STIX Math", "STIX Two Math", "Cambria Math", serif';
      c.textAlign = "center";
      const lists = words.map(word => {
        c.clearRect(0, 0, 700, 260);
        c.fillText(word, 350, 180);
        const data = c.getImageData(0, 0, 700, 260).data, list = [];
        for (let y = 0; y < 260; y++) for (let x = 0; x < 700; x++) {
          if (data[4 * (y * 700 + x) + 3] > 120) list.push([(x - 350) / 180, (y - 120) / 180]);
        }
        return list;
      });
      const total = lists.reduce((a, l) => a + l.length, 0);
      if (!total) return;
      let i = 0;
      lists.forEach((list, g) => {
        const end = g === 2 ? N : i + Math.round(N * list.length / total);
        for (; i < end; i++) {
          const [x, y] = list[Math.floor(random() * list.length)] || [0, 0];
          group[i] = g;
          gx[i] = x + (random() - .5) / 180;
          gy[i] = y + (random() - .5) / 180;
        }
      });
      ready = true;
      invalidate();
    }
    document.fonts.load('180px "STIX Math"', "∀∃𝑛𝑝<").then(sample, sample);

    let swapped = false, q = 0, wait = 6;
    function swap() {
      swapped = !swapped;
      wait = 6;
      stage.classList.toggle("alt", swapped);
      if (!running()) q = swapped ? 1 : 0;
    }
    return {
      act: swap,
      fill(out, t, dt, box) {
        wait -= dt;
        if (wait < 0) swap();
        q = swapped ? Math.min(1, q + dt / 1.3) : Math.max(0, q - dt / 1.3);
        const e = smooth(q), lift = Math.sin(Math.PI * e);
        const fs = Math.min(box.w / 3.3, box.h / 2.5);
        const broken = smooth((q - .7) / .3);
        for (let i = 0; i < N; i++) {
          const g = group[i];
          let x = gx[i], y = gy[i], tone = .5;
          if (g < 2) {
            const dir = g ? -1 : 1;
            x += dir * (-.78 + 1.56 * e);
            y += -.56 - dir * lift * .52;
            tone = g;
          } else {
            // The inequality comes apart when the order of the quantifiers makes it false.
            const a = s1(i) * TAU + t * (.5 + s2(i));
            const r = broken * s2(i) * s2(i) * .42;
            x += r * Math.cos(a); y += .62 + r * Math.sin(a);
          }
          const w = .009 * Math.sin(3 * t + 7 * x + TAU * s1(i));
          put(out, i, box.x + (x + w) * fs, box.y + (y + w) * fs, ready ? tone : .5,
            ready ? .82 : 0, 1.55 + .5 * s2(i));
        }
      }
    };
  }

  /* ---------- r^(2/3) sin(2θ/3) on an L-shaped domain ---------- */
  function corner(stage) {
    const L = compact ? 8 : 11;
    const rim = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
    const id = (s, i, j) => s * (L + 1) * (L + 2) / 2 + i * (i + 1) / 2 + j;
    const nodes = [], edges = [];
    for (let s = 0; s < 6; s++) {
      for (let i = 0; i <= L; i++) for (let j = 0; j <= i; j++) {
        const f = i ? j / i : 0;
        nodes.push([i / L, rim[s][0] + f * (rim[s + 1][0] - rim[s][0]), rim[s][1] + f * (rim[s + 1][1] - rim[s][1])]);
        if (i && j < i) {
          edges.push([id(s, i, j), id(s, i, j + 1)], [id(s, i - 1, j), id(s, i, j + 1)]);
          if (j > 0 || s === 0) edges.push([id(s, i - 1, j), id(s, i, j)]);
        }
      }
    }
    const P = new Float32Array(nodes.length * 4);
    let graded = false, grade = 0, wait = 5;
    function toggle() {
      graded = !graded;
      wait = 7;
      stage.classList.toggle("alt", graded);
      if (!running()) grade = graded ? 1 : 0;
    }
    return {
      act: toggle,
      fill(out, t, dt, box, view) {
        wait -= dt;
        if (wait < 0) toggle();
        grade += ((graded ? 1 : 0) - grade) * (1 - Math.exp(-dt * 2.2));
        const power = 1 + 1.1 * grade;
        const yaw = view.pan - .65 + .5 * Math.sin(.25 * t), pitch = clamp(view.tilt + .72, .05, 1.5);
        const ca = Math.cos(yaw), sa = Math.sin(yaw), cb = Math.cos(pitch), sb = Math.sin(pitch);
        const k = Math.min(box.w / 2.75, box.h / 2.6);
        nodes.forEach(([rho, bx, by], n) => {
          const f = rho ** power, x = f * bx, y = f * by;
          let a = Math.atan2(y, x);
          if (a < -1e-9) a += TAU;
          const z = Math.cbrt(x * x + y * y) * Math.sin(2 * a / 3);
          const d = y * ca - x * sa, u = x * ca + y * sa, h = .8 * z - .35;
          const p = k * (1 - (d * cb - h * sb) * .1);
          // Seen from above: larger d lies farther away, so it moves up the screen.
          P[4 * n] = u * p; P[4 * n + 1] = -(d * sb + h * cb) * p;
          P[4 * n + 2] = z / 1.1; P[4 * n + 3] = -(d * cb - h * sb);
        });
        for (let i = 0; i < N; i++) {
          const place = i * edges.length / N, e = edges[Math.floor(place)];
          const f = (place % 1 + .06 * t) % 1, a = 4 * e[0], b = 4 * e[1];
          const z = P[a + 2] + f * (P[b + 2] - P[a + 2]);
          const near = P[a + 3];
          const wave = .5 + .5 * Math.sin(9 * z - 1.8 * t);
          put(out, i, box.x + P[a] + f * (P[b] - P[a]), box.y + P[a + 1] + f * (P[b + 1] - P[a + 1]),
            clamp(z), clamp(.52 + .2 * near + .28 * wave), 1.35 + .3 * near + .45 * wave);
        }
      }
    };
  }

  /* ---------- No particles over the geometry figure ---------- */
  function none() {
    return {
      act() {},
      fill(out, t, dt, box) {
        for (let i = 0; i < N; i++) {
          const a = s1(i) * TAU, r = .75 * Math.sqrt(s2(i));
          put(out, i, box.x + r * box.w * Math.cos(a), box.y + r * box.h * Math.sin(a), .3, 0, 1);
        }
      }
    };
  }

  /* ---------- 穿过画面的长胶片 ---------- */
  // 粒子固定在胶片上，胶片沿一条空间曲线前进。长度以胶片的半宽为单位，纵轴向下，深度向远处增大。
  function film() {
    const M = 200, STEP = 10, PITCH = 2.9, HOLES = 8, LENS = 5, PIVOT = 9;
    // 曲线经过的位置：横向按视口半宽，纵向和胶片半宽按图框高度。首尾都在视口以外。
    const wide = [[-1.25, -.2, .17], [-.42, .1, .29], [.16, -.14, .19], [.62, -.03, .27], [1.45, .04, .44]];
    const tall = [[-1.4, -.34, .1], [-.15, -.32, .115], [.62, -.17, .15], [.3, .12, .21], [-1.7, .2, .29]];
    const strip = new Float32Array(N * 6); // 沿片长的位置、横向位置、离开片面的距离、暖色、透明度、粒径增量
    const raw = new Float32Array((M + 1) * 4); // 曲线上的点和累计长度
    const rail = new Float32Array((M + 1) * STEP); // 等距的点、片宽方向、法向和受光
    let count = 0, size = "", focal = 1;

    // 半宽 a、半高 b 的矩形轮廓，r 从 0 到 1 绕行一周。
    function outline(r, a, b) {
      let d = r * 4 * (a + b);
      if (d < 2 * a) return [d - a, -b];
      d -= 2 * a;
      if (d < 2 * b) return [a, d - b];
      d -= 2 * b;
      return d < 2 * a ? [a - d, b] : [-a, b - d + 2 * a];
    }
    const inHole = (x, y) => Math.abs(Math.abs(y) - .8) < .11 &&
      Math.abs((x / PITCH + .5) * HOLES % 1 - .5) * PITCH / HOLES < .1;

    // 每个画格拍的是同一片空间，取景逐格移动，首尾相接。
    function build() {
      const per = N / count;
      for (let i = 0; i < N; i++) {
        const id = Math.floor(i / per), part = i / per - id, turn = TAU * id / count;
        const horizon = .1 * Math.cos(turn) - .05;
        let x, y, lift = 0, warm = 0, alpha = .8, extra = 0;
        if (part < .13) { // 两条片边
          const w = part / .13 * 2;
          x = (w % 1 - .5) * PITCH; y = w < 1 ? -1 : 1;
        } else if (part < .4) { // 齿孔
          const w = (part - .13) / .27 * 2 * HOLES, n = Math.floor(w), [a, b] = outline(w - n, .085, .095);
          x = (((n >> 1) + .5) / HOLES - .5) * PITCH + a; y = (n % 2 ? .8 : -.8) + b;
          alpha = .95; extra = .15;
        } else if (part < .6) { // 画格边框
          [x, y] = outline((part - .4) / .2, 1.32, .6);
        } else if (part < .73) { // 被摄的圆，远近和左右随取景改变
          const r = (.2 - .08 * Math.cos(turn)) * Math.sqrt(random()), a = TAU * random();
          x = .62 * Math.sin(turn) + r * Math.cos(a); y = horizon + .1 + r * Math.sin(a);
          warm = 1; alpha = .9;
        } else if (part < .87) { // 地平线和向灭点汇聚的地面线
          const n = Math.floor(8 * random());
          alpha = .5;
          if (n < 2) {
            x = 2.6 * (random() - .5); y = horizon;
          } else {
            const from = -.4 * Math.sin(turn), span = (n - 4.5) * .95 - from;
            const reach = Math.min(1, (1.3 - Math.sign(span) * from) / Math.abs(span));
            const d = reach * (.12 + .88 * random());
            x = from + span * d; y = horizon - (.6 + horizon) * d;
          }
        } else { // 片基上的微粒，避开齿孔
          do { x = PITCH * (random() - .5); y = 2 * random() - 1; } while (inHole(x, y));
          lift = .3 * (random() - .5); alpha = .24;
        }
        strip.set([id + .5 + x / PITCH, y, lift, warm, alpha, extra], 6 * i);
      }
    }

    // 求出这一刻的胶片曲面，返回曲线长度。pan 是机位横移，远近两端朝相反方向移动。
    function bend(box, t, pan) {
      const keys = width < 1.7 * box.h ? tall : wide, near = keys[keys.length - 1][2];
      focal = LENS * near * box.h;
      const points = keys.map(([x, y, k]) => {
        const depth = LENS * near / k;
        return [x * width / (2 * k * box.h) + pan * (depth - PIVOT), y / k, depth];
      });
      // Catmull-Rom 曲线
      for (let j = 0; j <= M; j++) {
        const q = j / M * (points.length - 1), g = Math.min(Math.floor(q), points.length - 2), f = q - g;
        const b = points[g], c = points[g + 1], a = points[g - 1] || b, d = points[g + 2] || c, o = 4 * j;
        for (let m = 0; m < 3; m++) {
          raw[o + m] = b[m] + .5 * f * (c[m] - a[m] + f * (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]
            + f * (3 * (b[m] - c[m]) + d[m] - a[m])));
        }
        raw[o + 3] = j ? raw[o - 1] + Math.hypot(raw[o] - raw[o - 4], raw[o + 1] - raw[o - 3], raw[o + 2] - raw[o - 2]) : 0;
      }
      // 按弧长重新取点，画格沿途不会被拉长。
      const length = raw[4 * M + 3];
      for (let j = 0, m = 0; j <= M; j++) {
        const goal = length * j / M;
        while (m < M - 1 && raw[4 * m + 7] < goal) m++;
        const f = (goal - raw[4 * m + 3]) / (raw[4 * m + 7] - raw[4 * m + 3]);
        for (let n = 0; n < 3; n++) rail[STEP * j + n] = raw[4 * m + n] + f * (raw[4 * m + 4 + n] - raw[4 * m + n]);
      }
      for (let j = 0; j <= M; j++) {
        const o = STEP * j, p = STEP * Math.max(0, j - 1), n = STEP * Math.min(M, j + 1);
        let tx = rail[n] - rail[p], ty = rail[n + 1] - rail[p + 1], tz = rail[n + 2] - rail[p + 2];
        const l = Math.hypot(tx, ty, tz);
        tx /= l; ty /= l; tz /= l;
        // 片宽方向取与切线垂直的向上方向，再绕切线缓缓扭转。
        const up = Math.hypot(tx, tz), wx = ty * tx / up, wy = (ty * ty - 1) / up, wz = ty * tz / up;
        const nx = ty * wz - tz * wy, ny = tz * wx - tx * wz, nz = tx * wy - ty * wx;
        const roll = .42 * Math.sin(6 * j / M - .3 * t), c = Math.cos(roll), s = Math.sin(roll);
        rail[o + 3] = wx * c + nx * s; rail[o + 4] = wy * c + ny * s; rail[o + 5] = wz * c + nz * s;
        rail[o + 6] = nx * c - wx * s; rail[o + 7] = ny * c - wy * s; rail[o + 8] = nz * c - wz * s;
        // 光从左上方照来，转折处自然变暗。
        rail[o + 9] = .3 + .7 * Math.abs(.45 * rail[o + 6] + .35 * rail[o + 7] + .82 * rail[o + 8]);
      }
      return length;
    }
    const mix = (o, f, m) => rail[o + m] + f * (rail[o + STEP + m] - rail[o + m]);

    // 滚动会带动机位和走片。暂停时 dt 为 0，画面停在原处。
    let drift = 0;
    return {
      act() {},
      fill(out, t, dt, box) {
        drift += (clamp((box.y - .45 * innerHeight) / innerHeight, -1, 1) - drift) * (1 - Math.exp(-dt * 6));
        const length = bend(box, t, .035 * Math.sin(.21 * t) + .03 * drift);
        // 尺寸改变后重新确定画格数，保持画格的宽高比。
        const now = width + "x" + Math.round(box.h);
        if (now !== size) {
          size = now;
          const fit = clamp(Math.round(length / PITCH), 5, 14);
          if (fit !== count) { count = fit; build(); }
        }
        const shift = .2 * t - .6 * drift;
        for (let i = 0; i < N; i++) {
          const q = 6 * i;
          let u = (strip[q] + shift) % count;
          if (u < 0) u += count;
          const s = u / count, j = Math.min(M - 1, Math.floor(s * M)), f = s * M - j, o = STEP * j;
          const v = strip[q + 1], lift = strip[q + 2], warm = strip[q + 3];
          const depth = mix(o, f, 2) + v * mix(o, f, 5) + lift * mix(o, f, 8), k = focal / depth;
          const near = clamp((LENS / depth - .3) / .7), light = mix(o, f, 9);
          put(out, i,
            box.x + k * (mix(o, f, 0) + v * mix(o, f, 3) + lift * mix(o, f, 6)),
            box.y + k * (mix(o, f, 1) + v * mix(o, f, 4) + lift * mix(o, f, 7)),
            warm + (1 - warm) * (.06 + .42 * (1 - light)),
            strip[q + 4] * light * (.65 + .35 * near) * smooth(Math.min(s, 1 - s) / .03),
            1.25 + .85 * near + strip[q + 5]);
        }
      }
    };
  }

  /* ---------- Two strands beside the timeline ---------- */
  function strands(stage) {
    const entries = [...document.querySelectorAll(".studies li")];
    return {
      act() {},
      fill(out, t, dt, box) {
        const top = box.y - box.h / 2, R = Math.min(box.w * .4, 62);
        const marks = entries.map(e => e.getBoundingClientRect().top + 20);
        const beads = Math.floor(N * .05);
        for (let i = 0; i < N; i++) {
          if (i < beads * marks.length) {
            const a = s1(i) * TAU + t, r = 8 * Math.sqrt(s2(i));
            put(out, i, box.x + r * Math.cos(a), marks[Math.floor(i / beads)] + r * Math.sin(a), 1, .9, 1.8);
            continue;
          }
          const f = (s1(i) + 1 - (t * .02) % 1) % 1, side = i % 2;
          const a = f * 13 + t * .55 + side * Math.PI + (s2(i) - .5) * .85;
          const depth = Math.sin(a), ends = smooth(Math.min(f, 1 - f) * 9);
          put(out, i, box.x + R * (.35 + .65 * ends) * Math.cos(a), top + f * box.h,
            side ? .78 : .1, (.2 + .5 * (.5 + .5 * depth)) * ends, 1.5 + .7 * depth);
        }
      }
    };
  }

  const makers = { hopf, ulam, quantifiers, corner, none, film, strands };
  const views = stages.map(() => ({ pan: 0, tilt: 0 }));
  let paused = root.classList.contains("still");
  let frame = 0;
  const running = () => !paused;
  const figures = stages.map(stage => makers[stage.dataset.figure](stage));

  /* ---------- WebGL ---------- */
  const vertex = `
    attribute vec3 a0, b0, seed; attribute vec2 a1, b1;
    uniform vec2 res; uniform float blend, dpr, intro;
    varying float tone, alpha;
    void main() {
      float e = clamp(blend * 1.7 - seed.x * .7, 0., 1.);
      e = e * e * (3. - 2. * e);
      float arc = sin(3.14159 * e);
      vec2 way = b0.xy - a0.xy;
      vec2 p = mix(a0.xy, b0.xy, e) + arc * (seed.y - .5) * .55 * vec2(-way.y, way.x)
        + arc * (seed.yz - .5) * 70.;
      float late = clamp(intro * 1.6 - seed.x * .6, 0., 1.);
      late = 1. - pow(1. - late, 3.);
      float turn = seed.y * 6.2832 + (1. - late) * 3.;
      p += (1. - late) * vec2(cos(turn), sin(turn)) * (120. + 620. * seed.z);
      gl_Position = vec4(p.x / res.x * 2. - 1., 1. - p.y / res.y * 2., 0., 1.);
      gl_PointSize = max(1., mix(a1.y, b1.y, e) * dpr * 1.25);
      tone = mix(a0.z, b0.z, e);
      alpha = mix(a1.x, b1.x, e) * (1. - .5 * arc) * late;
    }`;
  const fragment = `
    precision mediump float;
    varying float tone, alpha;
    uniform vec3 c0, c1, c2; uniform float glow;
    void main() {
      float r = length(gl_PointCoord - .5);
      float a = alpha * smoothstep(.5, .28, r);
      vec3 c = tone < .5 ? mix(c0, c1, tone * 2.) : mix(c1, c2, tone * 2. - 1.);
      gl_FragColor = vec4(c * a, a * (1. - .7 * glow));
    }`;
  let uniforms, buffers;
  function setup() {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    uniforms = {};
    for (const name of ["res", "blend", "dpr", "intro", "c0", "c1", "c2", "glow"]) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    const attribute = (name, size, stride, offset) => {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset);
    };
    buffers = ["a", "b"].map(name => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, N * STRIDE * 4, gl.DYNAMIC_DRAW);
      attribute(name + "0", 3, STRIDE * 4, 0);
      attribute(name + "1", 2, STRIDE * 4, 12);
      return buffer;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, seed, gl.STATIC_DRAW);
    attribute("seed", 3, 0, 0);
    gl.enable(gl.BLEND);
    return true;
  }
  if (!setup()) { root.classList.add("no-field"); return; }

  const data = [new Float32Array(N * STRIDE), new Float32Array(N * STRIDE)];
  let width = 0, height = 0, dpr = 1, quality = 2;
  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight;
    dpr = Math.min(quality, devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniforms.res, width, height);
    gl.uniform1f(uniforms.dpr, dpr);
    invalidate();
  }
  function paint() {
    const style = getComputedStyle(root);
    ["c0", "c1", "c2"].forEach((name, i) => {
      const hex = parseInt(style.getPropertyValue("--p" + i).trim().slice(1), 16);
      gl.uniform3f(uniforms[name], (hex >> 16) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255);
    });
    const glow = style.getPropertyValue("--glow").trim() === "1";
    gl.uniform1f(uniforms.glow, glow ? 1 : 0);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    invalidate();
  }

  /* ---------- Scroll position to figure ---------- */
  const sections = stages.map(stage => stage.closest("[data-scene]"));
  function target() {
    const room = root.scrollHeight - innerHeight - scrollY;
    let sum = 0;
    for (let i = 1; i < sections.length; i++) {
      const top = sections[i].getBoundingClientRect().top;
      const low = Math.max(.3 * innerHeight, top - room + .04 * innerHeight);
      const high = Math.max(.85 * innerHeight, low + .2 * innerHeight);
      sum += clamp((high - top) / (high - low));
    }
    return sum;
  }

  let position = target(), time = 0, intro = reduced.matches ? 1 : 0, previous = 0, slow = 0;
  function box(i) {
    const r = spaces[i].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }
  function render(now) {
    frame = 0;
    if (root.classList.contains("entering")) { previous = 0; return; }
    const gap = previous ? (now - previous) / 1000 : 0;
    const real = Math.min(.05, gap);
    previous = now;
    const dt = paused ? 0 : real;
    time += dt;
    intro = paused ? 1 : Math.min(1, intro + dt / 2);
    const goal = target();
    // 页面载入期间直接取目标位置，带锚点进入时不会先闪过前面各节的图形。
    const direct = paused || document.readyState !== "complete";
    position += (goal - position) * (direct ? 1 : 1 - Math.exp(-real * 7));
    if (Math.abs(goal - position) < .0005) position = goal;
    const shown = paused ? Math.round(position) : position;
    const k = Math.min(stages.length - 1, Math.floor(shown)), blend = shown - k;
    const count = blend > 0 ? 2 : 1;
    // 整个视口处于无粒子区域时，等待滚动或尺寸变化再绘制。
    if (position === goal && stages[k].dataset.figure === "none" &&
        (count === 1 || stages[k + 1].dataset.figure === "none")) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      previous = 0;
      return;
    }
    for (let j = 0; j < count; j++) {
      figures[k + j].fill(data[j], time, dt, box(k + j), views[k + j]);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[j]);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data[j]);
    }
    gl.uniform1f(uniforms.blend, blend);
    gl.uniform1f(uniforms.intro, intro);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, N);

    // Drop to one pixel per CSS pixel if the device cannot keep up.
    if (!paused && quality > 1 && gap < .25) {
      slow = gap > .028 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 50) { quality = 1; resize(); }
    }
    if (!paused) invalidate();
    else previous = 0;
  }
  function invalidate() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  /* ---------- Input ---------- */
  addEventListener("scroll", invalidate, { passive: true });
  addEventListener("entranceend", invalidate);

  stages.forEach((stage, i) => {
    const figure = figures[i], view = views[i];
    stage.querySelector(".act")?.addEventListener("click", () => { figure.act(); invalidate(); });
    const surface = spaces[i];
    if (!surface.classList.contains("turnable")) return;
    let drag = null;
    surface.addEventListener("pointerdown", e => {
      if (e.button || drag) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: view.pan, tilt: view.tilt, moved: false };
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener("pointermove", e => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      view.pan = drag.pan + 4 * dx / surface.clientWidth;
      view.tilt = clamp(drag.tilt + 2.4 * dy / surface.clientHeight, -1, 1);
      invalidate();
    });
    const end = e => {
      if (drag?.id !== e.pointerId) return;
      if (e.type === "pointerup" && !drag.moved) { figure.act(); invalidate(); }
      drag = null;
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) surface.addEventListener(type, end);
  });

  addEventListener("motionchange", () => {
    paused = root.classList.contains("still");
    previous = 0;
    invalidate();
  });
  addEventListener("themechange", paint);
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); cancelAnimationFrame(frame); frame = -1; });
  canvas.addEventListener("webglcontextrestored", () => { frame = 0; setup(); resize(); paint(); });
  new ResizeObserver(resize).observe(canvas);
  new ResizeObserver(invalidate).observe(document.body);
  resize();
  paint();
})();
