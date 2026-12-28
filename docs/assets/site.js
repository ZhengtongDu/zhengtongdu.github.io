"use strict";

(() => {
  const figure = document.querySelector("#construction");
  const svg = figure.querySelector(".drawing");
  const range = figure.querySelector("#position");
  const toggle = figure.querySelector(".toggle");
  const reset = figure.querySelector(".reset");
  const lang = document.querySelector(".language");
  const anchors = new Set(["#publications", "#research", "#interests", "#projects", "#alphaspire", "#alphabalatro",
    "#one-take-lab", "#education", "#construction", "#example", "#profile"]);
  const languageTarget = lang.getAttribute("href");
  const proof = document.querySelector(".proof-note");
  const assets = new URL(".", document.currentScript.src);
  let started = false;

  // 展开示例后再加载素数动画，按依赖顺序执行两个脚本。
  function loadExample() {
    if (!proof.open || started) return;
    started = true;
    for (const path of ["orbit.js?v=2", "proof.js?v=2"]) {
      const script = document.createElement("script");
      script.async = false;
      script.src = new URL(path, assets).href;
      document.head.append(script);
    }
  }
  proof.addEventListener("toggle", loadExample);

  // 切换语言时保留读者打开的章节。
  function updateLanguageLink() {
    const hash = location.hash;
    lang.setAttribute("href", languageTarget + (anchors.has(hash) ? hash : ""));
    if (hash === "#example") {
      proof.open = true;
      loadExample();
    }
  }
  updateLanguageLink();
  window.addEventListener("hashchange", updateLanguageLink);
  // 手动滚动到兴趣板块时，语言链接也指向对应位置。
  const mast = document.querySelector(".mast");
  const interests = document.getElementById("interests");
  const games = document.getElementById("projects");
  const balatro = document.getElementById("alphabalatro");
  const take = document.getElementById("one-take-lab");
  lang.addEventListener("click", () => {
    const middle = innerHeight / 2;
    const box = games.getBoundingClientRect();
    const lab = take.getBoundingClientRect();
    const start = interests.getBoundingClientRect().top;
    // 兴趣的标题还完整露在页首下方时，回到整个板块的开头。
    if (start <= middle && start >= mast.getBoundingClientRect().bottom) {
      lang.setAttribute("href", languageTarget + "#interests");
    } else if (box.top <= middle && box.bottom > middle) {
      const second = balatro.getBoundingClientRect();
      const stacked = second.top > document.getElementById("alphaspire").getBoundingClientRect().top + 1;
      const target = stacked && second.top <= middle ? "#alphabalatro" : "#projects";
      lang.setAttribute("href", languageTarget + target);
    } else if (lab.top <= middle && lab.bottom > middle) {
      lang.setAttribute("href", languageTarget + "#one-take-lab");
    } else {
      updateLanguageLink();
    }
  });

  const angle = -28 * Math.PI / 180;
  const cs = Math.cos(angle);
  const sn = Math.sin(angle);
  const scale = 124;
  const offset = [145, 208];
  function project([x, y]) {
    return [offset[0] + scale * (x * cs - y * sn), offset[1] + scale * (x * sn + y * cs)];
  }
  const end = (a, b, t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  const ns = "http://www.w3.org/2000/svg";
  function put(parent, tag, attrs) {
    const child = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) child.setAttribute(key, value);
    parent.append(child);
    return child;
  }
  const scene = put(svg, "g", { class: "scene" });

  // The auxiliary construction is always drawn, but only the UV lamp makes it visible.
  const defs = put(svg, "defs", {});
  const SPOT = 118;
  function gradient(tag, id, stops, attrs = {}) {
    const g = put(defs, tag, { id, ...attrs });
    for (const [offset, opacity, kind] of stops) put(g, "stop", { offset, "stop-opacity": opacity, class: kind });
  }
  gradient("radialGradient", "uv-edge", [[0, 1, "white"], [.6, 1, "white"], [.82, .45, "white"], [1, 0, "white"]]);
  gradient("radialGradient", "uv-pool", [[0, .5, "violet"], [.35, .42, "violet"], [.65, .22, "violet"], [.85, .07, "violet"], [1, 0, "violet"]]);
  const mask = put(defs, "mask", { id: "uv-mask", maskUnits: "userSpaceOnUse", x: -200, y: -200, width: 900, height: 760 });
  const hole = put(mask, "circle", { r: SPOT, fill: "url(#uv-edge)" });
  const light = put(svg, "g", { class: "light" });
  scene.before(light); // light falls behind the drawing
  const pool = put(light, "circle", { r: SPOT, fill: "url(#uv-pool)" });
  const hidden = put(svg, "g", { class: "scene uv", mask: "url(#uv-mask)" });
  // 只在 C 的触控区域接管拖动，图中其他位置保留页面滚动和缩放。
  const handle = document.createElement("span");
  handle.className = "handle";
  handle.setAttribute("aria-hidden", "true");
  figure.querySelector(".plate").append(handle);
  let anchor;

  let angleC = range.valueAsNumber;
  function set(value) {
    angleC = value;
    range.value = String(value);
    draw();
  }

  function draw() {
    const g = makeConstruction(angleC);
    const layer = document.createDocumentFragment();
    function circle(center, r, kind) {
      const [cx, cy] = project(center);
      put(layer, "circle", { cx, cy, r, class: kind });
    }
    function line(points, kind) {
      put(layer, "polyline", { points: points.map(p => project(p).join(",")).join(" "), class: kind });
    }
    function label(name, dx, dy, kind = "") {
      const [x, y] = project(g[name]);
      const text = put(layer, "text", { x: x + dx, y: y + dy, class: kind });
      text.textContent = name[0];
      if (name.length > 1) {
        const sub = put(text, "tspan", { dy: 5, "font-size": "70%", "font-style": "normal" });
        sub.textContent = name[1];
      }
    }
    const aux = toggle.getAttribute("aria-expanded") === "true";
    const { A, B, C, D, K, O, W, X, Y, Z, I1, I2, r1, r2, P, Q, S, T, N1, N2 } = g;
    circle(O, scale, "outer");
    for (const [p, q] of [[Z, A], [W, C], [X, D], [Y, D]]) line([p, q], "extension");
    for (const p of [X, Y, W, Z]) circle(p, 2.65, "contact");
    line([O, K], "radius");
    line([A, B, C, D, A], "quad");
    line([A, C], "diagonal");
    circle(I1, scale * r1, "inner");
    circle(I2, scale * r2, "inner");
    for (const p of [P, Q]) line([K, end(K, p, 1.12)], "tangent");
    for (const p of [P, Q, S, T]) circle(p, 2.5, "point warm");
    for (const p of [A, B, D, O]) circle(p, 3.5, "point");
    circle(K, 10.5, "halo");
    circle(K, 5.4, "point warm");
    circle(C, 10, "handle-ring");
    circle(C, 4.6, "point focus");
    label("K", -25, 22, "warm");
    label("D", 6, 30);
    label("A", -15, -12);
    label("B", 7, -4);
    label("C", 13, 15);
    label("O", -22, 21);
    scene.replaceChildren(layer);
    // replaceChildren emptied the fragment, so the same helpers now fill the hidden layer.
    const middle = end(O, C, 0.5);
    circle(middle, Math.hypot(...middle) * scale, "guide-circle");
    line([O, B], "guide");
    line([I1, N1], "guide");
    line([O, W, C, O], "right-triangle");
    for (const p of [N1, N2, W, I1]) circle(p, 4.2, "point auxiliary");
    label("W", 7, 20, "auxiliary");
    label("N1", 8, 19, "auxiliary");
    const [nx, ny] = project(N2);
    put(layer, "line", { x1: nx, y1: ny, x2: nx - 19, y2: 39, class: "leader" });
    label("N2", -32, 32 - ny, "auxiliary");
    label("I1", 9, 16, "auxiliary");
    hidden.replaceChildren(layer);
    anchor = project(C);
    handle.style.left = (100 * anchor[0] / svg.viewBox.baseVal.width) + "%";
    handle.style.top = (100 * anchor[1] / svg.viewBox.baseVal.height) + "%";
    range.setAttribute("aria-valuetext", "∠BOY = " + range.value + "°");
    figure.classList.toggle("with-aux", aux);
    figure.querySelector("#aux-info").hidden = !aux;
    figure.querySelector(".base-info").hidden = aux;
  }

  range.addEventListener("input", () => { hold = 3; set(range.valueAsNumber); });
  toggle.addEventListener("click", () => {
    toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
    draw();
  });
  reset.addEventListener("click", () => {
    toggle.setAttribute("aria-expanded", "false");
    set(Number(range.defaultValue));
  });

  // 把指针投影到直线 BC，由切线段 WC 的长度反求圆心角。
  const { W, B } = makeConstruction(range.valueAsNumber);
  const [wx, wy] = project(W);
  const [bx, by] = project(B);
  const length = Math.hypot(bx - wx, by - wy);
  let pointer = null;
  let grab;
  function projectedDistance(event) {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return ((p.x - wx) * (bx - wx) + (p.y - wy) * (by - wy)) / length;
  }
  handle.addEventListener("pointerdown", event => {
    if (event.button !== 0 || pointer !== null) return;
    pointer = event.pointerId;
    grab = projectedDistance(event) - Math.hypot(anchor[0] - wx, anchor[1] - wy);
    handle.setPointerCapture(pointer);
    figure.classList.add("dragging");
  });
  function move(event) {
    if (pointer !== event.pointerId) return;
    const wc = (projectedDistance(event) - grab) / scale;
    const degrees = 360 * Math.atan(wc) / Math.PI - 70;
    set(Math.min(Number(range.max), Math.max(Number(range.min), degrees)));
  }
  handle.addEventListener("pointermove", move);
  function release(event) {
    if (pointer !== event.pointerId) return;
    if (event.type === "pointerup") move(event);
    pointer = null;
    figure.classList.remove("dragging");
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, release);

  /* The lamp follows the pointer. Otherwise it wanders along the auxiliary points. */
  const plate = figure.querySelector(".plate");
  const lamp = { x: 330, y: 150 };
  let aim = null;
  let visible = false;
  let queued = 0;
  let clock = 0;
  let last = 0;
  const resting = () => document.documentElement.classList.contains("still");

  // C runs back and forth over the whole range. It waits while the reader holds or approaches it.
  let phase = Math.asin((angleC - 42) / 8);
  let hold = 0;
  function sweep(dt) {
    const near = aim && Math.hypot(aim[0] - anchor[0], aim[1] - anchor[1]) < 30;
    if (pointer !== null || near) hold = Math.max(hold, .6);
    if (hold > 0) {
      hold -= dt;
      const back = Math.asin(Math.min(1, Math.max(-1, (angleC - 42) / 8)));
      phase = Math.cos(phase) < 0 ? Math.PI - back : back;
      return;
    }
    phase += .55 * dt;
    set(42 + 8 * Math.sin(phase));
  }
  function shine(now) {
    queued = 0;
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
    last = now;
    if (!resting()) {
      clock += dt;
      sweep(dt);
    }
    const goal = aim || [285 + 125 * Math.cos(.42 * clock), 150 + 62 * Math.sin(.84 * clock)];
    const pull = resting() ? 1 : 1 - Math.exp(-dt * (aim ? 22 : 3));
    lamp.x += (goal[0] - lamp.x) * pull;
    lamp.y += (goal[1] - lamp.y) * pull;
    for (const c of [hole, pool]) {
      c.setAttribute("cx", lamp.x);
      c.setAttribute("cy", lamp.y);
    }
    const settled = resting() || !visible;
    if (settled) last = 0;
    else wake();
  }
  function wake() {
    if (!queued) queued = requestAnimationFrame(shine);
  }
  function point(event) {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    aim = [p.x, p.y];
    wake();
  }
  plate.addEventListener("pointermove", point);
  plate.addEventListener("pointerdown", point);
  plate.addEventListener("pointerleave", event => { if (event.pointerType === "mouse") aim = null; });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(plate);
  new MutationObserver(wake).observe(document.documentElement, { attributeFilter: ["class"] });

  draw();
  figure.querySelector(".controls").hidden = false;
  toggle.hidden = false;
  figure.classList.add("interactive");
})();
