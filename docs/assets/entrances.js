"use strict";

// 主页三个项目的入场转场。直接激活某个项目时，先演完一段全屏动画，再进入链接指向的页面。
//   AlphaSpire    提灯的旅人冲上石阶，斩开影兽，跃起点燃塔顶的火盆
//   AlphaBalatro  德州扑克的公共牌，翻牌、转牌，最后慢慢掀开河牌，镜头穿过黑桃
//   one-take lab  一条不断的线边跑边画出布景，最后收拢成标志，光圈合上
// 点按 one-take lab 时同步加载研究室，光圈合上后显示已准备好的画面。
// 每段由两层画布组成：下层用二维画布画实体，上层用 WebGL 画粒子，后者不可用时改用二维画布。
(() => {
  // 同一份绘图代码也在 Worker 中运行，三维场景解压和初始化时转场能继续绘制。
  const worker = typeof document === "undefined";
  const root = worker ? null : document.documentElement;
  const source = worker ? null : document.currentScript.src;
  const zh = root?.lang.startsWith("zh");
  const calm = !worker && matchMedia("(prefers-reduced-motion: reduce)");
  const projects = [
    { host: "#alphaspire", link: "h3 a", name: "AlphaSpire", look: "entrance-spire", scene: climb },
    { host: "#alphabalatro", link: "h3 a", name: "AlphaBalatro", look: "entrance-balatro", scene: river },
    { host: "#one-take-lab", link: 'a[href^="/one-take-lab/"]', name: "one-take lab", look: "entrance-take", scene: take }
  ];
  if (!worker && (typeof HTMLDialogElement !== "function" || !projects.some(p => document.querySelector(p.host)))) return;

  /* ---------- 小工具 ---------- */
  const TAU = Math.PI * 2, OUT = 7, MAX = 12000;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, f) => a + (b - a) * f;
  const fract = v => v - Math.floor(v);
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
  const settle = v => 1 - (1 - clamp(v)) ** 3;
  // 关键帧 [[时刻, 值], ...]，soft 为真时每段缓入缓出。
  function track(keys, t, soft) {
    let j = 0;
    while (j < keys.length - 1 && t > keys[j + 1][0]) j++;
    if (j === keys.length - 1) return keys[j][1];
    const f = seg(t, keys[j][0], keys[j + 1][0]);
    return mix(keys[j][1], keys[j + 1][1], soft ? smooth(f) : f);
  }
  // 固定的随机数表，每次播放都一样。
  const N = 4096;
  const table = seed => {
    const list = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      seed = (seed + 0x6d2b79f5) | 0;
      let v = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
      list[i] = ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    }
    return list;
  };
  const A = table(11), B = table(222), C = table(3333);

  /* ---------- 画布 ---------- */
  const vertex = `
    attribute vec4 a0; attribute vec3 a1;
    uniform vec2 res; uniform float dpr;
    varying vec4 tint;
    void main() {
      gl_Position = vec4(a0.x / res.x * 2. - 1., 1. - a0.y / res.y * 2., 0., 1.);
      gl_PointSize = max(1.5, a0.z * dpr * 1.5);
      tint = vec4(a1, a0.w);
    }`;
  const fragment = `
    precision mediump float;
    varying vec4 tint; uniform float glow;
    void main() {
      float a = tint.a * (1. - smoothstep(.28, .5, length(gl_PointCoord - .5)));
      gl_FragColor = vec4(tint.rgb * a, a * (1. - .7 * glow));
    }`;
  function webgl(canvas) {
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const at = name => gl.getUniformLocation(program, name);
    const res = at("res"), ratio = at("dpr"), glow = at("glow");
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, MAX * OUT * 4, gl.DYNAMIC_DRAW);
    [["a0", 4, 0], ["a1", 3, 16]].forEach(([name, size, offset]) => {
      const slot = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, OUT * 4, offset);
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    return {
      size(w, h, dpr) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(res, w, h);
        gl.uniform1f(ratio, dpr);
      },
      draw(data, n, dark) {
        gl.uniform1f(glow, dark ? 1 : 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (!n) return;
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n * OUT));
        gl.drawArrays(gl.POINTS, 0, n);
      },
      free() { gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    };
  }
  function flat(canvas) {
    const c = canvas.getContext("2d");
    if (!c) return null;
    let width = 0, height = 0;
    return {
      flat: true,
      size(w, h, dpr) { width = w; height = h; c.setTransform(dpr, 0, 0, dpr, 0, 0); },
      draw(data, n, dark) {
        c.globalAlpha = 1;
        c.globalCompositeOperation = "source-over";
        c.clearRect(0, 0, width, height);
        if (dark) c.globalCompositeOperation = "lighter";
        for (let j = 0; j < n * OUT; j += OUT) {
          const size = data[j + 2] * 1.15;
          c.globalAlpha = data[j + 3];
          c.fillStyle = `rgb(${data[j + 4] * 255 | 0},${data[j + 5] * 255 | 0},${data[j + 6] * 255 | 0})`;
          c.fillRect(data[j] - size / 2, data[j + 1] - size / 2, size, size);
        }
      },
      free() {}
    };
  }

  function dimensions(box) {
    return { w: Math.max(1, box.clientWidth), h: Math.max(1, box.clientHeight), ratio: devicePixelRatio || 1 };
  }

  function layers(box) {
    const layer = () => {
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      box.prepend(canvas);
      return canvas;
    };
    const light = layer(), ink = layer();
    const style = getComputedStyle(box), color = {};
    for (const name of ["g0", "g1", "g2", "g3", "bg", "end", "fig", "shade", "foe", "flash"]) {
      const hex = parseInt(style.getPropertyValue("--" + name).trim().slice(1), 16) || 0;
      color[name] = [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
    }
    const dark = root.dataset.theme === "dark";
    const compact = Math.min(innerWidth, screen.width) < 700 || (navigator.hardwareConcurrency || 4) <= 2;
    return { ink, light, dark, compact, color, size: dimensions(box) };
  }

  function createStage({ ink, light, dark, compact, color, size }) {
    const c = ink.getContext("2d");
    if (!c) throw new Error("Canvas is unavailable.");
    let painter = webgl(light);
    if (!painter) {
      if (!worker) {
        const fresh = light.cloneNode();
        light.replaceWith(fresh);
        light = fresh;
      }
      painter = flat(light);
    }
    const tones = [color.g0, color.g1, color.g2, color.g3];
    const data = new Float32Array(MAX * OUT);
    let count = 0, dpr = 1;
    const stage = {
      c, color, w: 0, h: 0,
      rich: painter?.flat ? .35 : compact ? .6 : 1,
      // 颜色名和透明度转成 CSS 颜色，给出第二种颜色时按 f 混合。
      paint(name, alpha = 1, other = name, f = 0) {
        const p = color[name], q = color[other];
        return `rgba(${[0, 1, 2].map(j => Math.round(255 * mix(p[j], q[j], clamp(f)))).join()},${clamp(alpha).toFixed(3)})`;
      },
      dot(x, y, tone, alpha, size) {
        if (!(alpha > .015) || count >= MAX || x < -20 || y < -20 || x > stage.w + 20 || y > stage.h + 20) return;
        tone = clamp(tone, 0, 3);
        const k = Math.min(2, Math.floor(tone)), f = tone - k, p = tones[k], q = tones[k + 1], o = count++ * OUT;
        data[o] = x; data[o + 1] = y; data[o + 2] = size; data[o + 3] = Math.min(1, alpha);
        data[o + 4] = mix(p[0], q[0], f); data[o + 5] = mix(p[1], q[1], f); data[o + 6] = mix(p[2], q[2], f);
      },
      resize({ w, h, ratio }) {
        stage.w = w;
        stage.h = h;
        // 大屏限制总像素，保证流畅。
        dpr = Math.min(compact ? 1.5 : 2, ratio, Math.sqrt(5e6 / (w * h)));
        for (const canvas of [ink, light]) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
        painter?.size(w, h, dpr);
      },
      begin() {
        count = 0;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.globalAlpha = 1;
        c.clearRect(0, 0, stage.w, stage.h);
      },
      end() { painter?.draw(data, count, dark); },
      free() { painter?.free(); }
    };
    stage.resize(size);
    return stage;
  }

  function roundBox(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* ---------- 会跑的人 ---------- */
  // 两节肢体，从 (ax, ay) 伸向 (bx, by)。bend 为 1 时关节朝前，为 -1 时朝后。
  function limb(ax, ay, bx, by, l1, l2, bend) {
    const dx = bx - ax, dy = by - ay, far = Math.hypot(dx, dy) || .001;
    const d = clamp(far, .001, (l1 + l2) * .999);
    const turn = Math.atan2(dy, dx) - bend * Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    return [ax + l1 * Math.cos(turn), ay + l1 * Math.sin(turn), ax + dx * d / far, ay + dy * d / far];
  }
  // s 是走过的步数，tread(j) 给出第 j 步踩在哪里。着地的脚留在原地，另一只脚向前跨两步。
  // air 从 0 到 1，表示从跑步过渡到腾空的姿势。
  function runner({ x, y, s, H, tread, air = 0, lean = .16 }) {
    const hx = x, hy = y - H * (.41 + .014 * Math.cos(TAU * s));
    const legs = [0, 1].map(k => {
      const cycle = (s + k) / 2, n = Math.floor(cycle), f = cycle - n, from = tread(2 * n - k);
      let [fx, fy] = from;
      if (f > .5) {
        const to = tread(2 * n - k + 2), g = smooth(2 * f - 1);
        fx = mix(from[0], to[0], g);
        fy = mix(from[1], to[1], Math.min(1, 1.5 * g)) - .13 * H * Math.sin(Math.PI * g);
      }
      return limb(hx, hy, mix(fx, hx + H * (k ? -.32 : .17), air), mix(fy, hy + H * (k ? .37 : .26), air), .26 * H, .26 * H, 1);
    });
    const nx = hx + .3 * H * Math.sin(lean), ny = hy - .3 * H * Math.cos(lean);
    return { H, s, legs, hip: [hx, hy], neck: [nx, ny], head: [nx + H * (.02 + .1 * Math.sin(lean)), ny - .105 * H] };
  }
  function bone(c, w, ...p) {
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let j = 2; j < p.length; j += 2) c.lineTo(p[j], p[j + 1]);
    c.stroke();
  }
  // 剪影。hem 是衣摆长度，sway 是衣摆的摆动，hands 是两只手的位置。
  function drawRunner(c, body, color, { hem, sway, hands, hat }) {
    const { H, legs, hip, neck, head } = body;
    c.strokeStyle = c.fillStyle = color;
    c.lineCap = c.lineJoin = "round";
    for (const [kx, ky, fx, fy] of [legs[1], legs[0]]) {
      bone(c, .078 * H, hip[0], hip[1], kx, ky);
      bone(c, .056 * H, kx, ky, fx, fy - .024 * H, fx + .07 * H, fy - .024 * H);
    }
    for (const [x, y] of hands) bone(c, .05 * H, neck[0], neck[1] + .04 * H, ...limb(neck[0], neck[1] + .04 * H, x, y, .17 * H, .17 * H, -1));
    bone(c, .13 * H, hip[0], hip[1] - .02 * H, neck[0], neck[1] + .05 * H);
    bone(c, .06 * H, ...neck, ...head);
    c.beginPath();
    c.moveTo(neck[0] + .07 * H, neck[1] + .01 * H);
    c.quadraticCurveTo(hip[0] + .13 * H, hip[1] - .12 * H, hip[0] + .1 * H, hip[1] + .07 * H);
    c.quadraticCurveTo(hip[0] - .02 * H, hip[1] + .13 * H, hip[0] - (.1 + hem) * H, hip[1] + (.06 + .5 * hem + sway) * H);
    c.quadraticCurveTo(hip[0] - .1 * H, hip[1] - .1 * H, neck[0] - .08 * H, neck[1] + .02 * H);
    c.fill();
    c.beginPath();
    c.arc(head[0], head[1], .07 * H, 0, TAU);
    c.fill();
    if (hat) {
      // 尖顶布帽，帽尖被风吹向身后。
      c.save();
      c.translate(head[0], head[1]);
      c.scale(H, H);
      c.rotate(-.1);
      c.beginPath();
      c.ellipse(0, -.04, .165, .026, 0, 0, TAU);
      c.moveTo(-.09, -.045);
      c.quadraticCurveTo(-.07, -.17, -.23, -.17 + .6 * sway);
      c.quadraticCurveTo(.03, -.25, .09, -.045);
      c.closePath();
      c.fill();
      c.restore();
    } else {
      c.beginPath();
      c.arc(head[0] - .075 * H, head[1] - .035 * H, .034 * H, 0, TAU);
      c.fill();
    }
  }
  // 身体上第 i 个光点的位置。
  function pointOn(body, i) {
    const { hip, neck, head, legs, H } = body, [p, q] = legs;
    const list = [[...hip, p[0], p[1]], p, [...hip, q[0], q[1]], q, [...hip, ...neck], [...neck, ...head]];
    const part = list[i % 6], u = A[i & 4095], v = (B[i & 4095] - .5) * .11 * H;
    return [mix(part[0], part[2], u) + v, mix(part[1], part[3], u) + .3 * v];
  }

  /* ========== AlphaSpire：登塔点火 ========== */
  function climb(stage) {
    const { c, dot, paint } = stage;
    const HIT = 1.72, LIGHT = 3.25, LAST = 16;
    // 人物走过的台阶数。斩击前突进，命中时停顿一瞬。
    const STEPS = [[0, 0], [1.57, 8.3], [HIT, 10.8], [1.87, 11], [2.66, 15.4], [LIGHT, 18], [4.4, 18.4]];
    const POLE = [[0, -2.2], [1.4, -2.25], [1.58, -2.8], [1.76, .55], [1.93, .62], [2.22, -2.2], [2.68, -2.2], [3.1, -.5]];
    const REACH = [[0, 0], [1.58, .1], [1.74, 1], [1.93, 1], [2.22, 0], [2.7, 0], [3.1, 1]];
    const CUT = .85, nx = -Math.sin(CUT), ny = Math.cos(CUT);

    function foePath(R, t) {
      c.beginPath();
      for (let j = 0; j <= 108; j++) {
        const a = j / 108 * TAU, r = R * foeEdge(a, t);
        c.lineTo(r * Math.cos(a), r * Math.sin(a));
      }
      c.closePath();
    }
    // 影兽的轮廓是一圈长短不一的尖刺。
    const foeEdge = (a, t) => .7 + .5 * Math.abs(2 * fract(a / TAU * 9 + .06 * Math.sin(5 * t)) - 1) ** 2 * (.7 + .3 * Math.sin(3 * a + 4 * t));
    function flamePath(x, y, r, t) {
      c.beginPath();
      for (let j = 0; j < 90; j++) {
        const a = j / 90 * TAU, up = Math.max(0, -Math.sin(a));
        const d = r * (1 + .06 * Math.sin(5 * a + 4 * t) + (.03 + .1 * up) * Math.sin(13 * a - 9 * t) + .16 * up);
        c.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
      }
      c.closePath();
    }

    return {
      length: 4.4,
      draw(t) {
        const { w, h, rich } = stage, H = Math.min(w * .34, h * .26), S = .38 * H, RISE = .19 * H;
        const s = track(STEPS, t), x = s * S, level = j => -Math.min(LAST, j) * RISE;
        const fly = seg(t, 2.66, LIGHT), ground = -(Math.min(s, 15.4) - .5) * RISE;
        const y = ground - .85 * H * (1 - (1 - fly) ** 2);
        const bx = 18 * S + .87 * H, by = -14.9 * RISE - 1.86 * H;
        const jolt = t > HIT ? Math.exp(-7 * (t - HIT)) : 0, fired = t - LIGHT;
        const dim = 1 - seg(t, 3.5, 3.8), rush = seg(t, 1.5, 1.6) * (1 - seg(t, 1.9, 2.15));

        // 镜头跟着人物，起跳后转向火盆。
        const pan = smooth(seg(t, 2.45, LIGHT)), z = 1 + .13 * jolt + .28 * smooth(seg(t, LIGHT, 4.1));
        const fx = mix(x + .3 * H, bx - .4 * H, pan), fy = mix(ground - .5 * H, by + .45 * H, pan);
        const ox = w * mix(.44, .5, pan) + .06 * jolt * H * Math.sin(90 * t), oy = h * .55 + .05 * jolt * H * Math.cos(77 * t);
        const X = v => ox + (v - fx) * z, Y = v => oy + (v - fy) * z;

        // 背景是一座巨塔，人往上爬，塔身缓缓转动。
        const R = Math.max(w * .3, h * .3), mid = w * .56, yaw = -.1 * fx / H;
        const wall = c.createLinearGradient(mid - R, 0, mid + R, 0);
        wall.addColorStop(0, paint("g0", .03)); wall.addColorStop(.35, paint("g0", .2)); wall.addColorStop(1, paint("g0", .02));
        c.fillStyle = wall;
        c.fillRect(mid - R, 0, 2 * R, h);
        const gap = .17 * h, rows = 8, cols = 11;
        for (let row = 0; row < rows; row++) {
          const wy = fract((row * gap - .32 * fy) / (rows * gap)) * rows * gap - gap, id = row * 37;
          for (let j = 0; j < 60 * rich; j++) {
            const a = (A[id + j] - .5) * Math.PI;
            dot(mid + R * Math.sin(a), wy + .1 * gap * Math.cos(a) + .52 * gap, .3, .4 * Math.cos(a) * dim, 1.4);
          }
          for (let k = 0; k < cols; k++) {
            const a = (k + .5 * (row % 2)) * TAU / cols + yaw, front = Math.cos(a);
            if (front < .1) continue;
            const lit = (k * 7 + row * 5) % 4 === 0, wx = mid + R * Math.sin(a);
            for (let j = 0; j < 14; j++) {
              const u = j / 14 * TAU, round = Math.sin(u) < 0 ? 1.5 : 1;
              dot(wx + .055 * gap * front * Math.cos(u) * 1.6, wy + .12 * gap * Math.sin(u) * round, lit ? 2.1 : .5,
                (lit ? .8 : .3) * front * dim, lit ? 2 : 1.4);
            }
          }
        }
        for (let i = 0; i < 190 * rich; i++) {
          const f = fract(A[i] + .12 * t * (1 + C[i]));
          dot(fract(B[i] - .00022 * fx) * w, h * (1.05 - 1.1 * f), 2 + C[i], .75 * Math.sin(Math.PI * f) * dim, 1.4 + 1.2 * C[i]);
        }

        c.save();
        c.translate(ox, oy); c.scale(z, z); c.translate(-fx, -fy);

        // 台阶，踩过的几级亮起来。
        const j0 = Math.floor((fx - ox / z) / S) - 1, j1 = Math.ceil((fx + (w - ox) / z) / S) + 1, deep = fy + (h - oy) / z + H;
        c.beginPath();
        c.moveTo(j0 * S, deep);
        for (let j = j0; j <= j1; j++) { c.lineTo(j * S, level(j)); c.lineTo((j + 1) * S, level(j)); }
        c.lineTo((j1 + 1) * S, deep);
        c.closePath();
        c.fillStyle = paint("bg"); c.fill();
        c.fillStyle = paint("g0", .26); c.fill();
        for (let j = j0; j <= j1; j++) {
          const age = s - j, heat = age > 0 ? Math.max(.25, 1 - .16 * age) : 0, high = level(j - 1) - level(j);
          for (let i = 0; i < 34 * rich; i++) {
            const id = (j * 41 + i + 4096) & 4095, onRise = i % 3 === 0;
            const px = onRise ? j * S : (j + A[id]) * S, py = level(j) + (onRise ? B[id] * high : 0);
            dot(X(px), Y(py), mix(.4, 2.2 + .6 * C[id], heat), (.5 + .45 * heat) * dim, 1.6 + .8 * heat);
            if (i % 4 === 0) dot(X((j + B[id]) * S), Y(level(j) + (.15 + 1.6 * C[id]) * H), .2, .25 * dim, 1.4);
          }
          // 脚踩上台阶时溅起的火星。
          if (age > 0 && age < 2.4 && j < LAST) for (let i = 0; i < 12 * rich; i++) {
            const id = (j * 53 + i + 4096) & 4095, f = age / 2.4;
            dot(X((j + .5) * S + (A[id] - .75) * .9 * H * f), Y(level(j) - (.5 * B[id] * f - .45 * f * f) * H), 2.7, (1 - f) * dim, 2);
          }
        }

        // 塔顶的石柱和火盆。
        c.fillStyle = paint("foe");
        c.beginPath();
        c.moveTo(bx - .1 * H, by + .3 * H); c.lineTo(bx + .1 * H, by + .3 * H);
        c.lineTo(bx + .15 * H, level(LAST)); c.lineTo(bx - .15 * H, level(LAST));
        c.closePath(); c.fill();
        c.beginPath();
        c.moveTo(bx - .3 * H, by + .06 * H); c.lineTo(bx + .3 * H, by + .06 * H);
        c.quadraticCurveTo(bx + .24 * H, by + .3 * H, bx, by + .32 * H);
        c.quadraticCurveTo(bx - .24 * H, by + .3 * H, bx - .3 * H, by + .06 * H);
        c.fill();
        for (let i = 0; i < 90 * rich; i++) dot(X(bx + (A[i] - .5) * .6 * H), Y(by + .06 * H + .012 * H * B[i]), 1.8, .8 * dim, 1.7);

        // 影兽从台阶下浮起，被一刀分成两半。
        const born = smooth(seg(t, .8, 1.25)), dead = settle(seg(t, 1.87, 2.55)), mx = 10.2 * S, my = -9.7 * RISE - mix(-.3, .56, born) * H;
        const lunge = .14 * H * Math.sin(Math.PI * seg(t, 1.3, 1.72)), foeR = .5 * H * born;
        if (born > 0 && dead < 1) {
          for (const side of [-1, 1]) {
            const off = side * H * (.02 * seg(t, HIT, 1.8) + .75 * dead);
            c.save();
            c.globalAlpha = 1 - seg(dead, .15, .7);
            c.translate(mx - lunge + nx * off, my + ny * off + .35 * H * dead * dead);
            c.rotate(CUT);
            c.beginPath(); c.rect(-2 * H, side > 0 ? 0 : -2 * H, 4 * H, 2 * H); c.clip();
            c.rotate(-CUT);
            foePath(foeR, t);
            c.fillStyle = paint("foe"); c.fill();
            // 两只斜眼。
            c.fillStyle = paint("g3");
            for (const e of [-1, 1]) {
              c.beginPath();
              c.moveTo((-.2 + .24 * e - .13) * foeR, (-.12 - .07 * e) * foeR);
              c.quadraticCurveTo((-.2 + .24 * e) * foeR, (.12 - .02 * e) * foeR, (-.2 + .24 * e + .13) * foeR, (-.12 + .05 * e) * foeR);
              c.closePath(); c.fill();
            }
            c.restore();
          }
          for (let i = 0; i < 900 * rich; i++) {
            const a = A[i] * TAU + .25 * Math.sin(2 * t + 6 * B[i]), r = foeR * foeEdge(a, t) * (C[i] < .55 ? 1 : Math.sqrt(B[i]));
            const lx = r * Math.cos(a), ly = r * Math.sin(a), side = Math.sign(lx * nx + ly * ny) || 1;
            const out = dead * H * (.6 + 1.5 * C[i]);
            dot(X(mx - lunge + lx + nx * side * out + .7 * out * (B[i] - .3)), Y(my + ly + ny * side * out + .5 * H * dead * dead * A[i]),
              dead ? 1 + 1.9 * dead : .5 + .8 * C[i], born * (1 - dead) * .9, 1.7 + 1.1 * dead);
          }
        }

        // 人物。火盆点燃后变成逆光剪影。
        const lean = .16 + .3 * rush, body = runner({ x, y, s, H, lean, air: smooth(seg(t, 2.66, 2.84)), tread: j => [(j + .5) * S, level(j)] });
        const reach = track(REACH, t, true), aim = track(POLE, t, true), { neck } = body;
        const hand = [neck[0] + mix(.17, .28, reach) * H, neck[1] + mix(.15, -.1, reach) * H];
        const tip = [hand[0] + .62 * H * Math.cos(aim), hand[1] + .62 * H * Math.sin(aim)];
        const lamp = [tip[0] + .03 * H * Math.sin(9 * t), tip[1] + .11 * H], blow = Math.sin(11 * t);
        const back = seg(t, 3.35, 3.55), look = paint("fig", 1, "shade", back);

        const drawHero = () => {
          // 围巾，越靠后摆动越大。
          for (const tail of [0, 1]) {
            c.beginPath();
            const top = [], low = [];
            for (let j = 0; j <= 14; j++) {
              const f = j / 14, wave = Math.sin(7 * f - 13 * t + tail) * .09 * f;
              const px = neck[0] - f * (.78 - .2 * tail) * H, py = neck[1] + (.24 * f * (1 - fly) + .55 * f * fly + wave + .05 * tail) * H;
              top.push([px, py - .035 * H * (1 - .5 * f)]); low.unshift([px, py + .035 * H * (1 - .5 * f)]);
            }
            for (const [px, py] of top.concat(low)) c.lineTo(px, py);
            c.closePath();
            c.fillStyle = paint("g3", 1, "shade", back * .8); c.fill();
          }
          c.strokeStyle = look; c.lineCap = "round";
          bone(c, .03 * H, hand[0] - .22 * H * Math.cos(aim), hand[1] - .22 * H * Math.sin(aim), ...tip);
          bone(c, .012 * H, ...tip, ...lamp);
          drawRunner(c, body, look, { hem: .13, sway: .025 * blow, hands: [[neck[0] - .1 * H, neck[1] + .27 * H], hand], hat: true });
          // 灯。
          const halo = c.createRadialGradient(...lamp, 0, ...lamp, .5 * H);
          halo.addColorStop(0, paint("g2", .55)); halo.addColorStop(1, paint("g2", 0));
          c.fillStyle = halo;
          c.fillRect(lamp[0] - .5 * H, lamp[1] - .5 * H, H, H);
          c.fillStyle = paint("flash");
          c.beginPath();
          c.moveTo(lamp[0], lamp[1] - .065 * H); c.lineTo(lamp[0] + .045 * H, lamp[1]);
          c.lineTo(lamp[0], lamp[1] + .065 * H); c.lineTo(lamp[0] - .045 * H, lamp[1]);
          c.closePath(); c.fill();
        };
        drawHero();
        for (let i = 0; i < 260 * rich; i++) {
          const f = fract(A[i] + 1.6 * t), g = B[i];
          dot(X(neck[0] - (.1 + f) * .95 * H), Y(neck[1] + (.26 * f + (g - .5) * .3 * f + .06 * Math.sin(7 * f - 13 * t)) * H), 2.5 + .5 * C[i], .8 * (1 - f) * dim, 1.9);
          dot(X(lamp[0] - .3 * H * f * C[i]), Y(lamp[1] + (g - .5) * .14 * H - .12 * H * f), 2.2, .7 * (1 - f) * dim, 2.2);
        }

        // 灯杆划出的月牙，命中时一道光横贯画面。
        const swing = settle(seg(t, 1.6, 1.8)), gone = 1 - seg(t, 1.88, 2.2);
        if (swing > 0 && gone > 0) {
          const sx = mx - .35 * H, sy = my, inner = [];
          c.fillStyle = paint("flash", .92 * gone);
          c.beginPath();
          for (let j = 0; j <= 30; j++) {
            const u = j / 30, a = -2.5 + 3.3 * swing * u, thick = .24 * Math.sin(Math.PI * Math.sqrt(u)) * gone;
            c.lineTo(sx + .95 * H * Math.cos(a), sy + .95 * H * Math.sin(a));
            inner.unshift([sx + (.95 - thick) * H * Math.cos(a), sy + (.95 - thick) * H * Math.sin(a)]);
          }
          for (const [px, py] of inner) c.lineTo(px, py);
          c.closePath(); c.fill();
          for (let i = 0; i < 420 * rich; i++) {
            const a = -2.5 + 3.3 * swing * A[i], r = (.72 + .32 * B[i] + .5 * (1 - gone) * C[i]) * H;
            dot(X(sx + r * Math.cos(a)), Y(sy + r * Math.sin(a)), 2 + C[i], gone, 2.2);
          }
          const flash = t > HIT ? 1 - seg(t, HIT, 2) : 0;
          if (flash) {
            const L = (w + h) / z, thin = .045 * H * flash;
            c.beginPath();
            c.moveTo(mx - L * ny, my + L * nx); c.lineTo(mx + nx * thin, my + ny * thin);
            c.lineTo(mx + L * ny, my - L * nx); c.lineTo(mx - nx * thin, my - ny * thin);
            c.closePath(); c.fill();
          }
        }
        c.restore();

        if (fired < 0) return;
        // 火焰从火盆里升起，铺满画面，再由下一页的底色从中间漫开。
        const sx = X(bx), sy = Y(by), diag = Math.hypot(w, h), grow = seg(t, 3.35, 3.95);
        const F = 1.3 * diag * grow * grow + .25 * H * smooth(fired / .15);
        const fire = c.createRadialGradient(sx, sy, 0, sx, sy, Math.max(1, F));
        fire.addColorStop(0, paint("flash")); fire.addColorStop(.35, paint("g2")); fire.addColorStop(1, paint("g3"));
        flamePath(sx, sy, F, t);
        c.fillStyle = fire; c.fill();
        c.save();
        c.translate(ox, oy); c.scale(z, z); c.translate(-fx, -fy);
        drawHero();
        c.restore();
        const cover = seg(t, 3.72, 4.28);
        if (cover) { flamePath(sx, sy, 1.35 * diag * cover ** 1.7, t + 5); c.fillStyle = paint("end"); c.fill(); }
        if (t > 4.3) { c.fillStyle = paint("end"); c.fillRect(0, 0, w, h); }
        const last = 1 - seg(t, 4, 4.32);
        for (let i = 0; i < 1500 * rich; i++) {
          if (i % 2) {
            const f = fract(A[i] + t * (.8 + .5 * C[i])), high = mix(.5, 2.1, seg(fired, 0, .5)) * H * z;
            dot(sx + (B[i] - .5) * .9 * high * Math.sin(Math.PI * f ** .6), sy - high * f, 2 + f, last * smooth(8 * fired) * (1 - f), 3.4 - 1.6 * f);
          } else {
            const f = clamp(fired / (.5 + .55 * C[i])), a = A[i] * TAU, r = settle(f) * (.3 + 1.1 * B[i]) * .62 * diag;
            dot(sx + r * Math.cos(a), sy + r * Math.sin(a) - .1 * h * f, 2 + C[i], last * (1 - f * f), 3.2 - 1.4 * f);
          }
        }
      }
    };
  }

  /* ========== AlphaBalatro：翻牌 ========== */
  const SPADE = new Path2D("M0-5.5C7 0 5 3.6 2.4 3.6 1.2 3.6 .4 2.8 0 2 .2 3.6 .8 5 1.8 5.8H-1.8C-.8 5-.2 3.6 0 2-.4 2.8-1.2 3.6-2.4 3.6-5 3.6-7 0 0-5.5Z");

  function river(stage) {
    const { c, dot, paint } = stage;
    const RANKS = ["K", "Q", "10", "J", "A"], SHOW = 3.28;
    const FLIP = [
      [[1.15, 0], [1.57, 1]], [[1.25, 0], [1.67, 1]], [[1.35, 0], [1.77, 1]],
      [[1.98, 0], [2.4, 1]],
      // 河牌先掀起一角，迟疑一下，再翻过来。
      [[2.58, 0], [2.92, .3], [3.06, .25], [SHOW, 1]]
    ];
    const PAPER = "#fdf6e6", INK = "#2a2340";

    function pip(x, y, unit, color, turned) {
      c.save();
      c.translate(x, y);
      c.scale(unit, turned ? -unit : unit);
      c.fillStyle = color;
      c.fill(SPADE);
      c.restore();
    }
    const type = size => `750 ${size}px Newsreader, Georgia, serif`;
    function face(k, W, H, center) {
      roundBox(c, -W / 2, -H / 2, W, H, .1 * W);
      c.fillStyle = PAPER; c.fill();
      c.strokeStyle = INK; c.lineWidth = .022 * W; c.stroke();
      c.textAlign = "center"; c.textBaseline = "alphabetic";
      for (const turn of [0, Math.PI]) {
        c.save();
        c.rotate(turn);
        c.fillStyle = INK;
        c.font = type(.22 * W);
        c.fillText(RANKS[k], -.36 * W, -.5 * H + .24 * W);
        pip(-.36 * W, -.5 * H + .36 * W, .0145 * W, INK);
        c.restore();
      }
      if (k === 4) pip(0, 0, .055 * W, center);
      else if (k === 2) {
        for (const x of [-.14, .14]) for (const y of [-.31, -.105, .105, .31]) pip(x * W, y * H, .0165 * W, INK, y > 0);
        pip(0, -.21 * H, .0165 * W, INK); pip(0, .21 * H, .0165 * W, INK, true);
      } else {
        // 人头牌用几何纹样：双线框、大字母和四角黑桃。
        c.strokeStyle = paint("g1", .8); c.lineWidth = .012 * W;
        c.strokeRect(-.24 * W, -.36 * H, .48 * W, .72 * H);
        c.beginPath();
        c.moveTo(0, -.36 * H); c.lineTo(.24 * W, 0); c.lineTo(0, .36 * H); c.lineTo(-.24 * W, 0);
        c.closePath(); c.stroke();
        c.fillStyle = INK; c.font = type(.46 * W);
        c.fillText(RANKS[k], 0, .155 * W);
        for (const x of [-1, 1]) for (const y of [-1, 1]) pip(.17 * W * x, .29 * H * y, .0095 * W, INK, y > 0);
      }
    }
    function reverse(W, H) {
      roundBox(c, -W / 2, -H / 2, W, H, .1 * W);
      c.fillStyle = paint("foe"); c.fill();
      c.strokeStyle = PAPER; c.lineWidth = .03 * W; c.stroke();
      roundBox(c, -.42 * W, -.5 * H + .08 * W, .84 * W, H - .16 * W, .05 * W);
      c.strokeStyle = "rgba(253,246,230,.55)"; c.lineWidth = .012 * W; c.stroke();
      c.fillStyle = "rgba(253,246,230,.5)";
      for (let row = -4; row <= 4; row++) for (let col = -3; col <= 3; col++) {
        if ((row + col) % 2 || Math.abs(row) + Math.abs(col) < 3) continue;
        c.beginPath(); c.arc(.115 * W * col, .13 * W * row, .017 * W, 0, TAU); c.fill();
      }
      c.strokeStyle = "#e0a22b"; c.lineWidth = .025 * W;
      c.beginPath();
      c.moveTo(0, -.2 * W); c.lineTo(.15 * W, 0); c.lineTo(0, .2 * W); c.lineTo(-.15 * W, 0);
      c.closePath(); c.stroke();
    }
    function chip(x, y, r, tilt, lean) {
      c.save();
      c.translate(x, y); c.rotate(lean); c.scale(1, tilt);
      c.fillStyle = "#e0a22b"; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
      c.setLineDash([r * TAU / 16]);
      c.strokeStyle = PAPER; c.lineWidth = .24 * r; c.beginPath(); c.arc(0, 0, .86 * r, 0, TAU); c.stroke();
      c.setLineDash([]);
      c.strokeStyle = INK; c.lineWidth = .06 * r;
      for (const f of [1, .5]) { c.beginPath(); c.arc(0, 0, f * r, 0, TAU); c.stroke(); }
      c.restore();
    }
    // 沿牌边均匀取点，直角即可，圆角很小看不出差别。
    function rim(u, W, H) {
      const s = u * 2 * (W + H);
      if (s < W) return [s - W / 2, -H / 2];
      if (s < W + H) return [W / 2, s - W - H / 2];
      if (s < 2 * W + H) return [W / 2 - (s - W - H), H / 2];
      return [-W / 2, H / 2 - (s - 2 * W - H)];
    }

    return {
      length: 4.45,
      draw(t) {
        const { w, h, rich } = stage, wide = w > .95 * h, cy = h * .5, diag = Math.hypot(w, h);
        const W = wide ? Math.min(.15 * w, .29 * h) : Math.min(.27 * w, .21 * h), H = 1.42 * W;
        // 宽屏一行五张，竖屏上三下二。
        const slot = k => wide ? [(k - 2) * 1.18 * W, 0] : k < 3 ? [(k - 1) * 1.16 * W, -.58 * H] : [(k === 3 ? -.62 : .62) * W, .58 * H];
        const e = seg(t, 3.78, 4.34), z = Math.exp(Math.log(diag / 2 / (.155 * W)) * e ** 2.1), aim = smooth(1.7 * e);
        const home = slot(4), fx = home[0] * aim, fy = (home[1] - .0605 * W) * aim;
        const X = v => w / 2 + (v - fx) * z, Y = v => cy + (v - fy) * z, fade = 1 - seg(e, .1, .6);
        const focus = smooth(seg(t, 2.42, 2.72)) * (1 - seg(t, SHOW, 3.45)), won = t - SHOW + .06;

        const cards = RANKS.map((_, k) => {
          const start = .1 + .11 * k, fall = settle(seg(t, start, start + .56)), [gx, gy] = slot(k);
          const q = track(FLIP[k], t, true), turn = q * Math.PI, lift = Math.sin(turn), front = Math.cos(turn) < 0;
          const hop = Math.sin(Math.PI * seg(t, SHOW + .05 * (4 - k), SHOW + .3 + .05 * (4 - k)));
          const L = 1 + .13 * lift + (k === 4 ? .16 * focus : 0);
          return {
            k, q, front, fall, lift,
            x: mix((k % 2 ? .3 : -.3) * w, gx, fall), y: mix(-.5 * h - H, gy, fall) - (.1 * lift + .13 * hop) * H,
            r: (1 - fall) * (k % 2 ? -4.2 : 4.2) + (k === 4 ? 0 : (k - 1.5) * .014),
            a: L * Math.max(.02, Math.abs(Math.cos(turn))), b: .16 * lift * (front ? -1 : 1), d: L
          };
        });
        const place = (p, lx, ly) => {
          const px = p.a * lx, py = p.b * lx + p.d * ly;
          return [p.x + px * Math.cos(p.r) - py * Math.sin(p.r), p.y + px * Math.sin(p.r) + py * Math.cos(p.r)];
        };
        const drawCard = p => {
          c.save();
          c.translate(p.x, p.y); c.rotate(p.r);
          c.transform(p.a, p.b, 0, p.d, 0, 0);
          // 影子随高度拉开。
          const drop = (.03 + .1 * p.lift + .3 * (1 - p.fall)) * W;
          roundBox(c, -W / 2 + .6 * drop, -H / 2 + drop, W, H, .1 * W);
          c.fillStyle = "rgba(10,5,24,.26)"; c.fill();
          if (p.front) face(p.k, W, H, paint("shade", 1, "end", seg(e, .72, .98)));
          else reverse(W, H);
          c.restore();
        };

        c.save();
        c.translate(w / 2, cy); c.scale(z, z); c.translate(-fx, -fy);

        // 牌桌。
        const rx = (wide ? .54 : .66) * w, ry = (wide ? .45 : .43) * h, open = settle(seg(t, 0, .7));
        const felt = c.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
        felt.addColorStop(0, paint("g1", .3 * open)); felt.addColorStop(1, paint("g1", .06 * open));
        c.fillStyle = felt;
        c.beginPath(); c.ellipse(0, 0, rx * open, ry * open, 0, 0, TAU); c.fill();

        // 开牌的光芒和抛上桌的筹码。
        if (won > 0) {
          const ray = Math.min(1, 5 * won) * (1 - seg(t, 3.7, 4)), long = settle(won / .5) * .8 * diag;
          c.fillStyle = paint("g3", .2 * ray);
          for (let j = 0; j < 14; j++) {
            const a = j * TAU / 14 + .5 * t;
            c.beginPath();
            c.moveTo(...home);
            c.lineTo(home[0] + long * Math.cos(a - .07), home[1] + long * Math.sin(a - .07));
            c.lineTo(home[0] + long * Math.cos(a + .07), home[1] + long * Math.sin(a + .07));
            c.fill();
          }
          c.globalAlpha = fade;
          for (let j = 0; j < 10; j++) {
            const side = j % 2 ? 1 : -1, age = won - .02 * j;
            if (age < 0) continue;
            chip(side * (.58 - (.45 + .5 * A[j]) * age) * w, (.56 - (1.7 + .7 * B[j]) * age + 2.3 * age * age) * h,
              .2 * W, Math.max(.2, Math.abs(Math.cos(7 * age + j))), side * (.4 + 2 * age));
          }
          c.globalAlpha = 1;
        }

        cards.slice(0, 4).forEach(drawCard);
        // 看河牌时其余各处暗下来。
        if (focus) { c.fillStyle = paint("bg", .62 * focus); c.fillRect(-w, -h, 2 * w, 2 * h); }
        drawCard(cards[4]);
        c.restore();
        if (e > .97) { c.fillStyle = paint("end", seg(e, .97, 1)); c.fillRect(0, 0, w, h); }

        const quiet = fade * (1 - .55 * focus);
        for (let i = 0; i < 1000 * rich; i++) {
          const ring = i % 3, a = A[i] * TAU + (ring === 1 ? -.05 : .05) * t, r = (ring === 0 ? 1 : ring === 1 ? .95 : 1 + .16 * B[i]) * mix(1.5, 1, open);
          dot(X(rx * r * Math.cos(a)), Y(ry * r * Math.sin(a)), ring === 2 ? 1.1 + C[i] : ring ? 3 : 1, open * (ring === 2 ? .3 : .75) * quiet, 1.7);
        }
        for (const p of cards) {
          const glow = p.k === 4 ? fade : quiet, first = p.k * 500;
          for (let i = 0; i < 150 * rich; i++) {
            const id = first + i, [lx, ly] = rim(fract(A[id] + .1 * t), W, H), [px, py] = place(p, lx * (1.02 + .05 * B[id]), ly * (1.015 + .035 * B[id]));
            dot(X(px), Y(py), p.front ? 3 : 1 + .4 * C[id], (p.front ? .85 : .5) * glow, 1.6 + .5 * p.lift);
            // 发牌时拖在身后的光尾。
            if (p.fall > 0 && p.fall < 1) dot(X(px + (.3 * w * (p.k % 2 ? 1 : -1) - p.x) * .3 * C[id]), Y(py - (1 - p.fall) * .5 * h * C[id]), 2 + B[id], 1 - p.fall, 2);
          }
          // 翻面时从牌边散开的光屑。
          const keys = FLIP[p.k], age = (t - keys[keys.length - 1][0] + .14) / .62;
          if (age > 0 && age < 1) for (let i = 0; i < 170 * rich; i++) {
            const id = first + 200 + i, [lx, ly] = rim(A[id], W, H), far = 1 + settle(age) * (.15 + .75 * B[id]);
            dot(X(slot(p.k)[0] + lx * far), Y(slot(p.k)[1] + ly * far + .2 * H * age * age), C[id] < .3 ? 1 : 3, (1 - age) * fade, 2.4 - age);
          }
        }
        if (won > 0) for (let i = 0; i < 1500 * rich; i++) {
          const f = clamp(won / (.55 + .5 * C[i])), a = A[i] * TAU, r = settle(f) * (.12 + B[i]) * .55 * diag;
          dot(X(home[0] + r * Math.cos(a)), Y(home[1] + r * Math.sin(a) + .22 * h * f * f), i % 5 ? 3 : 2, (1 - f) * fade, 3 - 1.4 * f);
        }
      }
    };
  }

  /* ========== one-take lab：一条线，一个镜头 ========== */
  // 与标志 SVG 里的 .line 和 .rig 相同，改标志时两处一起改。
  const LINE = "M48 150A30 30 0 0 0 48 90A30 30 0 0 0 48 150H90A12 12 0 0 0 102 138V116A26 26 0 0 1 154 116V138A12 12 0 0 0 166 150C184 150 180 126 200 126H222Q236 126 236 120A30 30 0 0 0 176 120A30 30 0 0 0 206 150H238C264 150 258 96 284 96H364H340V52V138A12 12 0 0 0 352 150H404A30 30 0 0 0 404 90A30 30 0 0 0 404 150A30 30 0 0 0 434 120V90V138A12 12 0 0 0 446 150H460A12 12 0 0 0 472 138V45V126L506 92L484 114L505 141Q512 150 524 150C542 150 538 126 558 126H580Q594 126 594 120A30 30 0 0 0 534 120A30 30 0 0 0 564 150H590A25 25 0 0 1 590 200H108A59 59 0 0 0 108 318H322C352 318 402 286 402 250C402 214 370 214 370 250V306A12 12 0 0 0 382 318H442A30 30 0 0 0 442 258A30 30 0 0 0 442 318A30 30 0 0 0 472 288V258V306A12 12 0 0 0 484 318H500A12 12 0 0 0 512 306V224V288A30 30 0 0 0 572 288A30 30 0 0 0 512 288";
  const RIG = new Path2D("M153 244H197A7 7 0 0 1 204 251V252L226 240V272L204 262V265A7 7 0 0 1 197 272H153A7 7 0 0 1 146 265V251A7 7 0 0 1 153 244ZM178 272H186V286H178ZM141 286H223A5 5 0 0 1 223 296H141A5 5 0 0 1 141 286ZM172 234A10 10 0 1 0 152 234A10 10 0 1 0 172 234ZM165.5 234A3.5 3.5 0 1 1 158.5 234A3.5 3.5 0 1 1 165.5 234ZM197 234A10 10 0 1 0 177 234A10 10 0 1 0 197 234ZM190.5 234A3.5 3.5 0 1 1 183.5 234A3.5 3.5 0 1 1 190.5 234ZM158 304.5A8 8 0 1 0 142 304.5A8 8 0 1 0 158 304.5ZM222 304.5A8 8 0 1 0 206 304.5A8 8 0 1 0 222 304.5Z");
  const BEAM = new Path2D("M230 240 322 222V300L230 272Z");

  // 一笔画出的布景：拱门、城市、树、吊桥，最后是一个大圆。长度单位是人的身高，y 向上。
  function scenery() {
    const list = [[-4.5, 0]], go = (...points) => list.push(...points);
    const arc = (x, y, r, from, to) => {
      for (let j = 1; j <= 40; j++) { const a = mix(from, to, j / 40); go([x + r * Math.cos(a), y + r * Math.sin(a)]); }
    };
    go([1.5, 0], [1.5, 1.15]); arc(1.95, 1.15, .45, Math.PI, 0); go([2.4, 0]);
    go([3, 0], [3, 1.3], [3.4, 1.3], [3.4, 2.05], [3.62, 2.05], [3.62, 2.45], [3.62, 2.05], [3.95, 2.05], [3.95, 1.55], [4.45, 1.55], [4.45, .95], [4.85, .95], [4.85, 0]);
    for (const [x, high, r] of [[5.45, .75, .36], [6.2, 1.1, .5]]) {
      go([x, 0], [x, high]); arc(x, high + r, r, -Math.PI / 2, 1.5 * Math.PI); go([x, 0]);
    }
    go([7, 0], [7, 1.9]);
    for (let j = 1; j <= 24; j++) { const f = j / 24; go([mix(7, 8.5, f), .55 + 1.35 * (2 * f - 1) ** 2]); }
    go([8.5, 0], [9.9, 0]); arc(9.9, 1.15, 1.15, -Math.PI / 2, 1.5 * Math.PI); go([15, 0]);
    return list;
  }

  // 标志在第 3.3 秒才开始出现。按帧取点，整页只需计算一次。
  const logoCount = 900, takeLength = 5, foldAt = 3.3;
  const logo = { x: new Float32Array(logoCount), y: new Float32Array(logoCount) };
  let sampled = 0, outline, pathLength;
  function sampleLogo(end) {
    if (!outline) {
      outline = document.createElementNS("http://www.w3.org/2000/svg", "path");
      outline.setAttribute("d", LINE);
      pathLength = outline.getTotalLength();
    }
    while (sampled < end) {
      const p = outline.getPointAtLength(pathLength * sampled / (logoCount - 1));
      logo.x[sampled] = p.x; logo.y[sampled] = p.y;
      sampled++;
    }
  }

  function take(stage) {
    const { c, dot, paint } = stage;
    const M = logoCount, STRIDE = .62, PACE = 3.35, CUT = foldAt;
    const wx = new Float32Array(M), wy = new Float32Array(M), { x: gx, y: gy } = logo;
    const sx = new Float32Array(M), sy = new Float32Array(M);

    // 布景和标志都按长度等分成 M 个点，同一序号的点互相对应，所以线从头到尾没有断开。
    const world = scenery(), run = [0];
    for (let j = 1; j < world.length; j++) run.push(run[j - 1] + Math.hypot(world[j][0] - world[j - 1][0], world[j][1] - world[j - 1][1]));
    for (let i = 0, j = 0; i < M; i++) {
      const at = run[run.length - 1] * i / (M - 1);
      while (j < world.length - 2 && run[j + 1] < at) j++;
      const f = seg(at, run[j], run[j + 1]);
      wx[i] = mix(world[j][0], world[j + 1][0], f); wy[i] = mix(world[j][1], world[j + 1][1], f);
    }

    let head = 0, goal = 0;

    function rig(x, y, k, beam) {
      c.save();
      c.translate(x, y); c.scale(k, k); c.translate(-182, -312.5);
      c.fillStyle = paint("g1", beam); c.fill(BEAM);
      c.fillStyle = paint("g1"); c.fill(RIG, "evenodd");
      c.fillStyle = paint("g2"); c.beginPath(); c.arc(160, 258, 4.5, 0, TAU); c.fill();
      c.restore();
    }
    function stick(Q) {
      c.fillStyle = paint("fig"); c.fillRect(0, -.12 * Q, Q, .12 * Q);
      c.fillStyle = paint("bg");
      for (let j = 0; j < 5; j++) {
        const x = (.05 + .19 * j) * Q;
        c.beginPath();
        c.moveTo(x, 0); c.lineTo(x + .07 * Q, -.12 * Q); c.lineTo(x + .16 * Q, -.12 * Q); c.lineTo(x + .09 * Q, 0);
        c.closePath(); c.fill();
      }
    }
    // 场记板合上，镜头从它中间穿过去。
    function slate(t, w, h) {
      const Q = Math.min(.56 * w, .5 * h), through = seg(t, .5, .84), snap = seg(t, .2, .38) ** 3;
      c.save();
      c.globalAlpha = 1 - smooth(through);
      c.translate(w / 2, h * .5);
      c.scale(1 + 5 * through * through, 1 + 5 * through * through);
      c.rotate(-.05 + .02 * Math.sin(40 * t) * (t > .38 ? Math.exp(-14 * (t - .38)) : 0));
      roundBox(c, -Q / 2, -.2 * Q, Q, .56 * Q, .03 * Q);
      c.fillStyle = paint("fig"); c.fill();
      c.save(); c.translate(-Q / 2, -.17 * Q); stick(Q);
      c.translate(0, -.125 * Q); c.rotate(-.5 * (1 - snap)); stick(Q); c.restore();
      c.fillStyle = paint("bg");
      c.textAlign = "left"; c.textBaseline = "alphabetic";
      c.font = `600 ${.125 * Q}px Newsreader, Georgia, serif`;
      c.fillText("one-take lab", -.44 * Q, .03 * Q);
      c.font = `600 ${.06 * Q}px "Source Sans 3", Arial, sans-serif`;
      c.fillText("take 1", -.44 * Q, .27 * Q);
      c.fillRect(-.44 * Q, .1 * Q, .88 * Q, .008 * Q);
      c.fillStyle = paint("g2"); c.beginPath(); c.arc(.4 * Q, .25 * Q, .03 * Q, 0, TAU); c.fill();
      c.restore();
    }

    return {
      length: takeLength,
      draw(t, dt) {
        if (!worker && sampled < M) sampleLogo(Math.ceil(M * seg(t + .04, 0, CUT - .25)));
        const { w, h, rich } = stage, wide = w > .95 * h, diag = Math.hypot(w, h);
        const H = Math.min(.34 * w, .26 * h) * mix(1.16, .94, smooth(seg(t, .4, 3.1))), X = PACE * (t - .4);
        const ax = w * (wide ? .47 : .62), ground = h * .7 + .006 * h * Math.sin(2.1 * t);
        const near = seg(t, .42, .75), fold = seg(t, CUT, 4.05), calmDown = 1 - seg(t, CUT, 3.6);
        const k = Math.min(.84 * w / 620, .52 * h / 296), left = w / 2 - 317 * k, top = h / 2 - 182 * k;
        const eye = [left + 48 * k, top + 120 * k];

        // 线头领先人物一段距离，画到哪里，布景就长到哪里。
        while (goal < M - 1 && wx[goal] < X + 1.25) goal++;
        head += (goal - head) * (1 - Math.exp(-10 * dt));
        const shown = Math.min(M - 1, Math.max(Math.floor(head), Math.ceil((M - 1) * seg(t, CUT, 3.65))));
        for (let i = 0; i < M; i++) {
          const e = smooth(1.6 * fold - .6 * i / M), arch = Math.sin(Math.PI * e);
          sx[i] = mix(ax + (wx[i] - X) * H, left + gx[i] * k, e) + .05 * w * arch * Math.sin(.011 * i);
          sy[i] = mix(ground - wy[i] * H, top + gy[i] * k, e) - .12 * h * arch * Math.cos(.007 * i);
        }

        // 轨道枕木，说明镜头一直在移动。
        c.lineCap = c.lineJoin = "round";
        if (near * calmDown > 0) {
          c.strokeStyle = paint("g0", .5 * near * calmDown);
          const rail = ground + .1 * H;
          bone(c, 1.5, 0, rail, w, rail);
          for (let x = ax - fract(X / .3) * .3 * H - Math.ceil(ax / (.3 * H)) * .3 * H; x < w + H; x += .3 * H) bone(c, 1.5, x, rail - .035 * H, x - .05 * H, rail + .06 * H);
        }

        // 同一条折线从布景变成标志。
        c.globalAlpha = near;
        c.strokeStyle = paint("fig");
        c.lineWidth = mix(.032 * H, 11 * k, smooth(fold));
        c.beginPath();
        for (let i = 0; i <= shown; i++) c.lineTo(sx[i], sy[i]);
        c.stroke();
        c.globalAlpha = 1;
        const live = near * (1 - seg(t, 4.15, 4.42));
        for (let i = 0; i < 2 * M * rich; i++) {
          const id = Math.floor(fract(i / (2 * M * rich) + .015 * t) * M);
          if (id > shown) continue;
          const spread = (.03 + .16 * C[i] * Math.sin(Math.PI * fold)) * H;
          dot(sx[id] + (A[i] - .5) * spread, sy[id] + (B[i] - .5) * spread, i % 7 ? 1 : 3, (.35 + .5 * C[i]) * live, 1.7);
        }
        // 线头是一颗红色的光点。
        if (fold < .5) for (let i = 0; i < 90 * rich; i++) {
          const r = .13 * H * B[i] * B[i], a = A[i] * TAU + 5 * t;
          dot(sx[shown] + r * Math.cos(a), sy[shown] + r * Math.sin(a), 2, (1 - B[i]) * near * (1 - 2 * fold), 3);
        }

        // 人物在镜头前奔跑，收拢时化作光点，飞进字母 o 的镜头。
        const s = X / STRIDE, body = runner({
          x: ax, y: ground - .016 * H, s, H, lean: .2,
          tread: j => [ax + ((j + .5) * STRIDE - X) * H, ground - .016 * H]
        });
        const arm = .24 * Math.cos(Math.PI * s), [nx, ny] = body.neck;
        c.globalAlpha = near * calmDown;
        if (c.globalAlpha > 0) drawRunner(c, body, paint("fig"), {
          hem: .2, sway: .04 * Math.sin(12 * t), hat: false,
          hands: [[nx + (.05 - arm) * H, ny + .25 * H], [nx + (.05 + arm) * H, ny + .25 * H]]
        });
        c.globalAlpha = 1;
        for (let i = 0; i < 620 * rich; i++) {
          const e = smooth(1.7 * seg(t, 3.32, 3.98) - .7 * C[i]), [px, py] = pointOn(body, i), lift = Math.sin(Math.PI * e);
          if (e === 0 && i % 3) continue;
          dot(mix(px, eye[0], e) + lift * (A[i] - .5) * .5 * H, mix(py, eye[1], e) - lift * B[i] * .7 * H, mix(3, 2, e), near * (e < 1 ? .85 : 0), 2);
        }

        // 摄影机一路跟拍，最后停进标志里的位置。
        const park = smooth(seg(t, 3.35, 4)), scale = mix(.84 * H / 92, k, park);
        c.globalAlpha = near;
        rig(mix(ax - (wide ? 1.55 : 1) * H, left + 182 * k, park), mix(ground - .016 * H, top + 312.5 * k, park), scale, .16);
        c.globalAlpha = 1;

        // 取景框。时间码从开机走到收拢，中间没有剪辑。
        const inset = .06 * Math.min(w, h), low = Math.max(.12 * h, 84), frameOn = near * calmDown;
        if (frameOn > 0) {
          c.strokeStyle = paint("fig", .75 * frameOn);
          const grow = .02 * h * (1 - settle(near)), arm2 = .06 * Math.min(w, h);
          for (const [x, y, dx, dy] of [[inset, inset, 1, 1], [w - inset, inset, -1, 1], [inset, h - low, 1, -1], [w - inset, h - low, -1, -1]]) {
            bone(c, 2.5, x + dx * (arm2 + grow), y + dy * grow, x + dx * grow, y + dy * grow, x + dx * grow, y + dy * (arm2 + grow));
          }
          const frames = Math.floor(24 * Math.max(0, t - .4)), two = v => String(v).padStart(2, "0");
          c.fillStyle = paint("fig", .85 * frameOn);
          c.textAlign = "left"; c.textBaseline = "middle";
          c.font = '600 17px "Source Sans 3", Arial, sans-serif';
          c.fillText(`00:00:${two(Math.floor(frames / 24))}:${two(frames % 24)}`, inset + 42, inset + 24);
        }
        // 录制灯飞进 o，成为标志里的红点。
        const fly = smooth(seg(t, 3.35, 4)), beat = 1 + .16 * Math.sin(9 * t) * (1 - fly);
        c.fillStyle = paint("g2", near);
        c.beginPath();
        c.arc(mix(inset + 24, eye[0], fly), mix(inset + 24, eye[1], fly) - .1 * h * Math.sin(Math.PI * fly), mix(6.5, 9.5 * k, fly) * beat, 0, TAU);
        c.fill();

        if (t < .86) {
          slate(t, w, h);
          const age = (t - .38) / .45, Q = Math.min(.56 * w, .5 * h);
          if (age > 0 && age < 1) for (let i = 0; i < 420 * rich; i++) {
            const dir = B[i] < .5 ? -1 : 1, r = settle(age) * (.1 + C[i]) * .7 * Q;
            dot(w / 2 + (A[i] - .5) * Q * (1 + .8 * age), h / 2 - .29 * Q + dir * r * .7, 3 - C[i], 1 - age, 2.6 - age);
          }
        }

        // 光圈向 o 合拢。
        const shut = smooth(seg(t, 4.34, 4.92));
        if (shut > 0) {
          const blades = 7, r = .75 * diag * (1 - shut), turn = 1.3 * shut;
          const ix = mix(w / 2, eye[0], Math.min(1, 1.6 * shut)), iy = mix(h / 2, eye[1], Math.min(1, 1.6 * shut));
          const corner = j => [ix + r * Math.cos(turn + j * TAU / blades), iy + r * Math.sin(turn + j * TAU / blades)];
          c.beginPath();
          c.rect(-2, -2, w + 4, h + 4);
          for (let j = 0; j < blades; j++) { const p = corner(j); if (j) c.lineTo(...p); else c.moveTo(...p); }
          c.closePath();
          c.fillStyle = paint("end"); c.fill("evenodd");
          c.strokeStyle = paint("g0", .55 * (1 - seg(shut, .75, 1)));
          for (let j = 0; j < blades; j++) {
            const p = corner(j), a = turn + (j - .5) * TAU / blades + Math.PI / 2;
            bone(c, 1.5, ...p, p[0] + diag * Math.cos(a), p[1] + diag * Math.sin(a));
          }
          if (shut >= 1) { c.fillStyle = paint("end"); c.fillRect(0, 0, w, h); }
        }
      }
    };
  }

  // 两种绘制环境共用同一条时间轴。切到别的标签页时暂停，回来接着演。
  function animate(stage, makeScene, finish) {
    const scene = makeScene(stage);
    let frame, clock = 0, last = 0, paused = false;
    function step(now) {
      if (paused) return;
      const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
      last = now;
      clock += dt;
      if (worker && !sampled) clock = Math.min(clock, foldAt);
      try {
        stage.begin();
        scene.draw(Math.min(clock, scene.length), dt);
        stage.end();
      } catch (error) {
        console.error("Entrance animation failed.", error);
        finish();
        return;
      }
      if (clock >= scene.length) finish();
      else frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return {
      length: scene.length,
      resize: stage.resize,
      pause(hidden) {
        paused = hidden;
        last = 0;
        cancelAnimationFrame(frame);
        if (!paused) frame = requestAnimationFrame(step);
      },
      free() { cancelAnimationFrame(frame); stage.free(); }
    };
  }

  if (worker) {
    let show;
    self.onmessage = ({ data }) => {
      if (data.start) {
        for (const [name, file, weight] of [["Newsreader", "newsreader", "200 800"], ["Source Sans 3", "source-sans-3", "200 900"]]) {
          const font = new FontFace(name, 'url("fonts/' + file + '.woff2")', { weight });
          self.fonts.add(font);
          font.load().catch(error => console.warn("Could not load " + name, error));
        }
        show = animate(createStage(data.start), take, () => self.postMessage("finished"));
        self.postMessage("started");
      } else if (data.points) {
        logo.x.set(data.points.x);
        logo.y.set(data.points.y);
        sampled = logoCount;
      } else if (data.size) show.resize(data.size);
      else show.pause(data.hidden);
    };
    return;
  }

  function play(mine, project, finish) {
    const { box } = mine;
    const local = () => animate(createStage(layers(box)), project.scene, finish);
    if (!mine.player || !window.Worker || !window.OffscreenCanvas ||
        !HTMLCanvasElement.prototype.transferControlToOffscreen) return local();
    let thread, sampling, startup;
    function free() {
      clearTimeout(startup);
      cancelAnimationFrame(sampling);
      thread?.terminate();
    }
    function useLocal(error) {
      free();
      if (mine !== session || mine.left) return;
      console.warn("Cannot run the transition in a worker.", error);
      for (const layer of box.querySelectorAll("canvas")) layer.remove();
      mine.stage = local();
    }
    try {
      thread = new Worker(source, { name: "one-take-motion" });
      thread.onerror = useLocal;
      thread.onmessage = ({ data }) => {
        clearTimeout(startup);
        if (data === "finished") finish();
      };
      // 网络没有及时返回 Worker 脚本时，利用主页已有的绘图代码继续播放。
      startup = setTimeout(() => useLocal(new Error("Worker startup timed out.")), 1200);
      const start = layers(box);
      start.ink = start.ink.transferControlToOffscreen();
      start.light = start.light.transferControlToOffscreen();
      thread.postMessage({ start }, [start.ink, start.light]);
      const begin = performance.now();
      function sample(now) {
        const fraction = seg(now - begin, 0, 2250);
        sampleLogo(Math.max(Math.ceil(logoCount * fraction), Math.min(sampled + 8, logoCount)));
        if (sampled === logoCount) thread.postMessage({ points: logo });
        else sampling = requestAnimationFrame(sample);
      }
      sampling = requestAnimationFrame(sample);
      return {
        length: takeLength, free,
        resize: size => thread.postMessage({ size }),
        pause: hidden => thread.postMessage({ hidden })
      };
    } catch (error) {
      useLocal(error);
      return mine.stage;
    }
  }

  /* ---------- 播放、跳过和跳转 ---------- */
  let session = null;
  const still = () => root.classList.contains("still") || calm.matches;
  const homeTitle = document.title;
  const homeBase = document.baseURI;

  // 入口等待较久时，从相同版本读取目录。浏览器按内容摘要校验后才展示。
  function assistLab(player, href, signal) {
    if (location.origin !== "https://zhengtongdu.com") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/one-take-lab/navigate.js", {
        scope: "/one-take-lab/", updateViaCache: "none"
      }).catch(error => console.warn("Lab navigation unavailable.", error));
    }
    const revision = "academic-homepage";
    const blob = "c799507238121b40ef17dfa878122089efa216a2";
    const integrity = "sha256-VI6bjSOwioHaxGXNTmDLBjRVvu6487US396J6mQ7Nj8=";
    const project = "ZhengtongDu/zhengtongdu.github.io";
    const path = "/docs/one-take-lab/index.html?v=" + blob.slice(0, 12);
    const available = () => !signal.aborted && player.isConnected && !player.hasAttribute("srcdoc");
    if (!("integrity" in Request.prototype)) return;
    async function read(url, headers) {
      if (!available()) return;
      try {
        const result = await fetch(url, {
          signal, headers, integrity, credentials: "omit", cache: "force-cache", referrerPolicy: "no-referrer"
        });
        if (!result.ok) throw new Error("Gallery HTTP " + result.status);
        const html = await result.text();
        if (!available()) return;
        const doc = new DOMParser().parseFromString(html, "text/html");
        const base = doc.createElement("base");
        base.href = href;
        doc.head.prepend(base);
        player.srcdoc = "<!doctype html>" + doc.documentElement.outerHTML;
      } catch (error) {
        if (available()) console.warn("Additional gallery route unavailable.", error);
      }
    }
    const first = setTimeout(() => read("https://raw.githubusercontent.com/" + project + "/" + revision + path), 420);
    const second = setTimeout(() => read("https://cdn.jsdelivr.net/gh/" + project + "@" + revision + path), 1600);
    const last = setTimeout(() => read("https://api.github.com/repos/" + project + "/git/blobs/" + blob,
      { Accept: "application/vnd.github.raw+json" }), 3200);
    signal.addEventListener("abort", () => {
      clearTimeout(first);
      clearTimeout(second);
      clearTimeout(last);
    }, {once: true});
  }

  // 进入时只预载作品目录。选定作品后由顶层页面加载对应的三维场景。
  function prepareLab(box, href) {
    const player = document.createElement("iframe");
    const loading = session.loading = new AbortController();
    player.title = zh ? "一镜到底研究室" : "One Take Lab";
    player.inert = true;
    player.src = href;
    const opening = document.createElement("p");
    opening.setAttribute("role", "status");
    opening.textContent = zh ? "正在打开 one-take lab…" : "Opening one-take lab…";
    const direct = document.createElement("a");
    direct.href = href;
    direct.textContent = zh ? "直接打开" : "Open directly";
    opening.append(" ", direct);

    player.addEventListener("load", () => {
      const doc = player.contentDocument;
      if (!doc || doc.URL === "about:blank" || !doc.querySelector("a[data-lab-link]")) return;
      loading.abort();
      doc.defaultView.addEventListener("lab-language", event => {
        if (player.inert || !history.state?.oneTakeLab || !["en", "zh"].includes(event.detail)) return;
        const url = new URL(location.href);
        url.searchParams.set("lang", event.detail);
        history.replaceState(history.state, "", url);
        document.title = doc.title;
        player.title = event.detail === "zh" ? "一镜到底研究室" : "One Take Lab";
        box.setAttribute("aria-label", player.title);
      });
      opening.remove();
      player.classList.add("loaded");
      if (!player.inert) {
        document.title = doc.title || player.title;
        player.focus({ preventScroll: true });
      }
    });
    box.append(opening, player);
    assistLab(player, href, loading.signal);
    return player;
  }

  function revealLab(mine, href) {
    const { box, player } = mine;
    // 更换地址时，主页上的图标和延迟加载的图片仍按原地址解析。
    const base = mine.base = document.createElement("base");
    base.href = homeBase;
    document.head.prepend(base);
    try {
      if (!history.state?.oneTakeLab) history.pushState({ oneTakeLab: true }, "", href);
    } catch (error) {
      console.error("Could not update the lab address.", error);
      clear();
      location.assign(href);
      return;
    }
    mine.events.abort();
    mine.stage?.free();
    mine.stage = null;
    for (const el of box.querySelectorAll("canvas, .entrance-skip")) el.remove();
    box.className = "lab-player";
    box.setAttribute("aria-label", player.title);
    box.addEventListener("cancel", e => e.preventDefault());
    root.classList.add("lab-open");
    document.title = player.contentDocument?.title || player.title;
    player.inert = false;
    if (player.classList.contains("loaded")) player.focus({ preventScroll: true });
  }

  // 移除遮罩并恢复主页。离开页面、后退回来或跳转迟迟没有发生时调用。
  function clear() {
    const old = session;
    if (!old) return;
    session = null;
    clearTimeout(old.guard);
    old.loading?.abort();
    old.events.abort();
    // 关闭对话框时浏览器会把焦点还给原来的链接。
    if (old.box.open) old.box.close();
    old.box.remove();
    old.stage?.free();
    old.base?.remove();
    if (old.player) document.title = homeTitle;
    root.classList.remove("entering", "lab-open");
    dispatchEvent(new Event("entranceend"));
  }

  function enter(project, link, restoring = false) {
    const href = restoring && project.scene === take ? location.href : link.href;
    const box = document.createElement("dialog"), events = new AbortController();
    const mine = session = { box, events, stage: null, guard: 0, left: false };
    const listen = (target, type, run, options) => target.addEventListener(type, run, { signal: events.signal, ...options });

    // 跳转的唯一出口，只执行一次。
    function leave() {
      if (session !== mine || mine.left) return;
      mine.left = true;
      clearTimeout(mine.guard);
      if (mine.player && box.open) {
        revealLab(mine, href);
        return;
      }
      mine.stage?.pause(true);
      box.classList.add("entrance-done");
      // 网络太慢或跳转被取消时，把主页还给读者。
      mine.guard = setTimeout(clear, 12000);
      location.assign(href);
    }

    try {
      box.className = `entrance ${project.look}`;
      box.tabIndex = -1;
      box.setAttribute("aria-label", zh ? `正在进入 ${project.name}` : `Entering ${project.name}`);
      const skip = document.createElement("button");
      skip.type = "button";
      skip.className = "entrance-skip";
      skip.textContent = zh ? "跳过" : "Skip";
      box.append(skip);
      document.body.append(box);
      box.showModal();
      // 焦点放在对话框本身。按住回车不放时，重复的按键不会误触跳过。
      box.focus({ preventScroll: true });
      root.classList.add("entering");
      if (project.scene === take && link.origin === location.origin) mine.player = prepareLab(box, href);
      if (restoring) { leave(); return; }

      listen(skip, "click", leave);
      listen(box, "cancel", event => { event.preventDefault(); leave(); });
      listen(box, "close", leave);
      // 演出期间主页留在原来的滚动位置。
      listen(box, "wheel", event => event.preventDefault(), { passive: false });
      listen(box, "touchmove", event => event.preventDefault(), { passive: false });
      listen(box, "keydown", event => {
        if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key) || event.key === " " && event.target !== skip) event.preventDefault();
      });
      listen(window, "motionchange", () => { if (still()) leave(); });

      mine.stage = play(mine, project, leave);
      listen(window, "resize", () => { if (!mine.left) mine.stage.resize(dimensions(box)); });

      // 画面长时间不动时也要进入项目页。页面在后台时不计时。
      const arm = () => {
        clearTimeout(mine.guard);
        if (!document.hidden && !mine.left) mine.guard = setTimeout(leave, mine.stage.length * 2000 + 2500);
      };
      listen(document, "visibilitychange", () => { if (!mine.left) { mine.stage.pause(document.hidden); arm(); } });
      arm();
    } catch (error) {
      console.warn("Entrance animation unavailable, opening the page directly.", error);
      leave();
    }
  }

  // 找出这次点击要进入的项目。项目里的其他链接和按钮照常工作。
  function chosen(target) {
    if (!(target instanceof Element)) return null;
    for (const project of projects) {
      const host = target.closest(project.host), link = host?.querySelector(project.link);
      if (!link) continue;
      const control = target.closest("a, button, input, select, textarea, label, summary, audio, video");
      if (control && host.contains(control)) return control.href === link.href ? { project, link: control, native: true } : null;
      // 分区四周的留白不算。
      return target === host ? null : { project, link, native: false };
    }
    return null;
  }

  // 只记录刚刚结束的拖动，读屏工具等直接发出的点击不受影响。
  let press = null, dragEnd = -1e9;
  addEventListener("pointerdown", event => { press = [event.clientX, event.clientY]; }, { capture: true, passive: true });
  addEventListener("pointerup", event => {
    if (press && Math.hypot(event.clientX - press[0], event.clientY - press[1]) > 12) dragEnd = event.timeStamp;
    press = null;
  }, { capture: true, passive: true });
  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const hit = chosen(event.target);
    if (!hit || hit.link.hasAttribute("download") || (hit.link.target && hit.link.target !== "_self")) return;
    // 拖动图形或选中文字后松手不算点按。键盘激活时 detail 为 0。
    const dragged = event.detail > 0 && event.timeStamp - dragEnd < 400;
    if (dragged || (!hit.native && String(getSelection()))) {
      if (hit.native) event.preventDefault();
      return;
    }
    if (session) { event.preventDefault(); return; }
    if (still()) {
      if (!hit.native) location.assign(hit.link.href);
      return;
    }
    event.preventDefault();
    enter(hit.project, hit.link);
  });

  // 后退时释放目录资源。再次前进时从地址恢复访客选择的语言。
  addEventListener("popstate", event => {
    if (event.state?.oneTakeLab) {
      if (!session?.player) {
        const lab = projects.find(p => p.scene === take);
        enter(lab, document.querySelector(lab.host).querySelector(lab.link), true);
      }
    } else {
      clear();
    }
  });
  addEventListener("pagehide", () => { if (!history.state?.oneTakeLab) clear(); });
  addEventListener("pageshow", event => { if (event.persisted && !history.state?.oneTakeLab) clear(); });
})();
