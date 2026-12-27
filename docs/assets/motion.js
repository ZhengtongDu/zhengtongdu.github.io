"use strict";

// 主页和项目页共用主题与播放控制。
(() => {
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const motion = document.querySelector(".motion");
  const zh = root.lang.startsWith("zh");
  function setPaused(paused) {
    root.classList.toggle("still", paused);
    motion.setAttribute("aria-pressed", String(paused));
    motion.title = paused ? (zh ? "播放动效" : "Play motion") : (zh ? "暂停动效" : "Pause motion");
    dispatchEvent(new Event("motionchange"));
  }
  motion.addEventListener("click", () => setPaused(!root.classList.contains("still")));
  calm.addEventListener("change", e => setPaused(e.matches));
  setPaused(calm.matches);

  const theme = document.querySelector(".theme");
  theme.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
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

  // 以下交互仅用于主页。
  const name = document.querySelector("h1 .name");
  if (!name) return;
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
