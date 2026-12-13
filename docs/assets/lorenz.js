"use strict";

(() => {
  const canvas = document.getElementById("lorenz");
  const ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const rate = 192;
  const segments = 150;
  const length = 30;
  const count = segments * length + 1;
  const capacity = count + rate;
  const xyz = new Float64Array(capacity * 3);
  const xy = new Float32Array(count * 2);
  const staticView = canvas.hasAttribute("data-still");
  let head = 0;
  const current = [-8, 8, 27];

  // 保持洛伦兹方程和积分步长不变。播放速度只影响每秒展示的轨迹长度。
  function velocity([x, y, z]) {
    return [10 * (y - x), x * (28 - z) - y, x * y - 8 * z / 3];
  }

  function offset(p, slope, dt) {
    return p.map((v, i) => v + slope[i] * dt);
  }

  function advance() {
    const a = velocity(current);
    const b = velocity(offset(current, a, .003));
    const c = velocity(offset(current, b, .003));
    const d = velocity(offset(current, c, .006));
    for (let i = 0; i < 3; i++) {
      current[i] += .001 * (a[i] + 2 * b[i] + 2 * c[i] + d[i]);
    }
  }

  function append() {
    advance();
    xyz.set(current, head * 3);
    head = (head + 1) % capacity;
  }

  for (let i = 0; i <= 400; i++) advance();
  for (let i = 0; i < capacity; i++) append();

  let time = 0;
  let pan = 0;
  let tilt = 0;
  let scale = 0;
  let gradient;
  let accent;

  function draw(dt = 0) {
    const {width, height} = canvas;
    if (!width || !height) return;
    const samples = Math.floor((time + dt) * rate) - Math.floor(time * rate);
    for (let i = 0; i < samples; i++) append();
    time += dt;
    const yaw = pan + .48 + .68 * Math.sin(.32 * time);
    const pitch = tilt + .23 * Math.cos(.32 * time);
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const cb = Math.cos(pitch), sb = Math.sin(pitch);
    let extentX = 0, extentY = 0;

    // 多看一秒的轨迹，为即将到达的外圈预留空间。
    for (let i = 0; i < capacity; i++) {
      const j = 3 * ((head + i) % capacity);
      const x = xyz[j], y = xyz[j + 1], z = xyz[j + 2] - 25;
      const u = x * ca + y * sa;
      const v = -z * cb + (y * ca - x * sa) * sb;
      extentX = Math.max(extentX, Math.abs(u));
      extentY = Math.max(extentY, Math.abs(v));
      if (i < count) {
        xy[i * 2] = u;
        xy[i * 2 + 1] = v;
      }
    }
    const size = Math.min(width, height);
    const limit = Math.min(width / extentX, height / extentY);
    const target = Math.min(size / 47, limit * .456);
    if (!scale) scale = target;
    scale += (target - scale) * (1 - Math.exp(-Math.min(dt, .1) * 3));
    scale = Math.min(scale, limit * .473);
    ctx.setTransform(1, 0, 0, 1, width / 2, height / 2);
    ctx.clearRect(-width / 2, -height / 2, width, height);
    ctx.strokeStyle = gradient;
    ctx.lineCap = ctx.lineJoin = "round";
    for (let n = 0; n < segments; n++) {
      const weight = n / (segments - 1);
      const start = n * length * 2;
      ctx.beginPath();
      ctx.moveTo(xy[start] * scale, xy[start + 1] * scale);
      for (let j = start + 2; j <= start + 2 * length; j += 2) {
        ctx.lineTo(xy[j] * scale, xy[j + 1] * scale);
      }
      ctx.lineWidth = Math.max(.83, size * 1.28 / 700) + size * weight / 700;
      ctx.globalAlpha = (.25 + .74 * weight * weight) * Math.min(1, (n + 1) / 7);
      ctx.stroke();
    }
    const x = xy[xy.length - 2] * scale, y = xy[xy.length - 1] * scale;
    ctx.fillStyle = accent;
    ctx.globalAlpha = .14;
    ctx.beginPath();
    ctx.arc(x, y, size * .018, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, size * .0095, 0, Math.PI * 2);
    ctx.fill();
  }

  function resize() {
    const {width, height} = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const dpi = Math.min(2, devicePixelRatio || 1, 1120 / Math.max(width, height));
    canvas.width = Math.round(width * dpi);
    canvas.height = Math.round(height * dpi);
    const radius = .36 * canvas.width;
    accent = dark.matches ? "#ffab77" : "#b95327";
    gradient = ctx.createLinearGradient(-radius, 0, radius, 0);
    gradient.addColorStop(0, dark.matches ? "#a3f5d5" : "#006d70");
    gradient.addColorStop(.52, dark.matches ? "#5ec5ef" : "#095468");
    gradient.addColorStop(1, accent);
    scale = 0;
    draw();
  }
  resize();
  if (staticView) return;

  let frame = null;
  let previous = 0;
  let inView = false;
  let stopped = reduced.matches;
  let hovered = matchMedia("(hover: hover)").matches && canvas.matches(":hover");
  let drag = null;

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - previous < 16) return;
    draw(Math.min(.1, (now - previous) / 1000));
    previous = now;
  }
  function sync() {
    const active = inView && !document.hidden && !stopped && !hovered && !drag;
    if (active && frame === null) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!active && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  }
  canvas.addEventListener("pointerenter", e => {
    if (e.pointerType === "mouse") { hovered = true; sync(); }
  });
  canvas.addEventListener("pointerleave", e => {
    if (e.pointerType === "mouse") { hovered = false; sync(); }
  });
  canvas.addEventListener("pointerdown", e => {
    if (e.button !== 0 || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan, tilt, moved: false };
    canvas.setPointerCapture(e.pointerId);
    sync();
  });
  function rotate(e) {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    pan = drag.pan + 5 * dx / canvas.clientWidth;
    tilt = Math.max(-1, Math.min(1, drag.tilt + 3 * dy / canvas.clientHeight));
    draw();
  }
  function release(e) {
    if (drag?.id !== e.pointerId) return;
    if (e.type === "pointerup") {
      rotate(e);
      if (!drag.moved) draw(2.7);
    }
    drag = null;
    sync();
  }
  canvas.addEventListener("pointermove", rotate);
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(name, release);
  }
  canvas.addEventListener("keydown", e => {
    switch (e.key) {
      case " ": stopped = !stopped; sync(); break;
      case "ArrowLeft": pan -= .2; break;
      case "ArrowRight": pan += .2; break;
      case "ArrowUp": tilt = Math.max(-1, tilt - .15); break;
      case "ArrowDown": tilt = Math.min(1, tilt + .15); break;
      case "Home": pan = tilt = scale = 0; break;
      case "Enter": draw(2.7); break;
      default: return;
    }
    e.preventDefault();
    draw();
  });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    sync();
  }).observe(canvas);
  document.addEventListener("visibilitychange", sync);
  dark.addEventListener("change", resize);
  reduced.addEventListener("change", event => { stopped = event.matches; sync(); });
})();
