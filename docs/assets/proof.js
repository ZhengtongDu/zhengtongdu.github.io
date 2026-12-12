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

  function reveal(node, delay) {
    if (reduced.matches || !node.animate) return;
    node.getAnimations().forEach(a => a.cancel());
    node.animate([
      { opacity: 0, transform: "translateY(7px)" },
      { opacity: 1, transform: "translateY(0)" }
    ], { duration: 280, easing: "ease-out", delay, fill: "backwards" });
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
      element.textContent = line + (i === lines.length - 1 ? "" : "\n");
      code.append(element);
      reveal(element, i * 44);
    }
    annotation.textContent = current === 1 ? texNote : leanNotes[Number(reversed)];
    reveal(annotation, 130);
  }

  function showStage(index, animate = true) {
    current = index;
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
    terms.forEach((term, i) => {
      if (reduced.matches || !term.animate) return;
      term.getAnimations().forEach(a => a.cancel());
      const delta = left[i] - term.getBoundingClientRect().left;
      const lift = i === 0 ? -22 : 22;
      term.animate([
        { transform: "translateX(" + delta + "px)" },
        { transform: "translate(" + delta / 2 + "px," + lift + "px)" },
        { transform: "translateX(0)" }
      ], { duration: 520, easing: "cubic-bezier(.35,0,.2,1)" });
    });
    showStage(current);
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
  swap.addEventListener("click", exchange);
  advance.addEventListener("click", () => showStage((current + 1) % 3));
  stages.hidden = false;
  swap.hidden = false;
  showStage(0, false);
})();
