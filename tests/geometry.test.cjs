"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const build = require("../docs/assets/geometry.js");

const vector = (p, q) => [q[0] - p[0], q[1] - p[1]];
const distance = (p, q) => Math.hypot(...vector(p, q));
const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
const side = (p, a, b) => cross(vector(a, b), vector(a, p)) / distance(a, b);
const deviation = (actual, expected, context) => {
  assert.ok(Math.abs(actual - expected) < 1e-10, context + " " + actual + " ≠ " + expected);
};

test("IMO 2008 P6 题设、两条外公切线、辅助点及结论", () => {
  // 包括可选位置及相邻位置之间的取值。
  for (let n = 3400; n <= 5000; n++) {
    const angle = n / 100;
    const { O, A, B, C, D, X, Y, Z, W, I1, I2, r1, r2, K, P, Q, S, T, N1, N2 } = build(angle);
    const close = (x, y, what) => deviation(x, y, String(angle) + "° " + what);

    for (const [a, b, c] of [[A, B, C], [B, C, D], [C, D, A], [D, A, B]]) {
      assert.ok(side(c, a, b) > 0);
    }
    assert.ok(Math.abs(distance(A, B) - distance(B, C)) > 0.01);
    for (const [a, b, p] of [[A, B, Z], [B, C, W], [C, D, Y], [D, A, X]]) {
      close(distance(O, p), 1, "外圆半径");
      close(side(p, a, b), 0, "切点共线");
      close(dot(vector(O, p), vector(a, b)), 0, "半径垂直于切线");
    }
    for (const [v, p] of [[A, Z], [C, W]]) {
      assert.ok(dot(vector(B, v), vector(v, p)) > 0);
    }
    for (const [center, r, a, b, c] of [[I1, r1, A, B, C], [I2, r2, A, C, D]]) {
      assert.ok(r > 0);
      for (const [p, q] of [[a, b], [b, c], [c, a]]) close(side(center, p, q), r, "内切圆");
    }
    for (const [p, q] of [[P, S], [Q, T]]) {
      assert.ok(side(I1, p, q) * side(I2, p, q) > 0);
      close(side(K, p, q), 0, "外公切线经过 K");
      close(Math.abs(side(I1, p, q)), r1, "第一圆相切");
      close(Math.abs(side(I2, p, q)), r2, "第二圆相切");
      close(distance(I1, p), r1, "第一圆切点");
      close(distance(I2, q), r2, "第二圆切点");
    }
    assert.ok(Math.abs(cross(vector(P, S), vector(Q, T))) > 0.001);
    close(distance(O, K), distance(O, X), "K 在外圆上");

    // 采用附录 A 第 18 页给出的形式化构造，辅助圆由 O、W、C 确定。
    close(side(N1, C, I1), 0, "C、I₁、N₁ 共线");
    close(side(N2, O, B), 0, "O、B、N₂ 共线");
    assert.ok(distance(N1, C) > 0.01 && distance(N2, O) > 0.01 && distance(N1, N2) > 0.01);
    for (const p of [W, N1, N2]) close(dot(vector(p, O), vector(p, C)), 0, "以 OC 为直径的圆");
    close(cross(vector(C, I2), vector(K, N1)), 0, "CI₂ 与 KN₁ 平行");
  }
});
