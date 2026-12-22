"use strict";

(() => {
  const figure = document.querySelector("#construction");
  const svg = figure.querySelector(".drawing");
  const range = figure.querySelector("#position");
  const toggle = figure.querySelector(".toggle");
  const reset = figure.querySelector(".reset");
  const lang = document.querySelector(".language");
  const anchors = new Set(["#publications", "#research", "#education", "#construction", "#example", "#profile"]);
  const languageTarget = lang.getAttribute("href");
  const proof = document.querySelector(".proof-note");
  const assets = new URL(".", document.currentScript.src);
  let started = false;

  // 展开示例后再加载素数动画，按依赖顺序执行两个脚本。
  function loadExample() {
    if (!proof.open || started) return;
    started = true;
    for (const path of ["orbit.js", "proof.js?v=2"]) {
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
  // 只在 C 的触控区域接管拖动，图中其他位置保留页面滚动和缩放。
  const handle = document.createElement("span");
  handle.className = "handle";
  handle.setAttribute("aria-hidden", "true");
  figure.querySelector(".plate").append(handle);
  let anchor;

  // field.js reads the current angle and moves C until the reader takes over.
  const shared = window.construction = {
    angle: range.valueAsNumber, auto: true, scale, project,
    set(value) {
      shared.angle = value;
      range.value = String(value);
      draw();
    }
  };
  const takeOver = () => { shared.auto = false; };

  function draw() {
    const g = makeConstruction(shared.angle);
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
    if (aux) {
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
    }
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
    anchor = project(C);
    handle.style.left = (100 * anchor[0] / svg.viewBox.baseVal.width) + "%";
    handle.style.top = (100 * anchor[1] / svg.viewBox.baseVal.height) + "%";
    range.setAttribute("aria-valuetext", "∠BOY = " + range.value + "°");
    figure.classList.toggle("with-aux", aux);
    figure.querySelector("#aux-info").hidden = !aux;
    figure.querySelector(".base-info").hidden = aux;
  }

  range.addEventListener("input", () => { takeOver(); shared.set(range.valueAsNumber); });
  toggle.addEventListener("click", () => {
    toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
    draw();
  });
  reset.addEventListener("click", () => {
    toggle.setAttribute("aria-expanded", "false");
    shared.set(Number(range.defaultValue));
    shared.auto = true;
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
    takeOver();
    grab = projectedDistance(event) - Math.hypot(anchor[0] - wx, anchor[1] - wy);
    handle.setPointerCapture(pointer);
    figure.classList.add("dragging");
  });
  function move(event) {
    if (pointer !== event.pointerId) return;
    const wc = (projectedDistance(event) - grab) / scale;
    const degrees = 360 * Math.atan(wc) / Math.PI - 70;
    shared.set(Math.min(Number(range.max), Math.max(Number(range.min), degrees)));
  }
  handle.addEventListener("pointermove", move);
  function release(event) {
    if (pointer !== event.pointerId) return;
    if (event.type === "pointerup") move(event);
    pointer = null;
    figure.classList.remove("dragging");
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, release);

  draw();
  figure.querySelector(".controls").hidden = false;
  toggle.hidden = false;
  figure.classList.add("interactive");
})();
