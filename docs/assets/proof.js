"use strict";

(() => {
  const demo = document.getElementById("example");
  const stages = demo.querySelector(".stages");
  const choices = [...stages.querySelectorAll("button")];
  const formula = demo.querySelector(".quantifiers");
  const terms = [...formula.querySelectorAll(".all, .some")];
  const body = demo.querySelector("#expression");
  const questions = body.querySelectorAll(".question");
  const source = body.querySelector(".source");
  const code = source.querySelector("code");
  const annotation = source.querySelector(".annotation");
  const swap = demo.querySelector(".swap");
  const advance = demo.querySelector(".advance");
  const download = demo.querySelector(".lean-source");
  const playback = demo.querySelector(".playback");
  const progress = playback.querySelector(".progress");
  const sample = demo.querySelector(".sample");
  const drawOrbit = createPrimeOrbit(demo.querySelector(".orbit"));
  const chinese = document.documentElement.lang.startsWith("zh");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const actions = chinese ? ["查看 LaTeX →", "查看 Lean 4 →"] : ["Show LaTeX →", "Show Lean 4 →"];
  const texNote = chinese ? "ℕ 表示自然数集，ℙ 表示素数集。" : "ℕ denotes the natural numbers and ℙ the primes.";
  const leanNotes = chinese
    ? ["Lean 4.15 已验证原命题。", "Lean 4.15 已验证这个命题的否定。"]
    : ["Proof checked in Lean 4.15.", "The negation was proved in Lean 4.15."];
  const proofs = [
    [
      "theorem larger_prime :",
      "    ∀ n : ℕ, ∃ p : ℕ,",
      "      p.Prime ∧ n < p := by",
      "  intro n",
      "  obtain ⟨p, h, hp⟩ :=",
      "    Nat.exists_infinite_primes (n + 1)",
      "  exact ⟨p, hp, h⟩"
    ],
    [
      "theorem no_uniform_prime :",
      "    ¬ (∃ p : ℕ, p.Prime ∧",
      "       ∀ n : ℕ, n < p) := by",
      "  rintro ⟨p, _, h⟩",
      "  exact Nat.lt_irrefl p (h p)"
    ]
  ];
  let current = 0;
  let reversed = false;
  let base = 24;

  function nextPrime(n) {
    for (let p = Math.max(2, n + 1); ; p++) {
      let d = 2;
      while (d * d <= p && p % d !== 0) d++;
      if (d * d > p) return p;
    }
  }

  function updateNumbers() {
    const p = nextPrime(base);
    const n = reversed ? p : base;
    sample.querySelector(".natural").textContent = n;
    sample.querySelector(".prime").textContent = p;
    const action = chinese ? "换一组数" : "Try another number";
    sample.title = action;
    sample.setAttribute("aria-label", action + (chinese ? "，当前的 n 和 p 分别为 " : ". Current n and p are ") + n + " " + p);
    const answer = questions[Number(reversed)].lastElementChild;
    const verdict = answer.querySelector("strong");
    const small = document.createElement("span");
    const large = document.createElement("span");
    small.className = "number-n";
    large.className = "number-p";
    small.textContent = "𝑛 = " + n;
    large.textContent = "𝑝 = " + p;
    if (reversed) {
      if (chinese) answer.replaceChildren(verdict, "若 ", large, "，取 ", small, " 就是反例。");
      else answer.replaceChildren(verdict, " For ", large, ", take ", small, " as a counterexample.");
    } else {
      if (chinese) answer.replaceChildren(verdict, "当 ", small, " 时，下一个素数是 ", large, "。");
      else answer.replaceChildren(verdict, " For ", small, ", the next prime is ", large, ".");
    }
  }

  function reveal(node, delay) {
    if (reduced.matches || !node.animate) return;
    node.getAnimations().forEach(a => a.cancel());
    node.animate([
      { opacity: 0, transform: "translateY(10px)" },
      { opacity: 1, transform: "translateY(0)" }
    ], { duration: 360, easing: "cubic-bezier(.19,.8,.21,1)", delay, fill: "backwards" });
  }

  function paintSource() {
    const tex = [
      ["\\forall n \\in \\mathbb{N},\\;", "all"],
      ["\\exists p \\in \\mathbb{P},\\;", "some"]
    ];
    if (reversed) tex.reverse();
    const lines = current === 1
      ? [["\\[", ""], ...tex, ["n < p", ""], ["\\]", ""]]
      : proofs[Number(reversed)].map((line, i) => [line, i === 0 ? "declaration" : ""]);
    code.replaceChildren();
    for (const [i, [line, kind]] of lines.entries()) {
      const element = document.createElement("span");
      element.className = kind;
      for (const part of line.split(/(∀ n : ℕ|∃ p : ℕ)/u)) {
        if (part.startsWith("∀") || part.startsWith("∃")) {
          const token = document.createElement("b");
          token.textContent = part;
          token.className = part.startsWith("∀") ? "all" : "some";
          element.append(token);
        } else element.append(part);
      }
      if (i < lines.length - 1) element.append("\n");
      code.append(element);
      reveal(element, i * 68);
    }
    annotation.textContent = current === 1 ? texNote : leanNotes[Number(reversed)];
    reveal(annotation, lines.length * 68);
  }

  function showStage(index, animate = true) {
    current = index;
    elapsed = 0;
    progress.style.strokeDashoffset = "1";
    demo.dataset.stage = String(index);
    for (const [i, option] of choices.entries()) {
      option.setAttribute("aria-pressed", String(i === current));
    }
    for (const [i, question] of questions.entries()) {
      question.hidden = current !== 0 || i !== Number(reversed);
      if (!question.hidden && animate) reveal(question, 40);
    }
    source.hidden = current === 0;
    if (!source.hidden) paintSource();
    const moveFocus = document.activeElement === advance && current === 2;
    advance.hidden = current === 2;
    download.hidden = current !== 2;
    if (!advance.hidden) advance.textContent = actions[current];
    if (moveFocus) download.focus({ preventScroll: true });
  }

  // 在浏览器完成重新排版后，用交换前的两个位置作为动画起点。
  function exchange() {
    const left = terms.map(t => t.getBoundingClientRect().left);
    reversed = !reversed;
    demo.classList.toggle("reversed", reversed);
    swap.setAttribute("aria-pressed", String(reversed));
    updateNumbers();
    terms.forEach((term, i) => {
      if (reduced.matches || !term.animate) return;
      term.getAnimations().forEach(a => a.cancel());
      const delta = left[i] - term.getBoundingClientRect().left;
      const lift = term.offsetHeight * (i === 0 ? -.52 : .52);
      term.animate([
        { transform: "translateX(" + delta + "px)" },
        { transform: "translate(" + delta / 2 + "px," + lift + "px)" },
        { transform: "translateX(0)" }
      ], { duration: 520, easing: "cubic-bezier(.35,0,.2,1)" });
    });
  }

  // 使用同一个时钟驱动数字轨迹、进度环和内容切换。暂停时保留时间和当前步骤。
  const duration = [5200, 4200, 6600];
  let enabled = !reduced.matches;
  let hovered = matchMedia("(hover: hover)").matches && demo.matches(":hover");
  let focused = false;
  let touching = false;
  let touchTimer;
  let visible = false;
  let frame = null;
  let previous = 0;
  let elapsed = 0;
  let seconds = 0;

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - previous < 1000 / 50) return;
    const dt = Math.min(150, now - previous);
    previous = now;
    elapsed += dt;
    seconds += dt / 1000;
    if (elapsed >= duration[current]) {
      if (current === 2) {
        if (reversed) base = (base + 13) % 97;
        exchange();
      }
      showStage((current + 1) % choices.length);
    }
    progress.style.strokeDashoffset = String(1 - elapsed / duration[current]);
    drawOrbit(seconds);
  }

  function syncPlayback() {
    const running = enabled && visible && !document.hidden && !hovered && !focused && !touching;
    demo.dataset.auto = enabled ? "on" : "off";
    demo.dataset.playing = String(running);
    body.setAttribute("aria-live", running ? "off" : "polite");
    const label = enabled
      ? (chinese ? "暂停自动播放" : "Pause autoplay")
      : (chinese ? "开启自动播放" : "Enable autoplay");
    playback.title = label;
    playback.setAttribute("aria-label", label);
    if (running && frame === null) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!running && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
      // 自动过渡中途停下时，把文字完整显示出来。
      for (const el of [...terms, body]) {
        for (const effect of el.getAnimations({ subtree: true })) effect.finish();
      }
    }
  }

  demo.addEventListener("pointerenter", event => {
    if (event.pointerType !== "mouse") return;
    hovered = true;
    syncPlayback();
  });
  demo.addEventListener("pointerleave", event => {
    if (event.pointerType !== "mouse") return;
    hovered = false;
    syncPlayback();
  });
  demo.addEventListener("pointerdown", event => {
    focused = false;
    if (event.pointerType !== "mouse") {
      clearTimeout(touchTimer);
      touching = true;
      touchTimer = setTimeout(() => {
        touching = false;
        syncPlayback();
      }, 12000);
    }
    syncPlayback();
  });
  demo.addEventListener("focusin", event => {
    if (event.target.matches(":focus-visible")) {
      focused = true;
      syncPlayback();
    }
  });
  demo.addEventListener("keydown", () => {
    focused = true;
    syncPlayback();
  });
  demo.addEventListener("focusout", event => {
    if (!demo.contains(event.relatedTarget)) {
      focused = false;
      syncPlayback();
    }
  });
  playback.addEventListener("click", () => {
    enabled = !enabled;
    if (enabled) {
      clearTimeout(touchTimer);
      touching = false;
    }
    syncPlayback();
  });
  reduced.addEventListener("change", event => {
    enabled = !event.matches;
    syncPlayback();
  });
  document.addEventListener("visibilitychange", syncPlayback);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= .1;
    syncPlayback();
  }, { threshold: [0, .1] });
  observer.observe(demo);

  function nextSample() {
    base = (base + 13) % 97;
    updateNumbers();
    elapsed = 0;
    progress.style.strokeDashoffset = "1";
    if (current === 0) reveal(questions[Number(reversed)].lastElementChild, 0);
  }

  choices.forEach((button, index) => {
    button.addEventListener("click", () => showStage(index));
    button.addEventListener("keydown", event => {
      const keys = { ArrowLeft: (index + 2) % 3, ArrowRight: (index + 1) % 3, Home: 0, End: 2 };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      const target = keys[event.key];
      choices[target].focus();
      showStage(target);
    });
  });
  swap.addEventListener("click", () => {
    exchange();
    showStage(current);
  });
  sample.addEventListener("click", nextSample);
  advance.addEventListener("click", () => showStage((current + 1) % 3));
  demo.querySelector(".playbar").hidden = false;
  sample.hidden = false;
  swap.hidden = false;
  demo.classList.add("ready");
  updateNumbers();
  showStage(0, false);
  syncPlayback();
})();
