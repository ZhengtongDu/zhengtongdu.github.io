"use strict";

// 两个游戏项目的粒子画面，主页入口和项目页共用。
// 每个 [data-game] 容器有一张画布，容器里每个 [data-art] 元素对应一幅图。
// 项目页左右滑动时，同一批粒子按滑动进度从前一幅图飞到后一幅图。
// 优先使用 WebGL，不可用时改用二维画布并减少粒子。两者都不可用时保留静态图。
(() => {
  const hosts = [...document.querySelectorAll("[data-game]")];
  if (!hosts.length) return;

  const root = document.documentElement;
  const TAU = Math.PI * 2;
  const IN = 5;   // 场景输出：x, y, 色调, 透明度, 大小
  const OUT = 7;  // 绘制输入：x, y, 大小, 透明度, r, g, b
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
  const mix = (a, b, f) => a + (b - a) * f;
  const fract = v => v - Math.floor(v);
  const still = () => root.classList.contains("still");
  const compact = Math.min(innerWidth, screen.width) < 700 || (navigator.hardwareConcurrency || 4) <= 2;

  function randomizer(state) {
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function noise(n, random) {
    const list = new Float32Array(n);
    for (let i = 0; i < n; i++) list[i] = random();
    return list;
  }
  // 按比例把粒子分给图中的各个部分。
  function share(n, parts) {
    const kind = new Uint8Array(n);
    let i = 0, sum = 0;
    parts.forEach((part, k) => {
      sum += part;
      const end = k === parts.length - 1 ? n : Math.round(n * sum);
      while (i < end) kind[i++] = k;
    });
    return kind;
  }
  function put(out, i, x, y, tone, alpha, size) {
    const j = i * IN;
    out[j] = x; out[j + 1] = y; out[j + 2] = tone; out[j + 3] = alpha; out[j + 4] = size;
  }

  /* ---------- 共用形状 ---------- */
  // 折线上 u 处的点，u 按线段序号均分。
  function along(points, u) {
    const s = Math.min(points.length - 1.0001, u * (points.length - 1)), j = Math.floor(s);
    return [mix(points[j][0], points[j + 1][0], s - j), mix(points[j][1], points[j + 1][1], s - j)];
  }
  function polygon(corners, turn, inner = 1) {
    const list = [];
    for (let j = 0; j <= corners; j++) {
      const a = turn + j * TAU / corners, r = j % 2 ? inner : 1;
      list.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return list;
  }
  // 圆角矩形边框，u 按周长均分。
  function frame(u, w, h, r) {
    const a = w - 2 * r, b = h - 2 * r, q = Math.PI * r / 2;
    const parts = [a, q, b, q, a, q, b, q];
    let s = u * (2 * a + 2 * b + 4 * q), k = 0;
    while (k < 7 && s > parts[k]) s -= parts[k++];
    const j = k >> 1, half = (j % 2 ? b : a) / 2, rim = (j % 2 ? w : h) / 2;
    const go = k % 2 ? half + r * Math.sin(s / r) : s - half;
    const up = k % 2 ? rim - r + r * Math.cos(s / r) : rim;
    return j === 0 ? [go, -up] : j === 1 ? [up, go] : j === 2 ? [-go, up] : [-up, -go];
  }
  // 同一组随机数同时给出红桃和黑桃上的位置，两种花色可以平滑互变。
  function suit(random) {
    const a = random() * TAU, rho = random() < .45 ? 1 : Math.sqrt(random());
    const x = rho * 16 * Math.sin(a) ** 3 / 34;
    const y = rho * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 34;
    const heart = [x, -y - .07];
    if (random() > .13) return { heart, spade: [x, y] };
    const v = random();
    return { heart, spade: [(random() - .5) * 2 * (.025 + .15 * v * v), .16 + .34 * v] };
  }
  // 从系统或本站字体的字形中取点，长度单位是字号。
  function glyphs(text) {
    const pad = document.createElement("canvas");
    pad.width = 720; pad.height = 200;
    const c = pad.getContext("2d", { willReadFrequently: true });
    if (!c) return null;
    c.font = '800 150px "Source Sans 3", Arial, sans-serif';
    c.textAlign = "center";
    c.fillText(text, 360, 150);
    const pixels = c.getImageData(0, 0, 720, 200).data, points = [];
    for (let y = 0; y < 200; y += 2) for (let x = 0; x < 720; x += 2) {
      if (pixels[4 * (y * 720 + x) + 3] > 120) points.push([(x - 360) / 150, (y - 100) / 150]);
    }
    return points.length ? { points, width: c.measureText(text).width / 150 } : null;
  }

  /* ========== AlphaSpire ========== */

  // 标题：缓缓转动的八角高塔，火光沿外侧阶梯盘旋而上。
  function tower(n, random) {
    const kind = share(n, [.27, .2, .17, .1, .12, .09, .05]);
    const a = noise(n, random), b = noise(n, random), c = noise(n, random);
    const LEVELS = 14, FACES = 8, LAMPS = 28;
    const radius = h => h < .045 ? .2
      : h < .76 ? mix(.158, .088, (h - .045) / .715)
      : h < .82 ? mix(.088, .13, (h - .76) / .06)
      : h < .87 ? .13 : Math.max(0, .115 * (1 - (h - .87) / .13));
    const facet = angle => Math.cos(Math.PI / FACES) / Math.cos((fract(angle / TAU * FACES) - .5) * TAU / FACES);
    return {
      fill(out, t, dt, box) {
        const K = Math.min(box.h / 1.22, box.w / .86), yaw = .2 * t;
        // 视线与塔的中上部齐平，低处俯视，高处仰视。
        const ring = (i, h, angle, r, tone, alpha, size) => put(out, i,
          box.x + K * r * Math.cos(angle),
          box.y + K * (.555 - h + r * Math.sin(angle) * (.34 - .5 * h)), tone, alpha, size);
        for (let i = 0; i < n; i++) {
          if (kind[i] < 2) {
            let h, turn, r;
            if (kind[i] === 0) {
              const level = Math.floor(a[i] * LEVELS);
              h = level ? .045 + (level - 1) / (LEVELS - 2) * .825 : 0;
              turn = b[i] * TAU;
              r = radius(h) * facet(turn);
            } else {
              turn = Math.floor(a[i] * FACES) * TAU / FACES;
              h = b[i];
              r = radius(h);
            }
            const angle = turn + yaw, front = .5 + .5 * Math.sin(angle);
            ring(i, h, angle, r, clamp(.45 + .65 * Math.cos(angle - .5)), .12 + .72 * front * front, 1.45 + .55 * front);
          } else if (kind[i] === 2) {
            const h = fract(a[i] + .022 * t) * .9, angle = h * TAU * 3.2 + yaw;
            const front = .5 + .5 * Math.sin(angle);
            ring(i, h + (c[i] - .5) * .012, angle, radius(h) + .028 + .024 * b[i], 2 + .85 * c[i],
              .1 + .85 * smooth(front * 1.6 - .3), 1.6 + .8 * front);
          } else if (kind[i] === 3) {
            const lamp = Math.floor(a[i] * LAMPS), h = .1 + .64 * lamp / LAMPS;
            const r = radius(h) * Math.cos(Math.PI / FACES);
            const angle = (lamp * 3 % FACES + .5) * TAU / FACES + yaw;
            const front = Math.max(0, Math.sin(angle));
            ring(i, h + (c[i] - .5) * .032, angle + (b[i] - .5) * .02 / r, r, 2.1,
              front * (.82 + .18 * Math.sin(2 * t + lamp)), 1.75);
          } else if (kind[i] === 4) {
            const f = fract(a[i] + t * (.36 + .16 * c[i])), w = .036 * Math.sin(Math.PI * f ** .6);
            put(out, i, box.x + K * ((b[i] - .5) * 2 * w + .01 * f * Math.sin(4 * t + 9 * f)),
              box.y + K * (.555 - .985 - .15 * f), 2 + .9 * f, .95 * (1 - f) ** .6, 2.4 - f);
          } else if (kind[i] === 5) {
            const angle = a[i] * TAU + .05 * t * (1 + b[i]);
            ring(i, .012 * Math.sin(3 * angle + .6 * t) - .02 * c[i], angle, .21 + .2 * Math.sqrt(b[i]),
              .2 + .8 * c[i], .5 * (1 - .8 * b[i]), 1.5);
          } else {
            const f = fract(a[i] + .045 * t * (1 + c[i]));
            put(out, i, box.x + K * ((b[i] - .5) * .82 + .03 * Math.sin(t + 9 * a[i])),
              box.y + K * (.555 - 1.05 * f), 2.6, .8 * Math.sin(Math.PI * f), 1.7);
          }
        }
      }
    };
  }

  // 路线：每次随机选一条路，从山脚一路点亮到首领。
  function paths(n, random) {
    const ROWS = 7, SPEED = 1.35, nodes = [], rows = [], edges = [];
    const add = (x, y, type) => { nodes.push({ x, y, type, out: [], into: 0, order: -1 }); return nodes.length - 1; };
    for (let r = 0; r < ROWS; r++) {
      const count = 3 + r % 2;
      rows.push(Array.from({ length: count }, (_, j) => add(
        ((j + .5) / count - .5) * .92 + (random() - .5) * .07,
        .45 - r * .115 + (random() - .5) * .03, r ? Math.floor(random() * 4) : 0)));
    }
    const boss = add(0, -.41, 4);
    rows.push([boss]);
    const link = (p, q) => {
      edges.push({ p, q, bow: (random() - .5) * .05, order: -1 });
      nodes[p].out.push(edges.length - 1);
      nodes[q].into++;
    };
    const near = (from, list) => [...list].sort((p, q) => Math.abs(nodes[p].x - nodes[from].x) - Math.abs(nodes[q].x - nodes[from].x));
    for (let r = 0; r < ROWS; r++) {
      for (const p of rows[r]) {
        const next = near(p, rows[r + 1]);
        link(p, next[0]);
        if (next.length > 1 && random() < .5) link(p, next[1]);
      }
      for (const q of rows[r + 1]) if (!nodes[q].into) link(near(q, rows[r])[0], q);
    }

    let route = [];
    function roll() {
      for (const e of edges) e.order = -1;
      for (const p of nodes) p.order = -1;
      route = [];
      let at = rows[0][Math.floor(random() * rows[0].length)];
      nodes[at].order = 0;
      while (nodes[at].out.length) {
        const e = nodes[at].out[Math.floor(random() * nodes[at].out.length)];
        edges[e].order = route.length;
        route.push(edges[e]);
        at = edges[e].q;
        nodes[at].order = route.length;
      }
    }
    roll();

    // 圆、三角、菱形和方块区分不同的地点，顶端的星芒是首领。
    const shapes = [polygon(28, 0), polygon(3, -Math.PI / 2), polygon(4, 0), polygon(4, Math.PI / 4), polygon(20, -Math.PI / 2, .62)];
    const kind = share(n, [.45, .29, .12, .14]);
    const a = noise(n, random), b = noise(n, random), c = noise(n, random);
    const pick = new Uint8Array(n), gx = new Float32Array(n), gy = new Float32Array(n), heat = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pick[i] = Math.floor(a[i] * (kind[i] === 0 ? edges.length : nodes.length - 1));
      const type = kind[i] === 3 ? 4 : nodes[pick[i]]?.type ?? 0;
      const ring = c[i] < .7 ? 1 : type === 4 ? .45 : .35;
      [gx[i], gy[i]] = along(shapes[type], b[i]).map(v => v * ring);
    }
    const DONE = 8;
    let clock = 0;
    const on = (e, f) => {
      const p = nodes[e.p], q = nodes[e.q];
      return [mix(p.x, q.x, f) + e.bow * Math.sin(Math.PI * f), mix(p.y, q.y, f)];
    };
    return {
      settle() { clock = DONE; },
      act(paused) { roll(); clock = paused ? DONE : 0; },
      fill(out, t, dt, box) {
        clock += dt;
        if (clock > 9) { roll(); clock = 0; }
        const s = clock * SPEED, last = route.length;
        const sx = Math.min(box.w, box.h * 1.1), sy = box.h * .98, unit = Math.min(sx, sy);
        const pull = dt ? 1 - Math.exp(-6 * dt) : 1;
        const warm = (i, lit) => (heat[i] += ((lit ? 1 : 0) - heat[i]) * pull);
        for (let i = 0; i < n; i++) {
          if (kind[i] === 0) {
            const e = edges[pick[i]], f = fract(b[i] + .05 * t), [x, y] = on(e, f);
            const h = warm(i, e.order >= 0 && e.order + f < s);
            put(out, i, box.x + sx * x, box.y + sy * y, mix(.2, 2.2, h), .4 + .55 * h, 1.4 + .8 * h);
          } else if (kind[i] === 2) {
            const p = clamp(s - .9 * a[i] * a[i], 0, last - 1e-4), [x, y] = on(route[Math.floor(p)], fract(p));
            const burst = smooth((s - last) / .9), turn = b[i] * TAU + t;
            const r = unit * (.004 + .016 * a[i] + .13 * burst * c[i]);
            put(out, i, box.x + sx * x + r * Math.cos(turn), box.y + sy * y + r * Math.sin(turn),
              3 - .8 * a[i], (1 - .7 * a[i]) * (1 - .45 * burst), 2.3);
          } else {
            const p = nodes[kind[i] === 3 ? boss : pick[i]], big = kind[i] === 3;
            const h = warm(i, p.order >= 0 && s >= p.order);
            const r = unit * (big ? .075 + .012 * h * Math.sin(2.4 * t) : .024 + .007 * h);
            const turn = big ? .12 * t : 0, ca = Math.cos(turn), sa = Math.sin(turn);
            put(out, i, box.x + sx * p.x + r * (gx[i] * ca - gy[i] * sa), box.y + sy * p.y + r * (gx[i] * sa + gy[i] * ca),
              mix(big ? .1 : 1, big ? 2.9 : 2.4, h), .62 + .36 * h, 1.6 + .6 * h);
          }
        }
      }
    };
  }

  // 第 49 层：同一局面模拟二十一次，盾牌前二十次被震散，最后一次变成金色。盾下的珠子记录次数。
  function shield(n, random) {
    const HIT = .55, TRIES = 21, END = HIT * TRIES, LOOP = END + 7;
    const kind = share(n, [.32, .22, .15, .17, .14]);
    const a = noise(n, random), b = noise(n, random), c = noise(n, random);
    const lx = new Float32Array(n), ly = new Float32Array(n);
    const flank = v => .3 * (1 - v ** 2.3);
    const badge = [[0, -.21], [.075, -.02], [.045, -.02], [.062, .2], [-.062, .2], [-.045, -.02], [-.075, -.02], [0, -.21]];
    for (let i = 0; i < n; i++) {
      if (kind[i] === 0) {
        const scale = c[i] < .62 ? 1 : .88;
        let x, y;
        if (a[i] < .28) {
          x = mix(-.3, .3, a[i] / .28);
          y = -.35 - .035 * (1 - Math.abs(x) / .3);
        } else {
          const v = fract((a[i] - .28) / .36);
          x = flank(v) * (a[i] < .64 ? 1 : -1);
          y = -.35 + .77 * v;
        }
        lx[i] = x * scale; ly[i] = y * scale;
      } else if (kind[i] === 1) {
        // 左半边铺斜纹，盾面不对称，静止时也有层次。
        const v = .05 + .85 * a[i], y = (-.35 + .77 * v) * .86, most = flank(v) * .82;
        const x = Math.round((-most * b[i] - y) / .052) * .052 + y;
        lx[i] = clamp(x, -most, 0); ly[i] = y;
      } else if (kind[i] === 2) {
        [lx[i], ly[i]] = along(badge, a[i]);
      }
    }
    let clock = 0;
    return {
      settle() { clock = END + 3; },
      fill(out, t, dt, box) {
        clock = (clock + dt) % LOOP;
        const K = Math.min(box.w / 1.06, box.h / 1.02), oy = box.y - .07 * K;
        const fade = 1 - smooth((clock - LOOP + 1) / 1), won = smooth((clock - END) / .9) * fade;
        const beat = clock / HIT, f = fract(beat), fighting = clock < END;
        const kick = fighting ? (beat < 1 ? 0 : Math.exp(-4 * f)) : .5 * Math.exp(-3 * (clock - END));
        const from = -Math.PI / 2 + 1.25 * Math.sin(Math.floor(beat) * 2.39);
        const ca = Math.cos(from), sa = Math.sin(from);
        for (let i = 0; i < n; i++) {
          if (kind[i] < 3) {
            const turn = b[i] * TAU, r = .085 * kick * c[i] + .003 * Math.sin(2 * t + turn);
            const shine = .5 + .5 * Math.sin(1.5 * t - 5 * (lx[i] + ly[i]));
            const tone = kind[i] === 2 ? mix(1, 2.7, won) : mix(kind[i] ? .15 : .75, 2, won);
            put(out, i, box.x + K * (lx[i] + r * Math.cos(turn)), oy + K * (ly[i] + r * Math.sin(turn)), tone,
              (kind[i] === 1 ? .38 : .78) + .2 * shine, 1.6 + .5 * won);
          } else if (kind[i] === 3) {
            const j = Math.floor(a[i] * TRIES), final = j === TRIES - 1;
            const spot = Math.PI * (.86 - .72 * j / (TRIES - 1)), turn = b[i] * TAU;
            const lit = smooth((clock - (j + 1) * HIT) / .25) * fade;
            const r = (final ? mix(.01, .021, lit) : .01) * (lit > .5 ? Math.sqrt(c[i]) : 1);
            put(out, i, box.x + K * (.47 * Math.cos(spot) + r * Math.cos(turn)),
              oy + K * (.1 + .43 * Math.sin(spot) + r * Math.sin(turn)),
              final ? 2 : mix(.1, 2.9, lit), .4 + .55 * lit, 1.5 + .5 * lit);
          } else if (fighting) {
            const d = mix(.66, .33, f ** 1.6) + .26 * a[i] * (1 - .6 * f), side = (b[i] - .5) * .035 * (1 - a[i]);
            put(out, i, box.x + K * (d * ca - side * sa), oy + K * (d * sa + side * ca), 2.9,
              (1 - a[i]) * smooth(5 * f) * (1 - smooth((f - .88) / .12)), 1.9);
          } else {
            const turn = a[i] * TAU + .3 * t, r = .5 + .035 * b[i];
            put(out, i, box.x + K * r * Math.cos(turn), oy + K * (.02 + r * .92 * Math.sin(turn)), 2 + .6 * c[i], .5 * won, 1.6);
          }
        }
      }
    };
  }

  // 成绩：塔上正好 1,024 扇窗，每扇代表一局，其中 205 扇点亮。
  function windows(n, random) {
    const WINS = 205, cells = [];
    let level = 0;
    for (const [wide, high] of [[32, 14], [24, 16], [16, 9], [20, 2], [8, 1]]) {
      for (let r = 0; r < high; r++, level++) {
        for (let j = 0; j < wide; j++) cells.push({ x: j - (wide - 1) / 2, y: level, rank: -1 });
      }
    }
    const order = cells.map((_, j) => j);
    for (let j = order.length - 1; j > 0; j--) {
      const k = Math.floor(random() * (j + 1));
      [order[j], order[k]] = [order[k], order[j]];
    }
    const lit = order.slice(0, WINS);
    lit.forEach((j, rank) => { cells[j].rank = rank; });
    const each = Math.max(1, Math.floor(n * .88 / cells.length)), body = each * cells.length;
    const a = noise(n, random), b = noise(n, random), c = noise(n, random);
    let clock = 0;
    return {
      // 画面本身就是数据，暂停在哪一刻都要亮满 205 扇。
      exact: true,
      settle() { clock = 99; },
      fill(out, t, dt, box) {
        clock += dt;
        const u = Math.min(box.h / 50, box.w / 35), floor = box.y + 22.5 * u;
        for (let i = 0; i < n; i++) {
          if (i < body) {
            const cell = cells[Math.floor(i / each)], won = cell.rank >= 0;
            const h = won ? smooth(2.2 * (clock - cell.rank / 60)) : 0;
            const r = each === 1 ? 0 : u * mix(.1, .3, h) * Math.sqrt(b[i]), turn = a[i] * TAU;
            put(out, i, box.x + u * cell.x + r * Math.cos(turn), floor - u * cell.y + 1.3 * r * Math.sin(turn),
              mix(.12, 2 + .45 * c[i], h),
              mix(.44, .84 + .16 * Math.sin(1.4 * t + cell.rank), h), mix(1.5, each < 3 ? 3.2 : 2.1, h));
          } else if (i % 3) {
            const f = fract(a[i] + .4 * t * (1 + .3 * c[i])), w = 1.5 * Math.sin(Math.PI * f ** .6);
            put(out, i, box.x + u * (b[i] - .5) * 2 * w, floor - u * (42 + 5.6 * f), 2 + .9 * f, (1 - f) ** .6, 2.2);
          } else {
            // 塔外飘起的火星，不覆盖窗格。
            const f = fract(a[i] + .05 * t), side = i % 2 ? 1 : -1;
            put(out, i, box.x + side * u * (13 + 4 * b[i] + .5 * Math.sin(t + 9 * c[i])), floor - u * (15 + 28 * f),
              2.7, .7 * Math.sin(Math.PI * f), 1.6);
          }
        }
      }
    };
  }

  // 结尾：营火、交叉的木柴和一圈石头。
  function camp(n, random) {
    const kind = share(n, [.56, .17, .13, .07, .07]);
    const a = noise(n, random), b = noise(n, random), c = noise(n, random);
    return {
      fill(out, t, dt, box) {
        const K = Math.min(box.w / .86, box.h / .96);
        for (let i = 0; i < n; i++) {
          let x, y, tone, alpha, size;
          if (kind[i] === 0) {
            // 三束火苗合成一团火。
            const tongue = i % 5 < 3 ? 0 : i % 5 === 3 ? -1 : 1, high = tongue ? .36 : .6;
            const f = fract(a[i] + t * (.3 + .14 * c[i])), edge = (b[i] - .5) * 2;
            const w = (tongue ? .075 : .15) * Math.sin(Math.PI * f ** .55);
            x = tongue * .085 * (1 - .3 * f) + edge * w + .035 * f * Math.sin(2.6 * t + 6 * f + tongue);
            y = .27 - high * f;
            tone = 2 + .95 * Math.max(f, Math.abs(edge) ** 2);
            alpha = .9 * (1 - f) ** .55; size = 2.5 - 1.1 * f;
          } else if (kind[i] === 1) {
            const side = i % 2 ? 1 : -1, lean = side * .24, end = c[i] < .24;
            const turn = b[i] * TAU;
            const l = end ? (a[i] < .5 ? -.23 : .23) + .011 * Math.cos(turn) : (a[i] - .5) * .46;
            const w = end ? .026 * Math.sin(turn) : (b[i] < .5 ? -.026 : .026);
            x = l * Math.cos(lean) - w * Math.sin(lean);
            y = .32 + l * Math.sin(lean) + w * Math.cos(lean);
            tone = w < 0 ? 2.3 : .3; alpha = .85; size = 1.7;
          } else if (kind[i] === 2) {
            const stone = Math.floor(a[i] * 11), place = Math.PI * (stone + .5) / 11, turn = b[i] * TAU;
            x = .36 * Math.cos(place) + .034 * Math.cos(turn);
            y = .345 + .085 * Math.sin(place) + .021 * Math.sin(turn);
            tone = Math.sin(turn) < -.2 ? 1.8 : .2; alpha = .75; size = 1.6;
          } else if (kind[i] === 3) {
            const f = fract(a[i] + .13 * t * (1 + c[i]));
            x = (b[i] - .5) * .5 * (.25 + f) + .03 * Math.sin(3 * t + 9 * c[i]);
            y = .15 - .6 * f; tone = 2.7; alpha = Math.sin(Math.PI * f); size = 1.9;
          } else {
            x = (a[i] - .5) * .84; y = -.45 + .42 * b[i];
            tone = 1; alpha = .3 + .3 * Math.sin(t * (1 + c[i]) + 20 * a[i]); size = 1.5;
          }
          put(out, i, box.x + K * x, box.y + K * y, tone, alpha, size);
        }
      }
    };
  }

  /* ========== AlphaBalatro ========== */

  // 一张牌：边框、中央花色和两角小花色。
  function cards(n, random, w, h) {
    const lx = [new Float32Array(n), new Float32Array(n)], ly = [new Float32Array(n), new Float32Array(n)];
    const mark = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const u = random();
      if (u < .36) {
        const [x, y] = frame(random(), w, h, w * .12);
        lx[0][i] = lx[1][i] = x; ly[0][i] = ly[1][i] = y;
        continue;
      }
      mark[i] = 1;
      const s = suit(random), corner = u > .88 ? (random() < .5 ? -1 : 1) : 0;
      const scale = corner ? w * .15 * -corner : w * .6;
      [s.spade, s.heart].forEach(([x, y], k) => {
        lx[k][i] = x * scale + corner * w * .36;
        ly[k][i] = y * scale + corner * h * .38;
      });
    }
    return { lx, ly, mark };
  }
  // 筹码由外圈、内圈和八段边齿组成，半径为 1。
  function chip(u, v, w) {
    if (w < .4) return [Math.cos(u * TAU), Math.sin(u * TAU)];
    if (w < .62) return [.62 * Math.cos(u * TAU), .62 * Math.sin(u * TAU)];
    const a = (Math.floor(u * 8) + .5 * fract(u * 8)) * TAU / 8, r = .74 + .26 * v;
    return [r * Math.cos(a), r * Math.sin(a)];
  }

  // 标题：五张牌展开成扇形，依次翻面，黑桃与红桃互换。
  function fan(n, random) {
    const CARDS = 5, W = .25, H = .36, ARM = .64, LOOP = 6;
    const body = Math.round(n * .85), deal = cards(body, random, W, H);
    const px = new Float32Array(n), py = new Float32Array(n);
    for (let i = body; i < n; i++) [px[i], py[i]] = chip(random(), random(), random());
    const pose = Array.from({ length: CARDS }, () => ({}));
    let clock = 0;
    return {
      settle() { clock = 1; },
      fill(out, t, dt, box) {
        clock += dt;
        const K = Math.min(box.w / 1.16, box.h / .74), oy = box.y - .125 * K;
        const round = Math.floor(clock / LOOP), phase = clock - round * LOOP;
        pose.forEach((p, k) => {
          const angle = (k - 2) * .27 * (1 + .05 * Math.sin(.7 * t)), q = smooth((phase - 4.4 - .14 * k) / .8);
          p.c = Math.cos(angle); p.s = Math.sin(angle);
          p.x = ARM * p.s; p.y = ARM * (1 - p.c) + .01 * Math.sin(1.2 * t + k);
          p.turn = Math.max(.03, Math.abs(Math.cos(Math.PI * q)));
          p.suit = (k + round + (q >= .5 ? 1 : 0)) % 2;
        });
        for (let i = 0; i < n; i++) {
          if (i < body) {
            const k = i % CARDS, p = pose[k], next = pose[k + 1];
            const x = deal.lx[p.suit][i] * p.turn, y = deal.ly[p.suit][i];
            const X = p.x + x * p.c - y * p.s, Y = p.y + x * p.s + y * p.c;
            let alpha = deal.mark[i] ? .9 : .82;
            // 压在上面的牌会挡住下面的线条。
            if (next) {
              const dx = X - next.x, dy = Y - next.y;
              if (Math.abs(dx * next.c + dy * next.s) < W / 2 * next.turn && Math.abs(dy * next.c - dx * next.s) < H / 2) alpha = .05;
            }
            put(out, i, box.x + K * X, oy + K * Y, deal.mark[i] ? 1 + p.suit : 0, alpha, deal.mark[i] ? 1.8 : 1.65);
          } else {
            const j = i % 3, tilt = Math.cos(.7 * t + j * 2.1 + .5), squash = Math.sign(tilt || 1) * Math.max(.24, Math.abs(tilt));
            const lean = (j - 1) * .3, x = .068 * px[i], y = .068 * py[i] * squash;
            put(out, i, box.x + K * ((j - 1) * .21 + x * Math.cos(lean) - y * Math.sin(lean)),
              oy + K * ((j === 1 ? .36 : .4) - .014 * Math.sin(1.4 * t + j) + x * Math.sin(lean) + y * Math.cos(lean)), 3, .92, 1.7);
          }
        }
      }
    };
  }

  // 方格牌组：八乘八棋盘的四角各去掉三格，正好剩 26 格黑桃和 26 格红桃。
  function board(n, random) {
    const cells = [], LOOP = 6;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      if (Math.min(x, 7 - x) + Math.min(y, 7 - y) > 1) {
        cells.push({ x: x - 3.5, y: y - 3.5, suit: (x + y) % 2, far: Math.hypot(x - 3.5, y - 3.5) });
      }
    }
    const body = Math.round(n * .88);
    const px = new Float32Array(n), py = new Float32Array(n), qx = new Float32Array(n), qy = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (i < body) {
        const s = suit(random)[cells[i % cells.length].suit ? "heart" : "spade"];
        px[i] = s[0] * .86; py[i] = s[1] * .86;
        qx[i] = (random() - .5) * .9; qy[i] = (random() - .5) * .9;
      } else {
        // 外圈是金注筹码的边。
        const u = random(), rim = random();
        const a = rim < .5 ? u * TAU : (Math.floor(u * 24) + .5 * fract(u * 24)) * TAU / 24;
        const r = rim < .28 ? 4.75 : rim < .5 ? 5.2 : 4.75 + .45 * random();
        px[i] = r * Math.cos(a); py[i] = r * Math.sin(a);
      }
    }
    let clock = 0;
    return {
      settle() { clock = 2.6; },
      fill(out, t, dt, box) {
        clock += dt;
        const K = Math.min(box.w, box.h) / 10.8, sway = .09 * Math.sin(.35 * t);
        const spin = .08 * t, cs = Math.cos(spin), ss = Math.sin(spin), ca = Math.cos(sway), sa = Math.sin(sway);
        for (let i = 0; i < n; i++) {
          let x, y, tone, alpha = .9, size = 1.7;
          if (i < body) {
            const cell = cells[i % cells.length], s = fract((clock - .13 * cell.far) / LOOP) * LOOP;
            const m = smooth(s / .9) * (1 - smooth((s - 4.6) / .9)), hop = Math.sin(Math.PI * m) * .12;
            const X = cell.x + mix(qx[i], px[i], m), Y = cell.y + mix(qy[i], py[i], m) - hop;
            x = X * ca - Y * sa; y = X * sa + Y * ca;
            tone = cell.suit ? 2 : .55; alpha = .6 + .32 * m;
          } else {
            x = px[i] * cs - py[i] * ss; y = px[i] * ss + py[i] * cs;
            tone = 3; size = 1.9;
          }
          put(out, i, box.x + K * x, box.y + K * y, tone, alpha, size);
        }
      }
    };
  }

  // 最后一手：五张黑桃散开，重新聚成总分。
  function hand(n, random, env) {
    const RANKS = ["Q", "Q", "10", "6", "2"], W = .178, H = .272, STEP = .2;
    const part = new Uint8Array(n), a = noise(n, random), b = noise(n, random), c = noise(n, random);
    const lx = new Float32Array(n), ly = new Float32Array(n), gx = new Float32Array(n), gy = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = random();
      part[i] = u < .3 ? 0 : u < .62 ? 1 : 2;
      if (part[i] === 0) [lx[i], ly[i]] = frame(random(), W, H, W * .12);
      if (part[i] === 2) {
        const [x, y] = suit(random).spade;
        lx[i] = x * .1; ly[i] = .065 + y * .1;
      }
    }
    function sample() {
      const total = glyphs("510,848"), ranks = RANKS.map(glyphs);
      for (let i = 0; i < n; i++) {
        if (total) {
          const p = total.points[Math.floor(a[i] * total.points.length)], s = .94 / total.width;
          gx[i] = s * (p[0] + (b[i] - .5) * .012); gy[i] = s * (p[1] + (c[i] - .5) * .012);
        }
        const rank = ranks[i % 5];
        if (part[i] === 1 && rank) {
          const p = rank.points[Math.floor(b[i] * rank.points.length)];
          lx[i] = p[0] * .125; ly[i] = -.062 + p[1] * .125;
        }
      }
    }
    sample();
    document.fonts?.load('800 150px "Source Sans 3"', "Q0123456789,")
      .then(() => { sample(); env.refresh(); })
      .catch(error => console.warn("Card font unavailable, keeping the system font.", error));

    let shown = 0, q = 0, wait = 3.2;
    const turn = () => { shown = 1 - shown; wait = shown ? 4.6 : 3.4; };
    return {
      settle() { shown = q = 0; wait = 3.4; },
      act(paused) {
        turn();
        if (!shown && !paused) wait = 1.2;
      },
      fill(out, t, dt, box) {
        wait -= dt;
        if (dt && wait < 0) turn();
        q = dt ? clamp(q + (shown ? dt : -dt) / 1.5) : shown;
        const K = Math.min(box.w / 1.04, box.h / .46);
        for (let i = 0; i < n; i++) {
          const k = i % 5, e = smooth(q * 1.6 - .6 * a[i]), arc = Math.sin(Math.PI * e);
          const lean = (k - 2) * .035, ca = Math.cos(lean), sa = Math.sin(lean);
          const X = (k - 2) * STEP + lx[i] * ca - ly[i] * sa;
          const Y = .012 * (k - 2) ** 2 - .02 + .007 * Math.sin(1.6 * t - .7 * k) + lx[i] * sa + ly[i] * ca;
          const ripple = .003 * Math.sin(3 * t + 14 * gx[i]);
          put(out, i, box.x + K * (mix(X, gx[i], e) + arc * (b[i] - .5) * .32),
            box.y + K * (mix(Y, gy[i] + ripple, e) - arc * .16 * c[i]),
            mix(part[i] ? 1 : 0, 3, e), .9, mix(1.7, 2, e));
        }
      }
    };
  }

  // 成绩：两个模型各一枚筹码，每枚正好 1,024 个点，其中一个是金色。
  function chips(n, random) {
    const RUNS = 1024, R = .25, GOLD = [614, 371];
    const each = Math.max(1, Math.floor(n * .86 / (2 * RUNS))), body = each * 2 * RUNS;
    const a = noise(n, random), b = noise(n, random);
    return {
      fill(out, t, dt, box) {
        const K = Math.min(box.w / 1.08, box.h / .8);
        const place = (k, j) => {
          const r = R * Math.sqrt((j + .5) / RUNS), angle = j * 2.399963 + (k ? -1 : 1) * .07 * t;
          return [(k ? .265 : -.265) + r * Math.cos(angle), (k ? .1 : -.1) + r * Math.sin(angle) * (.95 + .05 * Math.sin(.6 * t + k))];
        };
        for (let i = 0; i < n; i++) {
          if (i < body) {
            const id = Math.floor(i / each), k = id >= RUNS ? 1 : 0, j = id - k * RUNS;
            const [x, y] = place(k, j), r = Math.sqrt((j + .5) / RUNS), gold = j === GOLD[k];
            const notch = r > .82 && Math.floor(fract(j * 2.399963 / TAU) * 16) % 2;
            const jitter = each === 1 ? 0 : .0032, turn = a[i] * TAU;
            put(out, i, box.x + K * (x + jitter * b[i] * Math.cos(turn)), box.y + K * (y + jitter * b[i] * Math.sin(turn)),
              gold ? 3 : notch ? 0 : 1 + k, gold ? 1 : r > .82 ? .85 : r < .52 ? .72 : .34, gold ? 4 : 1.7);
          } else {
            const k = i % 2, [x, y] = place(k, GOLD[k]);
            const ray = Math.floor(a[i] * 8), turn = ray * TAU / 8 + .25 * t;
            const r = (ray % 2 ? .05 : .1) * b[i] * b[i] * (.88 + .12 * Math.sin(2 * t + k));
            put(out, i, box.x + K * (x + r * Math.cos(turn)), box.y + K * (y + r * Math.sin(turn)), 3, 1 - .75 * b[i], 2.4 - b[i]);
          }
        }
      }
    };
  }

  // 结尾：一副牌沿横放的 8 字循环洗牌。
  function shuffle(n, random) {
    const CARDS = compact ? 10 : 14, W = .125, H = .18;
    const deal = cards(n, random, W, H), pose = Array.from({ length: CARDS }, () => ({}));
    return {
      fill(out, t, dt, box) {
        const K = Math.min(box.w / 1.12, box.h / .6);
        pose.forEach((p, k) => {
          const u = TAU * k / CARDS + .32 * t, lean = .75 * Math.sin(u + .6), flip = Math.cos(2 * u + .4);
          p.x = .44 * Math.cos(u); p.y = .34 * Math.sin(u) * Math.cos(u);
          p.scale = 1 + .24 * Math.sin(u); p.near = .5 + .5 * Math.sin(u);
          p.c = Math.cos(lean); p.s = Math.sin(lean);
          p.turn = Math.sign(flip || 1) * Math.max(.2, Math.abs(flip));
        });
        for (let i = 0; i < n; i++) {
          const k = i % CARDS, p = pose[k], s = k % 2;
          const x = deal.lx[s][i] * p.turn * p.scale, y = deal.ly[s][i] * p.scale;
          put(out, i, box.x + K * (p.x + x * p.c - y * p.s), box.y + K * (p.y + x * p.s + y * p.c),
            deal.mark[i] ? 1 + s : (k % 5 ? 0 : 3), .3 + .65 * p.near, 1.35 + .5 * p.near);
        }
      }
    };
  }

  const makers = { tower, paths, shield, windows, camp, fan, board, hand, chips, shuffle };

  /* ---------- 两种绘制方式 ---------- */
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
    let at, bytes;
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
      at = {};
      for (const name of ["res", "dpr", "glow"]) at[name] = gl.getUniformLocation(program, name);
      bytes = 0;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      [["a0", 4, 0], ["a1", 3, 16]].forEach(([name, size, offset]) => {
        const slot = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, OUT * 4, offset);
      });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);
      return true;
    }
    if (!setup()) return null;
    return {
      setup,
      size(w, h, dpr) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(at.res, w, h);
        gl.uniform1f(at.dpr, dpr);
      },
      draw(data, n, glow) {
        gl.uniform1f(at.glow, glow ? 1 : 0);
        if (bytes !== data.byteLength) {
          bytes = data.byteLength;
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        } else {
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        }
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.POINTS, 0, n);
      }
    };
  }
  function flat(canvas) {
    const c = canvas.getContext("2d");
    if (!c) return null;
    const names = new Map();
    let width = 0, height = 0;
    return {
      flat: true,
      size(w, h, dpr) { width = w; height = h; c.setTransform(dpr, 0, 0, dpr, 0, 0); },
      draw(data, n, glow) {
        c.globalCompositeOperation = "source-over";
        c.clearRect(0, 0, width, height);
        if (glow) c.globalCompositeOperation = "lighter";
        for (let j = 0; j < n * OUT; j += OUT) {
          if (data[j + 3] < .02) continue;
          const r = Math.round(data[j + 4] * 31), g = Math.round(data[j + 5] * 31), b = Math.round(data[j + 6] * 31);
          const key = r << 10 | g << 5 | b, size = data[j + 2] * 1.15;
          let name = names.get(key);
          if (!name) names.set(key, name = `rgb(${Math.round(r * 8.22)},${Math.round(g * 8.22)},${Math.round(b * 8.22)})`);
          c.fillStyle = name;
          c.globalAlpha = Math.min(1, data[j + 3]);
          c.fillRect(data[j] - size / 2, data[j + 1] - size / 2, size, size);
        }
        c.globalAlpha = 1;
      }
    };
  }

  /* ---------- 每个容器一张画布 ---------- */
  function mount(host, index) {
    const arts = [...host.querySelectorAll("[data-art]")];
    const slides = arts.map(art => art.closest(".slide"));
    const deck = host.querySelector(".deck");
    if (!arts.length) return;
    let canvas = document.createElement("canvas");
    canvas.className = "game-field";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    let painter = webgl(canvas);
    if (!painter) {
      const fresh = canvas.cloneNode();
      canvas.replaceWith(fresh);
      canvas = fresh;
      painter = flat(canvas);
    }
    if (!painter) { canvas.remove(); return; }

    const n = painter.flat ? (deck ? 2700 : 2000) : compact ? (deck ? 4600 : 3400) : (deck ? 9000 : 6500);
    const seed = noise(n * 3, randomizer(20261227 + index));
    const buffers = [new Float32Array(n * IN), new Float32Array(n * IN)], data = new Float32Array(n * OUT);
    const scenes = [];
    const scene = k => scenes[k] ||= makers[arts[k].dataset.art](n, randomizer(977 * (k + 1) + index), { refresh: wake });

    const always = Boolean(deck) || "eager" in host.dataset;
    let visible = always, lost = false, frameId = 0, last = 0, time = 0, intro = still() ? 1 : 0;
    let width = 0, height = 0, quality = 2, slow = 0, glow = false, colors = [];
    let pointer = null, touch = 0;
    let rested = -1; // 正在完整显示的页，翻页途中为 -1

    function paint() {
      const style = getComputedStyle(host);
      colors = [0, 1, 2, 3].map(j => {
        const hex = parseInt(style.getPropertyValue("--g" + j).trim().slice(1), 16) || 0;
        return [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
      });
      glow = style.getPropertyValue("--glow").trim() === "1";
    }
    function resize() {
      width = canvas.clientWidth; height = canvas.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(quality, devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      painter.size(width, height, dpr);
      // 改变尺寸会清空画布，立即补画一帧。
      if (visible) draw(0);
    }
    function boxOf(k, area) {
      const r = arts[k].getBoundingClientRect(), left = slides[k] ? slides[k].getBoundingClientRect().left : area.left;
      return { x: r.left - left + r.width / 2, y: r.top - area.top + r.height / 2, w: r.width, h: r.height };
    }

    function draw(real) {
      if (lost || !width || !height) return;
      const paused = still(), dt = paused ? 0 : Math.max(real, 1e-4);
      time += dt;
      intro = paused ? 1 : Math.min(1, intro + dt / 1.7);
      touch += ((pointer && !paused ? 1 : 0) - touch) * (paused ? 1 : 1 - Math.exp(-7 * dt));

      let at = deck ? clamp(deck.scrollLeft / Math.max(1, deck.clientWidth), 0, arts.length - 1) : 0;
      if (paused || Math.abs(at - Math.round(at)) < .004) at = Math.round(at);
      const k = Math.floor(at), blend = at - k, area = canvas.getBoundingClientRect();
      // 暂停时停在当前画面。暂停后到达的页，以及翻页途中暂停的页，都直接给出完整画面。
      if (!paused) rested = blend ? -1 : k;
      else if (rested !== k || scene(k).exact) {
        rested = k;
        scene(k).settle?.();
      }
      scene(k).fill(buffers[0], time, dt, boxOf(k, area));
      if (blend) scene(k + 1).fill(buffers[1], time, dt, boxOf(k + 1, area));

      const [A, B] = buffers, hx = pointer?.x ?? -999, hy = pointer?.y ?? -999, REACH = 78;
      for (let i = 0; i < n; i++) {
        const j = i * IN, o = i * OUT, s0 = seed[3 * i], s1 = seed[3 * i + 1], s2 = seed[3 * i + 2];
        let x = A[j], y = A[j + 1], alpha = A[j + 3], size = A[j + 4];
        let tone = clamp(A[j + 2], 0, 3), c = Math.min(2, Math.floor(tone)), f = tone - c;
        let r = mix(colors[c][0], colors[c + 1][0], f), g = mix(colors[c][1], colors[c + 1][1], f), b = mix(colors[c][2], colors[c + 1][2], f);
        if (blend) {
          const e = smooth(blend * 1.6 - .6 * s0), arc = Math.sin(Math.PI * e);
          const wx = B[j] - x, wy = B[j + 1] - y;
          x += wx * e - arc * (s1 - .5) * .5 * wy + arc * (s1 - .5) * 70;
          y += wy * e + arc * (s1 - .5) * .5 * wx + arc * (s2 - .5) * 70;
          alpha = mix(alpha, B[j + 3], e) * (1 - .4 * arc);
          size = mix(size, B[j + 4], e);
          tone = clamp(B[j + 2], 0, 3); c = Math.min(2, Math.floor(tone)); f = tone - c;
          r = mix(r, mix(colors[c][0], colors[c + 1][0], f), e);
          g = mix(g, mix(colors[c][1], colors[c + 1][1], f), e);
          b = mix(b, mix(colors[c][2], colors[c + 1][2], f), e);
        }
        if (intro < 1) {
          const late = 1 - (1 - clamp(1.5 * intro - .5 * s0)) ** 3, turn = s1 * TAU + 2 * (1 - late);
          x += (1 - late) * (24 + 150 * s2) * Math.cos(turn);
          y += (1 - late) * (24 + 150 * s2) * Math.sin(turn);
          alpha *= .3 + .7 * late;
        }
        if (touch > .01) {
          // 粒子在指针周围让开一小圈。
          const dx = x - hx, dy = y - hy, d = Math.hypot(dx, dy);
          if (d < REACH && d > .01) {
            const push = touch * (1 - d / REACH) ** 2;
            x += 24 * push * dx / d; y += 24 * push * dy / d;
            size += 1.1 * push;
          }
        }
        data[o] = x; data[o + 1] = y; data[o + 2] = size; data[o + 3] = alpha;
        data[o + 4] = r; data[o + 5] = g; data[o + 6] = b;
      }
      painter.draw(data, n, glow);
      host.classList.add("drawn");
    }

    function tick(now) {
      frameId = 0;
      if (!visible || document.hidden) { last = 0; return; }
      const gap = last ? (now - last) / 1000 : 0;
      last = now;
      draw(Math.min(.05, gap));
      if (still()) { last = 0; return; }
      // 设备跟不上时改用较低的像素密度。
      if (quality > 1 && gap < .25) {
        slow = gap > .028 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 45) { quality = 1; resize(); }
      }
      wake();
    }
    function wake() {
      if (!frameId && visible && !document.hidden) frameId = requestAnimationFrame(tick);
    }

    arts.forEach((art, k) => {
      slides[k]?.addEventListener("scroll", wake, { passive: true });
      slides[k]?.querySelector(".act")?.addEventListener("click", () => { scene(k).act?.(still()); wake(); });
    });
    deck?.addEventListener("scroll", wake, { passive: true });
    host.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      const area = canvas.getBoundingClientRect();
      pointer = { x: e.clientX - area.left, y: e.clientY - area.top };
    });
    host.addEventListener("pointerleave", () => { if (pointer) pointer = { x: -999, y: -999 }; });
    addEventListener("motionchange", () => { last = 0; wake(); });
    // 主题切换动画会马上截取新画面，这里同步重画。
    addEventListener("themechange", () => { paint(); if (visible) draw(0); });
    document.addEventListener("visibilitychange", () => { last = 0; wake(); });
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; host.classList.remove("drawn"); });
    canvas.addEventListener("webglcontextrestored", () => { lost = false; if (painter.setup()) resize(); });
    if (!always) {
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; last = 0; wake(); }, { rootMargin: "80px" }).observe(canvas);
    }

    paint();
    resize();
    new ResizeObserver(() => {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
      else wake();
    }).observe(canvas);
    // 图的位置可能随字体加载改变。
    document.fonts?.ready.then(wake);
    wake();

    // 空闲时逐个备好其余画面，第一次翻页不用等待。
    function prepare(k) {
      if (k >= arts.length) return;
      scene(k);
      setTimeout(prepare, 60, k + 1);
    }
    setTimeout(prepare, 400, 0);
  }
  hosts.forEach(mount);
})();
