"use strict";

// 「游戏 AI」的两个演示。每个演示是一条时间线，pose(t) 直接给出 t 时刻的画面数值，
// 所以任何时刻暂停、跳步或重播，画面都是合法状态。只有手动选牌和高亮选项时有一小段位置过渡。
(() => {
  const figures = [...document.querySelectorAll(".alpha-figure[data-alpha]")];
  if (!figures.length) return;

  const root = document.documentElement;
  const WIDTH = 400, HEIGHT = 360;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = v => v * v * (3 - 2 * v);
  const span = (t, start, length) => smooth(clamp((t - start) / length));
  const bump = (t, start, length) => Math.sin(Math.PI * clamp((t - start) / length));
  const mix = (a, b, f) => a + (b - a) * f;
  const comma = n => n.toLocaleString("en-US");

  function attr(node, name, value) {
    value = typeof value === "number" ? String(Math.round(value * 1000) / 1000) : value;
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  }
  function write(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }
  function draw(parent, name, attributes, content) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const key in attributes) attr(node, key, attributes[key]);
    if (content !== undefined) node.textContent = content;
    parent.append(node);
    return node;
  }
  function html(parent, name, className, content) {
    const node = document.createElement(name);
    if (className) node.className = className;
    if (name === "button") node.type = "button";
    if (content !== undefined) node.textContent = content;
    parent.append(node);
    return node;
  }
  // 透明的 HTML 按钮盖在图形上，键盘、触屏和读屏软件都能直接使用。
  function hotspot(stage, label, w, h) {
    const node = html(stage, "button", "alpha-hit");
    node.setAttribute("aria-label", label);
    node.setAttribute("aria-pressed", "false");
    node.style.width = 100 * w / WIDTH + "%";
    node.style.height = 100 * h / HEIGHT + "%";
    return node;
  }
  function place(node, x, y) {
    const left = (100 * x / WIDTH).toFixed(2) + "%", top = (100 * y / HEIGHT).toFixed(2) + "%";
    if (node.dataset.at === left + top) return;
    node.dataset.at = left + top;
    node.style.left = left;
    node.style.top = top;
  }

  // chapters 的每一项是 [按钮文字, 秒数, 说明, 可选的 [秒数, 过程说明]]。
  // 过程说明只在结果出现前使用，避免文字比画面先说出结果。

  /* ---------- UCT：20 次失败之后的第 21 次推演 ---------- */
  function spire(stage, svg, zh) {
    const X = [80, 200, 320], NAMES = ["A", "B", "C"], NODE = 96, BASE = 346, UNIT = 80;
    const BONUS = [.916, .916, .989];
    // 三项各访问 7 次后的探索奖励，约 0.923。探索常数 1.4 来自原始记录。
    const LEVEL = 1.4 * Math.sqrt(Math.log(21) / 7);
    const COMPARE = 9.5, RUN = 15.5, UPDATE = 24;
    const WIN = 21, BACK = 22, BARS = 23, BAR = 24, MEAN = 27, LINE = 28, LEAD = 29, FOCUS = 30, NEXT = 33;
    let focus = -1;

    for (const x of X) draw(svg, "path", { class: "alpha-base", d: `M${x - 36} ${BASE}h72` });
    const ghosts = X.map(x => draw(svg, "rect", { class: "alpha-ghost", x: x - 30, y: BASE - 74, width: 60, height: 74 }));

    // 轮流访问 A、B、C，20 次正好是 7、7、6。最后一条留给第 21 次。
    const lanes = Array.from({ length: 21 }, (_, i) => {
      const k = i === 20 ? 2 : i % 3, slot = i === 20 ? 6 : Math.floor(i / 3);
      const a = (slot - 3) * 13.3 * Math.PI / 180, x = X[k], o = (slot - 3) * 5;
      const ex = x + 80 * Math.sin(a), ey = NODE + 80 * Math.cos(a);
      const d = `M200 22C${mix(200, x, .12) + o} 62 ${x + o} 46 ${x} ${NODE}C${x} ${NODE + 28} ${mix(ex, x, .35)} ${NODE + 40} ${ex} ${ey}`;
      return { k, ex, ey, path: draw(svg, "path", { class: "alpha-lane", d, pathLength: 1, "stroke-dasharray": "1 1" }) };
    });
    for (const lane of lanes) lane.mark = draw(svg, "circle", { class: "alpha-mark" });
    const last = lanes[20];
    const along = (lane, p) => {
      lane.length = lane.length || lane.path.getTotalLength();
      return lane.path.getPointAtLength(p * lane.length);
    };
    const ripple = draw(svg, "circle", { class: "alpha-ripple", cx: last.ex, cy: last.ey });
    const pulse = draw(svg, "circle", { class: "alpha-pulse", r: 5 });

    draw(svg, "path", { class: "alpha-root", d: "M200 13l9 9-9 9-9-9z" });
    const total = draw(svg, "text", { class: "alpha-small", x: 218, y: 28 });
    const nodes = X.map((x, k) => {
      const ring = draw(svg, "circle", { class: "alpha-node", cx: x, cy: NODE, r: 19 });
      draw(svg, "text", { class: "alpha-letter", x, y: NODE + 7.5, "text-anchor": "middle" }, NAMES[k]);
      return ring;
    });
    const records = X.map(x => draw(svg, "text", { class: "alpha-record", x, y: 205, "text-anchor": "middle" }));

    const legend = draw(svg, "text", { class: "alpha-small", x: 200, y: 232, "text-anchor": "middle" });
    draw(legend, "tspan", { class: "alpha-warm" }, zh ? "平均回报" : "mean return");
    draw(legend, "tspan", {}, " + ");
    draw(legend, "tspan", { class: "alpha-cold" }, zh ? "探索奖励" : "exploration bonus");
    const bars = X.map(x => draw(svg, "rect", { class: "alpha-bonus", x: x - 30, width: 60 }));
    const mean = draw(svg, "rect", { class: "alpha-mean", x: X[2] - 30, width: 60 });
    const values = X.map(x => draw(svg, "text", { class: "alpha-value", x, y: BASE - 12, "text-anchor": "middle" }));
    const line = draw(svg, "path", { class: "alpha-line" });
    const gain = draw(svg, "text", { class: "alpha-value alpha-warm", x: X[2], "text-anchor": "middle" }, "+1/7");

    const hits = NAMES.map((name, k) => {
      const hit = hotspot(stage, zh ? `查看选项 ${name} 的记录` : `Show the record of option ${name}`, 72, 76);
      place(hit, X[k], NODE);
      return hit;
    });
    const record = (visits, wins) => {
      if (!visits) return zh ? "尚未推演" : "no runs yet";
      return zh ? `${visits} 次 ${wins} 胜` : `${wins} of ${visits} won`;
    };

    return {
      name: zh ? "UCT 演示" : "UCT demo",
      label: zh
        ? "三个选项的搜索树。前 20 次推演全部失败，A、B、C 的访问数是 7、7、6。第 21 次选 C 并获胜，C 变为 7 次 1 胜。"
        : "Search tree with three options. The first 20 rollouts all lose, with 7, 7 and 6 visits to A, B and C. Rollout 21 picks C and wins, so C has 1 win in 7 visits.",
      size: 34,
      soft: [FOCUS, FOCUS + 3],
      hits,
      chapters: zh ? [
        ["20 次", COMPARE, "第 49 层，第 2 回合。前 20 次推演全部失败。点 A、B、C 可以看各自的记录。",
          [6.7, "第 49 层，第 2 回合。先推演 20 次，看看 A、B、C 哪个更好。"]],
        ["比较", RUN - COMPARE, "三项的平均回报都是 0。C 只试过 6 次，探索奖励最高，约 0.989，所以下一次选 C。"],
        ["第 21 次", UPDATE - RUN, "这次赢了。结果沿原路传回，C 变成 7 次 1 胜。", [5, "第 21 次推演选 C。"]],
        ["更新", 8, "三项都试过 7 次，探索奖励都约为 0.923。C 的平均回报更高，下一次还会选它。只赢一次，还不能证明 C 最好。"]
      ] : [
        ["20 runs", COMPARE, "Floor 49, turn 2. The first 20 rollouts all lost. Tap A, B or C to see its record.",
          [6.7, "Floor 49, turn 2. The search starts with 20 rollouts across A, B and C."]],
        ["Compare", RUN - COMPARE, "Every option averages 0. C has only 6 visits, so its exploration bonus is highest, about 0.989. C is next."],
        ["Run 21", UPDATE - RUN, "It wins. The result travels back up the tree, and C now has 1 win in 7 visits.", [5, "Rollout 21 goes to C."]],
        ["Update", 8, "All three have 7 visits and a bonus of about 0.923. C has the higher average, so it is next. One win does not prove C is best."]
      ],
      clear() { focus = -1; },
      tap(k, chapter) {
        focus = focus === k ? -1 : k;
        if (focus < 0) return {};
        const late = chapter > 1, visits = k < 2 || late ? 7 : 6, wins = late && k === 2 ? 1 : 0;
        const average = wins ? "1/7" : "0", bonus = (late ? LEVEL : BONUS[k]).toFixed(3);
        return {
          say: zh
            ? `方案 ${NAMES[k]} 推演了 ${visits} 次，赢了 ${wins} 次。平均回报 ${average}，探索奖励约 ${bonus}。`
            : `Option ${NAMES[k]} won ${wins} of ${visits} rollouts. Mean return ${average}, exploration bonus about ${bonus}.`
        };
      },
      pose(t, v) {
        for (let i = 0; i < 20; i++) v[i] = span(t, .4 + 5.4 * (i / 19) ** .7, .9);
        v[20] = span(t, RUN + .6, 2.2);
        v[WIN] = span(t, RUN + 2.7, .9);
        v[BACK] = span(t, RUN + 3.4, 1.6);
        // 旧的探索奖励在计数更新前淡出，更新后的数值在最后一步重新升起。
        const after = t >= UPDATE;
        const grow = span(t, after ? UPDATE + .1 : COMPARE + .2, .9);
        const fade = after ? 1 : (1 - .6 * span(t, RUN + .2, .5)) * (1 - span(t, RUN + 4.2, .6));
        v[NEXT] = after ? 1 : 0;
        v[BARS] = grow * fade;
        for (let k = 0; k < 3; k++) {
          v[BAR + k] = grow * (after ? LEVEL : BONUS[k]);
          v[FOCUS + k] = focus < 0 || focus === k ? 1 : .25;
        }
        v[MEAN] = span(t, UPDATE + 1.2, .8) / 7;
        v[LINE] = after ? span(t, UPDATE + 2, .5) : span(t, COMPARE + 1.2, .6) * fade;
        v[LEAD] = span(t, COMPARE + 1.7, .6);
      },
      draw(v) {
        // 光点回到根节点时，访问数、胜数和总次数同时更新。
        const visits = [0, 0, 0], returned = v[BACK] >= 1;
        lanes.forEach((lane, i) => {
          const p = v[i], done = p > .97, win = i === 20 && done;
          if (done && (i < 20 || returned)) visits[lane.k]++;
          const visible = p > .004 ? "visible" : "hidden";
          attr(lane.path, "visibility", visible);
          attr(lane.mark, "visibility", visible);
          if (p <= .004) return;
          const state = win ? " alpha-won" : done ? "" : " alpha-live";
          attr(lane.path, "class", "alpha-lane" + state);
          attr(lane.mark, "class", "alpha-mark" + state);
          attr(lane.path, "stroke-dashoffset", 1 - p);
          attr(lane.path, "opacity", v[FOCUS + lane.k]);
          attr(lane.mark, "opacity", v[FOCUS + lane.k]);
          const at = p < 1 ? along(lane, p) : { x: lane.ex, y: lane.ey };
          attr(lane.mark, "cx", at.x);
          attr(lane.mark, "cy", at.y);
          attr(lane.mark, "r", win ? 6 : 3.6);
        });

        attr(ripple, "r", 6 + 22 * v[WIN]);
        attr(ripple, "opacity", v[WIN] > .01 ? 1 - v[WIN] : 0);
        const moving = v[BACK] > 0 && !returned;
        attr(pulse, "visibility", moving ? "visible" : "hidden");
        if (moving) {
          const at = along(last, 1 - v[BACK]);
          attr(pulse, "cx", at.x);
          attr(pulse, "cy", at.y);
        }

        const runs = visits[0] + visits[1] + visits[2];
        write(total, zh ? `推演 ${runs} 次` : `${runs} rollout${runs === 1 ? "" : "s"}`);
        let top = 0;
        for (let k = 0; k < 3; k++) {
          const wins = k === 2 && returned ? 1 : 0, h = v[BAR + k] * UNIT;
          write(records[k], record(visits[k], wins));
          attr(records[k], "class", "alpha-record" + (wins ? " alpha-warm" : ""));
          attr(records[k], "opacity", v[FOCUS + k]);
          attr(nodes[k], "stroke-width", 1.6 + (k === 2 ? 1.8 * v[LEAD] : 0) + (focus === k ? 1.4 : 0));
          attr(ghosts[k], "opacity", 1 - clamp(v[BARS] * 3));
          attr(bars[k], "y", BASE - h);
          attr(bars[k], "height", h);
          attr(bars[k], "opacity", v[BARS] * v[FOCUS + k]);
          attr(bars[k], "fill-opacity", .2 + (k === 2 ? .22 * v[LEAD] : 0));
          write(values[k], (v[NEXT] ? LEVEL : BONUS[k]).toFixed(3));
          attr(values[k], "opacity", v[BARS] * v[FOCUS + k] * clamp(h / 40 - .4));
          top = Math.max(top, h + (k === 2 ? v[MEAN] * UNIT : 0));
          attr(hits[k], "aria-pressed", String(focus === k));
        }
        attr(mean, "y", BASE - (v[BAR + 2] + v[MEAN]) * UNIT);
        attr(mean, "height", v[MEAN] * UNIT);
        attr(mean, "opacity", v[BARS] * v[FOCUS + 2]);
        attr(gain, "y", BASE - top - 6);
        attr(gain, "opacity", clamp(v[MEAN] * 7) * v[FOCUS + 2]);
        attr(line, "d", `M40 ${(BASE - top).toFixed(2)}h320`);
        attr(line, "opacity", v[LINE]);
      }
    };
  }

  /* ---------- 一手同花：371,064 到 510,848 ---------- */
  function balatro(stage, svg, zh) {
    const CARDS = [["Q", 0], ["Q", 0], ["10", 0], ["6", 0], ["4", 1], ["3", 1], ["2", 0], ["2", 1]];
    const CHOSEN = [0, 1, 2, 3, 6];
    const BEFORE = 371064, GOAL = 400000, ADDED = 139784, SCALE = 560000;
    const HAND = 314, PLAYED = 221, CX = 200, CY = 180, R = 150;
    const PLAY = 5.5, COUNT = 11;
    const SWEEP = 24, FLUSH = 25, FLOW = 26, SCORE = 27;
    const SUITS = [
      "M0-9C4-5 9-2 9 2.6A4.6 4.6 0 0 1 1 5.2L3 9H-3L-1 5.2A4.6 4.6 0 0 1-9 2.6C-9-2-4-5 0-9Z",
      "M0 8C-4 4-9 1-9-3.5A4.6 4.6 0 0 1 0-5.2A4.6 4.6 0 0 1 9-3.5C9 1 4 4 0 8Z"
    ];
    const raised = CARDS.map(() => false);
    let picks = null;

    const point = (f, r = R) => [CX - r * Math.cos(Math.PI * f), CY - r * Math.sin(Math.PI * f)];
    const arc = name => draw(svg, "path", { class: name, d: `M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}`, pathLength: 1 });
    // 只画弧线上从 a 到 b 的一段。
    const cut = (path, a, b) => {
      attr(path, "stroke-dasharray", `0 ${a.toFixed(5)} ${Math.max(0, b - a).toFixed(5)} 2`);
      attr(path, "visibility", b - a > .0005 ? "visible" : "hidden");
    };
    const start = BEFORE / SCALE, goal = GOAL / SCALE;
    arc("alpha-track");
    cut(arc("alpha-gap"), start, goal);
    cut(arc("alpha-before"), 0, start);
    const sweep = arc("alpha-sweep"), extra = arc("alpha-added");
    const [gx, gy] = point(goal), [ax, ay] = point(goal, R - 12), [bx, by] = point(goal, R + 20);
    const tick = draw(svg, "path", { class: "alpha-tick", d: `M${ax} ${ay}L${bx} ${by}` });
    const burst = draw(svg, "circle", { class: "alpha-ripple", cx: gx, cy: gy });
    draw(svg, "text", { class: "alpha-small", x: 396, y: 32, "text-anchor": "end" }, (zh ? "目标 " : "Target ") + comma(GOAL));
    const score = draw(svg, "text", { class: "alpha-score", x: CX, y: 128, "text-anchor": "middle" });
    const change = draw(svg, "text", { class: "alpha-change", x: CX, y: 157, "text-anchor": "middle" });

    for (let j = 0; j < 5; j++) {
      draw(svg, "rect", { class: "alpha-ghost", x: CX + (j - 2) * 50 - 21, y: PLAYED - 30, width: 42, height: 60, rx: 5 });
    }
    const flush = draw(svg, "g", {});
    draw(flush, "path", { class: "alpha-line", d: "M79 265h78M243 265h78" });
    draw(flush, "text", { class: "alpha-record alpha-warm", x: CX, y: 271, "text-anchor": "middle" }, zh ? "同花" : "Flush");

    const cards = CARDS.map(([rank, suit]) => {
      const card = draw(svg, "g", {});
      const face = draw(card, "rect", { class: "alpha-card", x: -21, y: -30, width: 42, height: 60, rx: 5 });
      const ink = draw(card, "g", { class: suit ? "alpha-heart" : "alpha-spade" });
      draw(ink, "text", { class: "alpha-rank", y: -6, "text-anchor": "middle" }, rank);
      draw(ink, "path", { d: SUITS[suit], transform: "translate(0 14)" });
      return { card, face };
    });
    const dots = Array.from({ length: 25 }, () => draw(svg, "circle", { class: "alpha-pulse", r: 3.2 }));

    const hits = CARDS.map(([rank, suit], i) => hotspot(stage, zh
      ? `第 ${i + 1} 张，${suit ? "红桃" : "黑桃"} ${rank}`
      : `Card ${i + 1}, ${rank} of ${suit ? "hearts" : "spades"}`, 47, 72));

    return {
      name: zh ? "出牌演示" : "Card play demo",
      label: zh
        ? "模型从八张手牌中选出黑桃 Q、Q、10、6、2，组成同花。分数从 371,064 增加 139,784，到 510,848，超过 400,000 的目标。"
        : "From eight cards the model plays the Q, Q, 10, 6 and 2 of spades, a flush. The score rises by 139,784 from 371,064 to 510,848, past the 400,000 target.",
      size: 28,
      soft: [0, 24],
      hits,
      chapters: zh ? [
        ["手牌", PLAY, "第 273 步前有 371,064 分，离目标还差 28,936 分。点牌可以自己试选。"],
        ["同花", COUNT - PLAY, "模型从八张牌里选出五张黑桃，组成同花。这局的牌组里有两张黑桃 Q。"],
        ["得分", 9, "这手增加 139,784 分，总分到了 510,848。分数来自这局当时的配置，换一局就不同。",
          [4, "五张黑桃开始计分，总分从 371,064 往上加。"]]
      ] : [
        ["Hand", PLAY, "Before step 273 the run has 371,064 points, 28,936 short of the target. Tap cards to try your own pick."],
        ["Flush", COUNT - PLAY, "The model plays five of its eight cards, all spades, for a flush. This run's deck has two queens of spades."],
        ["Score", 9, "The hand adds 139,784, for a total of 510,848. The amount depends on this run's setup at that moment.",
          [4, "The five spades score, and the total climbs from 371,064."]]
      ],
      clear() { picks = null; },
      tap(i) {
        // 从画面上已经抬起的牌接着选。
        if (!picks) picks = new Set(CARDS.map((_, n) => n).filter(n => raised[n]));
        let full = false;
        if (picks.has(i)) picks.delete(i);
        else if (picks.size < 5) picks.add(i);
        else full = true;
        if (full) return { chapter: 0, say: zh ? "最多选五张，先点掉一张。" : "Five cards at most. Tap one to put it back." };
        // 选中的和模型一样，就接着演示得分。
        if (CHOSEN.every(n => picks.has(n))) return { play: 2 };
        if (!picks.size) return { chapter: 0, say: zh ? "点牌试选，最多五张。" : "Tap up to five cards." };
        const ranks = [...picks].map(n => CARDS[n][0]);
        const pairs = ranks.length - new Set(ranks).size;
        const kind = (zh ? ["高牌", "一对", "两对"] : ["high card", "a pair", "two pair"])[pairs];
        return {
          chapter: 0,
          say: zh
            ? `你选了 ${picks.size} 张，牌型是${kind}。记录里只有模型那一手的分数。`
            : `You picked ${picks.size} ${picks.size === 1 ? "card" : "cards"} (${kind}). Only the model's own hand has a recorded score.`
        };
      },
      pose(t, v) {
        for (let i = 0; i < 8; i++) {
          const j = CHOSEN.indexOf(i);
          let x = CX + (i - 3.5) * 47, y = HAND, alpha = 1;
          if (picks) {
            if (picks.has(i)) y -= 24;
          } else {
            y -= 7 * bump(t, 2 + .09 * i, .55);
            if (j < 0) alpha -= .12 * span(t, PLAY + .3, .6);
            else {
              const move = span(t, PLAY + .5 + .28 * j, .8);
              x = mix(x, CX + (j - 2) * 50, move);
              y = mix(y, PLAYED, move) - 7 * bump(t, COUNT + .4 + .12 * j, .5);
            }
          }
          v[3 * i] = x; v[3 * i + 1] = y; v[3 * i + 2] = alpha;
        }
        v[SWEEP] = picks ? 0 : span(t, .3, 1.9);
        v[FLUSH] = picks ? 0 : span(t, PLAY + 2.6, .6);
        v[FLOW] = picks ? 0 : clamp((t - COUNT - .4) / 3.3);
        v[SCORE] = picks ? 0 : span(t, COUNT + 2.3, 1.7);
      },
      draw(v) {
        // 总分和加分用同一个整数，任何时刻都对得上。
        const gained = Math.round(ADDED * v[SCORE]), value = BEFORE + gained, tip = value / SCALE;
        cards.forEach(({ card, face }, i) => {
          const x = v[3 * i], y = v[3 * i + 1];
          raised[i] = y < HAND - 12;
          attr(card, "transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
          attr(card, "opacity", v[3 * i + 2]);
          attr(face, "class", "alpha-card" + (raised[i] ? " alpha-up" : ""));
          attr(hits[i], "aria-pressed", String(raised[i]));
          place(hits[i], x, y);
        });
        const s = v[SWEEP] * 1.2;
        cut(sweep, clamp(s - .2) * start, clamp(s) * start);
        cut(extra, start, tip);
        attr(tick, "class", "alpha-tick" + (value >= GOAL ? " alpha-passed" : ""));
        const cross = clamp((v[SCORE] - (GOAL - BEFORE) / ADDED) / .5);
        attr(burst, "r", 6 + 24 * cross);
        attr(burst, "opacity", cross > 0 ? 1 - cross : 0);
        write(score, comma(value));
        write(change, gained ? "+" + comma(gained) : zh ? "还差 " + comma(GOAL - BEFORE) : comma(GOAL - BEFORE) + " to go");
        attr(change, "class", "alpha-change" + (gained ? " alpha-warm" : ""));
        attr(flush, "opacity", v[FLUSH]);

        // 光点从五张牌出发，从弧线起点流到当前分数的位置。
        dots.forEach((dot, n) => {
          const j = n % 5, u = v[FLOW] * 1.7 - j * .06 - Math.floor(n / 5) * .035;
          const visible = u > 0 && u < 1;
          attr(dot, "visibility", visible ? "visible" : "hidden");
          if (!visible) return;
          let x, y;
          if (u < .3) {
            const w = u / .3, q = 1 - w, from = v[3 * CHOSEN[j]];
            x = q * q * (q + 3 * w) * from + w * w * (3 * q + w) * (CX - R);
            y = q * q * q * 190 + 3 * q * q * w * 155 + 3 * q * w * w * 206 + w * w * w * CY;
          } else [x, y] = point((u - .3) / .7 * tip);
          attr(dot, "cx", x);
          attr(dot, "cy", y);
          attr(dot, "opacity", Math.sqrt(Math.sin(Math.PI * u)));
        });
      }
    };
  }

  /* ---------- 暂停规则 ---------- */
  // 页面处于 html.still 时停下。系统要求减少动态效果时也停下，除非用户自己用全局按钮恢复了动效。
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let wasStill = root.classList.contains("still"), resumed = false;
  const calm = () => root.classList.contains("still") || (reduced.matches && !resumed);
  let wasCalm = calm();

  /* ---------- 播放 ---------- */
  // 两个演示同时可见时轮流播放，避免互相抢注意力。
  const players = [];
  let turn = null;
  const refreshAll = () => { for (const p of players) p.refresh(); };
  function pass(from) {
    const at = players.indexOf(from);
    turn = null;
    for (let s = 1; s <= players.length && !turn; s++) {
      const next = players[(at + s) % players.length];
      if (next.ready()) turn = next;
    }
    if (turn) turn.begin();
    refreshAll();
  }

  // 先收集同一帧内所有图的可见范围，再按页面顺序选择第一个演示。
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      players.find(p => p.figure === entry.target).setVisibility(entry);
    }
    if (!turn || !turn.holds()) pass(turn);
    else refreshAll();
  }, { threshold: [0, .35] });

  function createPlayer(figure, make) {
    const zh = (figure.closest("[lang]") || root).lang.startsWith("zh");
    for (const old of figure.querySelectorAll(".alpha-fallback")) old.remove();
    const box = document.createElement("div");
    box.className = "alpha-box";
    const stage = html(box, "div", "alpha-stage");
    const svg = draw(stage, "svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: "img" });
    const scene = make(stage, svg, zh);
    svg.setAttribute("aria-label", scene.label);
    const caption = html(box, "p", "alpha-say");
    const bar = html(box, "div", "alpha-bar");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", scene.name);
    // 键盘或触屏只移到下方按钮时，让读者看到即将播放的画面。
    bar.addEventListener("click", () => {
      const rect = stage.getBoundingClientRect();
      if (rect.bottom < rect.height / 2) figure.scrollIntoView({ block: "center", behavior: "instant" });
    }, true);
    const main = html(bar, "button", "alpha-main");
    const icon = draw(main, "svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
    const shape = draw(icon, "path", {});

    const starts = [];
    let total = 0;
    for (const chapter of scene.chapters) { starts.push(total); total += chapter[1]; }
    const endOf = c => c + 1 < starts.length ? starts[c + 1] : total;
    // 恰好停在两步交界处时，算作前一步的结尾。
    const chapterAt = time => { let c = 0; while (c + 1 < starts.length && time > starts[c + 1]) c++; return c; };
    const tabs = scene.chapters.map(([name], c) => {
      const tab = html(bar, "button", "alpha-step", name);
      const fill = html(tab, "span");
      fill.setAttribute("aria-hidden", "true");
      tab.addEventListener("click", () => go(c));
      return { tab, fill };
    });

    const goal = new Float64Array(scene.size), shown = new Float64Array(scene.size), offset = new Float64Array(scene.size);
    const [softFrom, softTo] = scene.soft;
    // stop 是单步播放的终点。glide 从 1 降到 0，是手动操作后的位置过渡。
    let t = calm() ? total : 0, stop = Infinity, playing = true, note = null, glide = 0;
    let visible = false, near = false, frame = 0, previous = 0;

    const active = () => turn === player && playing && visible && !document.hidden && !calm();

    function render() {
      scene.pose(t, goal);
      shown.set(goal);
      if (glide > 0) for (let i = softFrom; i < softTo; i++) shown[i] += offset[i] * smooth(glide);
      scene.draw(shown);
      const now = chapterAt(t), [, , result, process] = scene.chapters[now];
      tabs.forEach(({ tab, fill }, c) => {
        const part = clamp((t - starts[c]) / (endOf(c) - starts[c]));
        fill.style.transform = `scaleX(${part.toFixed(3)})`;
        if (c === now) attr(tab, "aria-current", "step");
        else tab.removeAttribute("aria-current");
      });
      write(caption, note || (process && t < starts[now] + process[0] ? process[1] : result));
    }
    function tick(now) {
      frame = 0;
      const dt = previous ? Math.min(.05, (now - previous) / 1000) : 0;
      previous = now;
      glide = Math.max(0, glide - dt / .35);
      let finished = false;
      if (active()) {
        t = Math.min(t + dt, stop, total);
        if (t === stop) {
          stop = Infinity;
          playing = false;
        } else finished = t === total;
      }
      render();
      if (finished) pass(player);
      else if (!playing) player.refresh();
      wake();
    }
    function wake() {
      if (visible && !document.hidden && (active() || glide > 0)) {
        if (!frame) frame = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(frame);
        frame = previous = 0;
      }
    }
    // 用户操作后立即画出新状态，并把播放权交给这个演示。
    function take(soft) {
      glide = 0;
      if (soft && !calm()) {
        scene.pose(t, goal);
        for (let i = softFrom; i < softTo; i++) offset[i] = shown[i] - goal[i];
        glide = 1;
      }
      turn = player;
      render();
      refreshAll();
    }
    function reset() {
      scene.clear();
      note = null;
      stop = Infinity;
    }
    function go(c, soft) {
      reset();
      if (calm()) t = endOf(c);
      else { t = starts[c] + .001; stop = endOf(c); playing = true; }
      take(soft);
    }

    const player = {
      figure,
      setVisibility(entry) {
        visible = entry.isIntersecting;
        near = visible && entry.intersectionRatio >= .35;
      },
      ready: () => near && playing && !document.hidden && !calm(),
      // 用户正在单步播放时，只要还看得见就不让出。
      holds: () => near || (visible && stop !== Infinity),
      begin() {
        if (t < total) return;
        reset();
        t = glide = 0;
        render();
      },
      refresh() {
        const running = turn === player && playing;
        const state = calm() ? 2 : running ? 1 : t === total ? 3 : 0;
        const word = (zh ? ["播放", "暂停", "下一步", "重播"] : ["Play", "Pause", "Next step", "Replay"])[state];
        attr(main, "aria-label", word + (zh ? "，" : ", ") + scene.name);
        attr(main, "title", word);
        attr(shape, "d", ["M8 5l11 7-11 7z", "M8 5v14M16 5v14", "M6 5l9 7-9 7zM19 5v14", "M4 10a8 8 0 1 1 2 8M4 4v6h6"][state]);
        attr(caption, "aria-live", running && stop === Infinity && !calm() ? "off" : "polite");
        wake();
      },
      // 全局暂停时停在当前步骤的完整画面，还没开始就显示最后结果。
      settle() {
        if (!note) t = t === 0 ? total : endOf(chapterAt(t));
        stop = Infinity;
        glide = 0;
        render();
      },
      // 全局恢复时重新开始自动播放。
      resume() {
        reset();
        playing = true;
        render();
      }
    };

    main.addEventListener("click", () => {
      if (calm()) return go((chapterAt(t) + 1) % starts.length);
      if (turn === player && playing) {
        playing = false;
        stop = Infinity;
        take(false);
        return;
      }
      const replay = t === total;
      reset();
      playing = true;
      if (replay) t = 0;
      take(!replay);
    });
    scene.hits.forEach((hit, i) => hit.addEventListener("click", () => {
      const now = chapterAt(t), result = scene.tap(i, now);
      if (result.play !== undefined) return go(result.play, true);
      note = result.say || null;
      t = endOf(result.chapter === undefined ? now : result.chapter);
      stop = Infinity;
      playing = false;
      take(true);
    }));

    render();
    figure.prepend(box);
    figure.dataset.alphaReady = "";
    players.push(player);
    player.refresh();
    visibility.observe(figure);
  }

  const scenes = { spire, balatro };
  for (const figure of figures) {
    if (Object.hasOwn(scenes, figure.dataset.alpha)) createPlayer(figure, scenes[figure.dataset.alpha]);
  }

  function changed() {
    if (calm() === wasCalm) return;
    wasCalm = calm();
    for (const p of players) wasCalm ? p.settle() : p.resume();
    if (wasCalm) return refreshAll();
    if (!turn || !turn.holds()) return pass(turn);
    turn.begin();
    refreshAll();
  }
  new MutationObserver(() => {
    const still = root.classList.contains("still");
    if (still === wasStill) return;
    resumed = wasStill;
    wasStill = still;
    changed();
  }).observe(root, { attributes: true, attributeFilter: ["class"] });
  reduced.addEventListener("change", () => { resumed = false; changed(); });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !turn) pass(turn);
    else refreshAll();
  });
})();
