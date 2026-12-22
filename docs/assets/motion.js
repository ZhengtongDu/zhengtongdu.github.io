"use strict";

// Theme switch, the name that reacts to the pointer, the benchmark dots and the current nav link.
(() => {
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");

  const theme = document.querySelector(".theme");
  theme.addEventListener("click", () => {
    const next = (root.dataset.theme || (dark.matches ? "dark" : "light")) === "dark" ? "light" : "dark";
    const apply = () => {
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch { /* storage may be blocked */ }
      dispatchEvent(new Event("themechange"));
    };
    if (!document.startViewTransition || calm.matches) return apply();
    const { left, top, width, height } = theme.getBoundingClientRect();
    const x = left + width / 2, y = top + height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(apply).ready.then(() => {
      root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(.3,0,.2,1)", pseudoElement: "::view-transition-new(root)" });
    }).catch(() => {});
  });

  // Letters grow heavier as the pointer comes near.
  const name = document.querySelector("h1 .name");
  const text = name.textContent;
  name.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  label.className = "sr-only";
  label.textContent = text;
  name.before(label);
  name.replaceChildren(...text.split(" ").flatMap((word, i) => {
    const w = document.createElement("span");
    w.className = "word";
    w.append(...[...word].map(ch => {
      const s = document.createElement("span");
      s.textContent = ch;
      return s;
    }));
    return i ? [" ", w] : [w];
  }));
  const letters = [...name.querySelectorAll(".word > span")];
  letters.forEach((s, i) => s.style.setProperty("--i", i));
  if (matchMedia("(hover: hover)").matches && !calm.matches) {
    let queued = false, px = 0, py = 0;
    document.querySelector(".hero").addEventListener("pointermove", e => {
      px = e.clientX; py = e.clientY;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const centres = letters.map(s => {
          const r = s.getBoundingClientRect();
          return Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py);
        });
        letters.forEach((s, i) => s.style.setProperty("--near", Math.exp(-((centres[i] / 110) ** 2)).toFixed(3)));
      });
    });
    document.querySelector(".hero").addEventListener("pointerleave", () => {
      for (const s of letters) s.style.setProperty("--near", 0);
    });
  }

  const seen = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("seen"); seen.unobserve(e.target); }
  }, { threshold: .4 });
  for (const score of document.querySelectorAll(".score")) {
    const [solved, total] = score.dataset.score.split("/").map(Number);
    const dots = document.createElement("span");
    dots.className = "dots";
    dots.setAttribute("aria-hidden", "true");
    for (let i = 0; i < total; i++) {
      const dot = document.createElement("i");
      if (i < solved) dot.className = "on";
      dot.style.setProperty("--d", (900 * i / total).toFixed(0) + "ms");
      dots.append(dot);
    }
    score.append(dots);
    seen.observe(score);
  }

  const links = [...document.querySelectorAll(".mast nav a")];
  const spy = new IntersectionObserver(entries => {
    for (const e of entries) {
      const link = links.find(a => a.hash === "#" + e.target.id);
      if (e.isIntersecting) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  }, { rootMargin: "-45% 0px -50%" });
  for (const a of links) spy.observe(document.querySelector(a.hash));
})();
