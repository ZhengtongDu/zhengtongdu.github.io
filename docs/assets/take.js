"use strict";

// 三路会合入口：三条路线各走各的，同时到达一处，再一起向前。离屏、切到后台或暂停动效时不绘制。
(() => {
  const map = document.querySelector(".take-map");
  if (!map) return;
  const root = document.documentElement;
  const still = () => root.classList.contains("still");
  const clamp = v => Math.min(1, Math.max(0, v));
  const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
  const MEET = 6, GO = 6.6, END = 9.6, LOOP = 11; // 会合、再出发、走完和重新开始的秒数

  const rooms = map.querySelector(".rooms");
  const ring = map.querySelector(".ring");
  const moving = map.querySelectorAll(".trace, .dancer, .lens"); // 重新开始时淡出，底线一直留着
  const routes = [...map.querySelectorAll(".route")].map(group => ({
    line: group.querySelector(".path-line"),
    trace: group.querySelector(".trace"),
    dancer: group.querySelector(".dancer"),
    lens: group.querySelector(".lens"),
  }));

  // 宽屏路线写在页面里，手机采用较窄的路线。join 是会合处的横坐标，gap 是摄影机与舞者的间距。
  const wide = {
    view: map.getAttribute("viewBox"), join: Number(map.dataset.join), gap: 46, dancer: 10, lens: 18, ring: 36,
    rooms: rooms.getAttribute("d"), lines: routes.map(({ line }) => line.getAttribute("d")),
  };
  const compact = {
    view: "0 0 600 400", join: 430, gap: 42, dancer: 13, lens: 23, ring: 44,
    rooms: "M340 140V14H10V386H340V260M10 138H262M10 262H262M340 62H590V338H340",
    lines: [
      "M44 84C84 30 118 118 164 84S226 52 268 96C318 148 366 180 430 182C486 184 530 160 562 164",
      "M44 200C84 244 120 156 166 196S232 240 274 204C316 168 366 198 430 200C486 202 530 178 562 182",
      "M44 320C84 368 120 282 168 320S238 356 280 300C322 244 366 220 430 218C486 216 530 196 562 200",
    ],
  };
  const narrow = matchMedia("(max-width: 38rem)");
  let shape;

  function set(el, values) {
    for (const [name, value] of Object.entries(values)) el.setAttribute(name, value);
  }
  function fit() {
    shape = narrow.matches ? compact : wide;
    map.setAttribute("viewBox", shape.view);
    rooms.setAttribute("d", shape.rooms);
    ring.setAttribute("cx", shape.join);
    routes.forEach((route, i) => {
      const { line, trace, dancer, lens } = route;
      // 页面里的彩色线只画到会合处，动起来后沿整条路线走完。
      line.setAttribute("d", shape.lines[i]);
      trace.setAttribute("d", shape.lines[i]);
      dancer.setAttribute("r", shape.dancer);
      set(lens, { x: -shape.lens / 2, y: -shape.lens / 2, width: shape.lens, height: shape.lens });
      const total = route.total = trace.getTotalLength();
      // 三条路线一直向右，按横坐标二分，求出会合处占全长的比例。
      let low = 0, high = 1;
      for (let n = 0; n < 20; n++) {
        const middle = (low + high) / 2;
        if (trace.getPointAtLength(middle * total).x < shape.join) low = middle; else high = middle;
      }
      route.join = high;
    });
  }

  function draw(clock) {
    const before = smooth(clock / MEET), after = smooth((clock - GO) / (END - GO));
    for (const { trace, total, join, dancer, lens } of routes) {
      const s = join * before + (1 - join) * after;
      const p = trace.getPointAtLength(s * total);
      const q = trace.getPointAtLength(Math.max(0, s * total - shape.gap));
      trace.style.strokeDasharray = `${(s * total).toFixed(1)} ${Math.ceil(total) + 10}`;
      set(dancer, { cx: p.x, cy: p.y });
      // 摄影机的方框跟在身后，朝向走来的方向。
      const turn = Math.atan2(p.y - q.y, p.x - q.x) * 180 / Math.PI;
      lens.setAttribute("transform", `translate(${q.x} ${q.y}) rotate(${turn})`);
    }
    const pulse = clamp((clock - MEET + .2) / 1.4);
    ring.setAttribute("r", shape.ring - 10 + 40 * smooth(pulse));
    ring.style.opacity = pulse > 0 ? .9 * (1 - pulse) : 0;
    const shown = Math.min(smooth(clock / .5), 1 - smooth((clock - END - .5) / .8));
    for (const el of moving) el.style.opacity = shown;
  }
  // 停住时画出会合的一刻。
  function rest() {
    draw(MEET);
    ring.setAttribute("r", shape.ring);
    ring.style.opacity = .6;
  }

  let visible = false, frame = 0, last = 0, clock = 0;
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || still()) return;
    clock = (clock + (last ? Math.min(.05, (now - last) / 1000) : 0)) % LOOP;
    last = now;
    draw(clock);
    frame = requestAnimationFrame(tick);
  }
  function wake() {
    last = 0;
    if (still()) rest();
    else if (visible && !document.hidden && !frame) frame = requestAnimationFrame(tick);
  }
  fit();
  rest();
  narrow.addEventListener("change", () => { fit(); if (still() || !visible) rest(); });
  addEventListener("motionchange", wake);
  document.addEventListener("visibilitychange", wake);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(map);
})();
