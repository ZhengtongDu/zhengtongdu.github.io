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
  if (!gl) { root.classList.remove("js"); return; }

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

  /* ---------- Lorenz attractor ---------- */
  function lorenz() {
    const GAP = compact ? .007 : .004;
    const M = Math.round(N / 8);
    const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N);
    const offset = new Float32Array(M * 3);
    let released = 1e9; // no cluster has been released yet
    let nextRelease = 3.2;

    function flow(i, dt) {
      const x = X[i], y = Y[i], z = Z[i], h = dt / 2;
      const ax = 10 * (y - x), ay = x * (28 - z) - y, az = x * y - 8 * z / 3;
      let u = x + h * ax, v = y + h * ay, w = z + h * az;
      const bx = 10 * (v - u), by = u * (28 - w) - v, bz = u * v - 8 * w / 3;
      u = x + h * bx; v = y + h * by; w = z + h * bz;
      const cx = 10 * (v - u), cy = u * (28 - w) - v, cz = u * v - 8 * w / 3;
      u = x + dt * cx; v = y + dt * cy; w = z + dt * cz;
      const dx = 10 * (v - u), dy = u * (28 - w) - v, dz = u * v - 8 * w / 3;
      X[i] = x + dt * (ax + 2 * bx + 2 * cx + dx) / 6;
      Y[i] = y + dt * (ay + 2 * by + 2 * cy + dy) / 6;
      Z[i] = z + dt * (az + 2 * bz + 2 * cz + dz) / 6;
    }

    // Every particle starts on one long orbit, GAP time units behind its neighbour.
    X[0] = -8; Y[0] = 8; Z[0] = 27;
    for (let i = 0; i < 2000; i++) flow(0, .005);
    for (let i = 1; i < N; i++) {
      X[i] = X[i - 1]; Y[i] = Y[i - 1]; Z[i] = Z[i - 1];
      flow(i, GAP);
    }

    // Put M particles within 0.05 of one state. The equations then pull them apart.
    function release() {
      const k = M + Math.floor(random() * (N - M));
      const decay = 1 - smooth(released / 1.1);
      const px = X[k], py = Y[k], pz = Z[k];
      for (let i = 0; i < M; i++) {
        const a = random() * TAU, c = 2 * random() - 1, r = .05 * Math.cbrt(random());
        const s = Math.sqrt(1 - c * c);
        const x = px + r * s * Math.cos(a), y = py + r * s * Math.sin(a), z = pz + r * c;
        offset[3 * i] = X[i] + offset[3 * i] * decay - x;
        offset[3 * i + 1] = Y[i] + offset[3 * i + 1] * decay - y;
        offset[3 * i + 2] = Z[i] + offset[3 * i + 2] * decay - z;
        X[i] = x; Y[i] = y; Z[i] = z;
      }
      released = 0;
      nextRelease = 17;
    }

    return {
      act: release,
      fill(out, t, dt, box, view) {
        const step = dt * .8;
        const parts = Math.max(1, Math.ceil(step / .012));
        if (step) for (let k = 0; k < parts; k++) for (let i = 0; i < N; i++) flow(i, step / parts);
        released += dt;
        nextRelease -= dt;
        if (nextRelease < 0) release();
        const decay = 1 - smooth(released / 1.1);
        const yaw = view.pan + .48 + .68 * Math.sin(.32 * t), pitch = view.tilt + .23 * Math.cos(.32 * t);
        const ca = Math.cos(yaw), sa = Math.sin(yaw), cb = Math.cos(pitch), sb = Math.sin(pitch);
        const k = Math.min(box.w / 50, box.h / 50);
        for (let i = 0; i < N; i++) {
          let x = X[i], y = Y[i], z = Z[i] - 25;
          const own = i < M && released < 1e6;
          if (own && decay > 0) {
            x += offset[3 * i] * decay; y += offset[3 * i + 1] * decay; z += offset[3 * i + 2] * decay;
          }
          const u = x * ca + y * sa, d = y * ca - x * sa;
          const near = d * cb + z * sb;
          const p = k * (1 + near * .006);
          // Bright pulses run along the orbit, seven at a time.
          const f = (i / N * 7) % 1, pulse = f * f * f;
          if (own) put(out, i, box.x + u * p, box.y + (d * sb - z * cb) * p, 1, .95, 2.5 + near * .02);
          else put(out, i, box.x + u * p, box.y + (d * sb - z * cb) * p,
            clamp(.25 + u / 90), .3 + .62 * pulse, 1.35 + 1.1 * pulse + near * .014);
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

  /* ---------- IMO 2008 Problem 6, on top of the SVG figure ---------- */
  function construction() {
    let t0 = 0;
    return {
      act() {},
      fill(out, t, dt, box) {
        const c = window.construction;
        if (dt && c.auto) {
          t0 += dt;
          c.set(43 + 6.5 * Math.sin(.5 * t0));
        }
        const g = makeConstruction(c.angle);
        const k = box.w / 500, x0 = box.x - box.w / 2, y0 = box.y - box.h / 2;
        const at = p => { const q = c.project(p); return [x0 + k * q[0], y0 + k * q[1]]; };
        const beyond = p => [g.K[0] + 1.12 * (p[0] - g.K[0]), g.K[1] + 1.12 * (p[1] - g.K[1])];
        // [share of particles, tone, circle centre and radius | two end points]
        const items = [
          [.27, .1, at(g.O), k * c.scale], [.12, .1, at(g.I1), k * c.scale * g.r1], [.08, .1, at(g.I2), k * c.scale * g.r2],
          [.16, 1, at(g.K), at(beyond(g.P))], [.16, 1, at(g.K), at(beyond(g.Q))],
          [.05, .5, at(g.A), at(g.B)], [.04, .5, at(g.B), at(g.C)], [.03, .5, at(g.C), at(g.D)],
          [.05, .5, at(g.D), at(g.A)], [.04, .5, at(g.A), at(g.C)]
        ];
        let i = 0, sum = 0;
        items.forEach(([share, tone, p, q], m) => {
          sum += share;
          const from = i, end = m === items.length - 1 ? N : Math.round(N * sum);
          for (; i < end; i++) {
            const f = ((i - from) / (end - from) + .035 * t) % 1;
            const head = (f * 3 + .2 * t) % 1, pulse = head * head * head;
            let x, y;
            if (typeof q === "number") {
              const r = q + (s1(i) - .5) * 3 * (1 - s2(i));
              x = p[0] + r * Math.cos(f * TAU); y = p[1] + r * Math.sin(f * TAU);
            } else {
              x = p[0] + f * (q[0] - p[0]) + (s1(i) - .5) * 2.4 * s2(i);
              y = p[1] + f * (q[1] - p[1]) + (s2(i) - .5) * 2.4 * s1(i);
            }
            put(out, i, x, y, tone, .34 + .6 * pulse, 1.4 + 1.2 * pulse);
          }
        });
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

  const makers = { lorenz, ulam, quantifiers, corner, construction, strands };
  const views = stages.map(() => ({ pan: 0, tilt: 0 }));
  let paused = reduced.matches;
  let frame = 0;
  const running = () => !paused;
  const figures = stages.map(stage => makers[stage.dataset.figure](stage));

  /* ---------- WebGL ---------- */
  const vertex = `
    attribute vec3 a0, b0, seed; attribute vec2 a1, b1;
    uniform vec2 res; uniform vec3 pointer; uniform float blend, dpr, intro;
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
      vec2 d = p - pointer.xy;
      float l = length(d) + .001;
      p += d / l * pointer.z * 38. * exp(-l * l / 5200.);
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
    for (const name of ["res", "pointer", "blend", "dpr", "intro", "c0", "c1", "c2", "glow"]) {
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
  if (!setup()) { root.classList.remove("js"); return; }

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
  const pointer = { x: -999, y: -999, force: 0, goal: 0 };
  function box(i) {
    const r = spaces[i].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }
  function render(now) {
    frame = 0;
    const gap = previous ? (now - previous) / 1000 : 0;
    const real = Math.min(.05, gap);
    previous = now;
    const dt = paused ? 0 : real;
    time += dt;
    intro = paused ? 1 : Math.min(1, intro + dt / 2);
    const goal = target();
    position += (goal - position) * (paused ? 1 : 1 - Math.exp(-real * 7));
    if (Math.abs(goal - position) < .0005) position = goal;
    const shown = paused ? Math.round(position) : position;
    const k = Math.min(stages.length - 1, Math.floor(shown)), blend = shown - k;
    const count = blend > 0 ? 2 : 1;
    for (let j = 0; j < count; j++) {
      figures[k + j].fill(data[j], time, dt, box(k + j), views[k + j]);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[j]);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data[j]);
    }
    pointer.force += (pointer.goal - pointer.force) * (1 - Math.exp(-real * 8));
    gl.uniform3f(uniforms.pointer, pointer.x, pointer.y, paused ? 0 : pointer.force);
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
  addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.goal = 1;
  }, { passive: true });
  root.addEventListener("pointerleave", () => { pointer.goal = 0; });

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

  const motion = document.querySelector(".motion");
  function setPaused(value) {
    paused = value;
    previous = 0;
    motion.setAttribute("aria-pressed", String(paused));
    root.classList.toggle("still", paused);
    invalidate();
  }
  motion.addEventListener("click", () => setPaused(!paused));
  reduced.addEventListener("change", e => setPaused(e.matches));
  addEventListener("themechange", paint);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paint);
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); cancelAnimationFrame(frame); frame = -1; });
  canvas.addEventListener("webglcontextrestored", () => { frame = 0; setup(); resize(); paint(); });
  new ResizeObserver(resize).observe(canvas);
  new ResizeObserver(invalidate).observe(document.body);
  resize();
  paint();
  setPaused(paused);
})();
