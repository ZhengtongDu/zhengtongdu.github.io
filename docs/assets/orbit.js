"use strict";

// 两条带状曲线共用一个椭圆截面。数字沿各自的中心线前进，文字保持正向。
function createPrimeOrbit(panel) {
  const canvas = panel.querySelector("canvas");
  const context = canvas.getContext("2d");
  const markers = [panel.querySelector(".natural"), panel.querySelector(".prime")];
  const width = 500;
  const height = 252;
  const tau = Math.PI * 2;
  const samples = 160;
  const points = Array.from({ length: samples }, (_, i) => frame(i * tau / samples));
  const palette = matchMedia("(prefers-color-scheme: dark)");
  let time = 0;
  let inks;

  function frame(angle) {
    return {
      x: Math.cos(angle), y: Math.sin(angle),
      wide: 1 + .25 * Math.sin(angle) ** 2,
      tall: 1 + .25 * Math.cos(angle) ** 2,
      u: Math.cos(3 * angle), v: Math.sin(3 * angle)
    };
  }

  function coordinate(point, c, s, out) {
    const radius = point.u * c - point.v * s;
    const depth = point.v * c + point.u * s;
    out[0] = width / 2 + point.x * point.wide * (210 + 16 * radius);
    out[1] = height / 2 + point.y * point.tall * (83 + 9 * radius) - 6 * point.x + 13 * depth;
  }

  function thread(phase, weight, alpha) {
    const c = Math.cos(phase);
    const s = Math.sin(phase);
    const pos = [0, 0];
    context.beginPath();
    for (const point of points) {
      coordinate(point, c, s, pos);
      context.lineTo(pos[0], pos[1]);
    }
    context.closePath();
    context.globalAlpha = alpha;
    context.lineWidth = weight;
    context.stroke();
  }

  function dot(x, y, size, alpha) {
    context.globalAlpha = alpha;
    context.beginPath();
    context.arc(x, y, size, 0, tau);
    context.fill();
  }

  function draw(seconds) {
    time = seconds;
    context.clearRect(0, 0, width, height);
    const pos = [0, 0];
    const spread = 1.18 + .24 * Math.sin(.62 * seconds);
    for (let i = 0; i < 2; i++) {
      const phase = Math.PI * i - seconds * .68 + .4;
      context.fillStyle = context.strokeStyle = inks[i];
      for (let j = -7; j <= 7; j++) {
        const strength = 1 - Math.abs(j) / 9;
        thread(phase + spread * j / 7, j === 0 ? 1.65 : .94, j === 0 ? .88 : .08 + .25 * strength);
      }
      const angle = seconds * tau / 17 + (i - .8) * Math.PI;
      const c = Math.cos(phase);
      const s = Math.sin(phase);
      coordinate(frame(angle), c, s, pos);
      markers[i].style.transform = "translate(" + (100 * pos[0] / width) + "cqi," +
        (100 * pos[1] / width) + "cqi) translate(-50%, -50%)";
      for (let k = 1; k <= 34; k++) {
        coordinate(frame(angle - k * .021), c, s, pos);
        dot(pos[0], pos[1], 3.9 - .09 * k, .58 * (1 - k / 35));
      }
      for (let k = 1; k <= 12; k++) {
        const t = angle + k * tau / 13;
        const offset = phase + Math.sin(2 * k + seconds * .5) * 1.35;
        coordinate(frame(t), Math.cos(offset), Math.sin(offset), pos);
        dot(pos[0], pos[1], k % 3 === 0 ? 2.75 : 1.6, .66);
      }
    }
    context.globalAlpha = 1;
  }

  function resize() {
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const scale = Math.ceil(panel.getBoundingClientRect().width * ratio) / width;
    if (!scale) return;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    const style = getComputedStyle(panel);
    inks = ["--link", "--accent"].map(key => style.getPropertyValue(key).trim());
    draw(time);
  }

  resize();
  new ResizeObserver(resize).observe(panel);
  palette.addEventListener("change", resize);
  addEventListener("themechange", resize);
  return draw;
}
