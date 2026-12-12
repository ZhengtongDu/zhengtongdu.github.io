"use strict";

// GenesisGeo 附录 A，图 7。以 O 为原点，外圆半径为单位长度。
function makeConstruction(angle) {
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const norm = (a) => Math.hypot(...a);
  const contact = (degrees) => {
    const t = (degrees * Math.PI) / 180;
    return [Math.cos(t), Math.sin(t)];
  };
  const vertex = (u, v) => mul(add(u, v), 1 / (1 + dot(u, v)));

  const O = [0, 0];
  const Z = contact(-70);
  const W = contact(70);
  const X = contact(26);
  const Y = contact(-angle);
  const A = vertex(Z, X);
  const B = vertex(Z, W);
  const C = vertex(Y, W);
  const D = vertex(X, Y);

  function incircle(a, b, c) {
    const u = norm(sub(b, c));
    const v = norm(sub(c, a));
    const w = norm(sub(a, b));
    const p = u + v + w;
    const center = mul(add(add(mul(a, u), mul(b, v)), mul(c, w)), 1 / p);
    const [x, y] = sub(b, a);
    const [s, t] = sub(c, a);
    return { center, radius: Math.abs(x * t - y * s) / p };
  }

  const { center: I1, radius: r1 } = incircle(A, B, C);
  const { center: I2, radius: r2 } = incircle(A, C, D);

  // K 由两个内切圆的外位似中心求得。两条外公切线由单位法向量确定。
  const K = mul(sub(mul(I2, r1), mul(I1, r2)), 1 / (r1 - r2));
  const d = sub(K, I1);
  const e = mul(d, 1 / norm(d));
  const cosine = r1 / norm(d);
  const sine = Math.sqrt(1 - cosine ** 2);
  const normal = (sign) => add(mul(e, cosine), mul([-e[1], e[0]], sign * sine));
  const P = add(I1, mul(normal(1), r1));
  const Q = add(I1, mul(normal(-1), r1));
  const S = add(I2, mul(normal(1), r2));
  const T = add(I2, mul(normal(-1), r2));

  // OW 垂直于 CW，故经过 O、W、C 的圆以 OC 为直径。
  // 取该圆分别与直线 CI₁、OB 的另一个交点。
  const g = sub(I1, C);
  const N1 = sub(C, mul(g, dot(C, g) / dot(g, g)));
  const N2 = mul(B, dot(C, B) / dot(B, B));
  return { O, X, Y, Z, W, A, B, C, D, I1, I2, r1, r2, K, P, Q, S, T, N1, N2 };
}

if (typeof module !== "undefined") module.exports = makeConstruction;
