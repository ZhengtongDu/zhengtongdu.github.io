# Zhengtong Du · 杜政彤

[English](https://zhengtongdu.com/) · [中文](https://zhengtongdu.com/zh/)

This is my academic homepage at Zhejiang University. GitHub Pages serves the static files in `docs/` on the `academic-homepage` branch.

## Local preview

Run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` from the repository root, then open [the local page](http://127.0.0.1:8000/).

The English and Chinese pages are in `docs/index.html` and `docs/zh/index.html`. Both share the stylesheet, scripts and fonts in `docs/assets/`. The page content, CVs and bibliography work without JavaScript.

## Particle figures

One WebGL canvas (`docs/assets/field.js`, no dependencies) covers the page. Its 15,000 particles, or 8,000 on small devices, draw a figure for each section and move to the next one as the page scrolls.

| Section | Figure |
|---|---|
| Introduction | Hopf fibration in stereographic projection. The curves are circles on a torus and any two are linked once. |
| Mathematical discovery | Square spiral starting at 41. The values of n² + n + 41 lie on one diagonal and are prime for n = 0, …, 39. At n = 40 the value is 41². |
| Formalization | ∀n ∃p, n < p. The inequality comes apart when the quantifiers are swapped. |
| Scientific computing | r^(2/3) sin(2θ/3) on an L-shaped domain, interpolated on a uniform mesh and on a mesh graded toward the corner with exponent 2.1. Linear elements need an exponent above 3/2 for the full rate in the energy norm. |
| Publications | No particles. C moves back and forth. A circle of violet light follows the pointer over IMO 2008 Problem 6 and reveals the auxiliary construction inside it (`site.js`). |
| Game AI | The particle canvas rests while two interactive SVG figures explain a tree search decision and a scoring hand. |
| Education | Two strands beside the timeline. |

To add a figure, write a function in `field.js` that fills positions, tones, opacities and sizes, then name it in the `data-figure` attribute of a stage. The pause button in the header freezes the particles, and reduced motion starts the page paused. Without JavaScript or WebGL the text and links remain. `docs/assets/motion.js` handles the theme and playback controls on every page, plus the name and benchmark dots on the homepage.

The page opens in the dark theme. The switch in the header selects the light one and the browser remembers it. `docs/assets/hopf.svg` is the still image for the link preview and for readers without JavaScript.

## AI for Math

The [interactive example](https://zhengtongdu.com/#example) presents a question about primes in natural language, LaTeX and Lean. Swapping the quantifiers changes the claim. The [Lean file](docs/assets/Primes.lean) contains a proof of the original statement and a proof of the negation of the swapped statement. Both were checked locally with Lean 4.15.0 and [Mathlib](https://github.com/leanprover-community/mathlib4/tree/9837ca9d65d9de6fad1ef4381750ca688774e608).

Run `lake env lean /path/to/Primes.lean` inside a project with this version of Mathlib. The browser displays the checked examples without sending data to a server for inference.

The example loads when expanded under “Formalization and theorem retrieval” or opened from the CV. It cycles through the question, LaTeX and Lean, then swaps the quantifiers. Hover over it or move keyboard focus into it to pause. Select the moving numbers to try another example. The circular button toggles autoplay.

## GenesisGeo

The interactive figure follows the formal construction in [Appendix A of GenesisGeo](https://arxiv.org/pdf/2509.21896v2#page=18). Point C moves on its own. It waits while you drag it or use the slider. Move the pointer over the figure to light up part of the auxiliary construction, or select **Auxiliary points** to see all of it, including the circle through O, W and C.

Run `node --test tests/geometry.test.cjs` to check the tangencies, both incircles, the common external tangents and the auxiliary points over the range of the figure.

## Game AI

[Game AI](https://zhengtongdu.com/#projects) opens in English. [游戏 AI](https://zhengtongdu.com/zh/#projects) and both Chinese project pages live under `/zh/`. The language switch keeps readers in the same project.

- [AlphaSpire](https://zhengtongdu.com/alphaspire/) · [中文](https://zhengtongdu.com/zh/alphaspire/) reports the student model’s full-run win rate. The tree search example and the paired beam search study with public weights are separate experiments.
- [AlphaBalatro](https://zhengtongdu.com/alphabalatro/) · [中文](https://zhengtongdu.com/zh/alphabalatro/) reports wins per model on the same simulated starts. Replaying each winning start in the original game checks reproducibility. Each start counts once per model.

Results are dated snapshots. Update both homepage entries and both translations of the relevant project page together when a new evaluation finishes. External leaderboards use their own rules. The pages fetch no model files or evaluation data.

The interactive figures share `docs/assets/alpha-motion.js` and `alpha-motion.css`. Use the step buttons to inspect the search or select cards to try the final hand. With reduced motion the figures open on the outcome and step instantly. The two link previews in `preview/games.html` use the same figures.

To test the local preview with Playwright for Python and Chromium installed, run `python tests/projects.py`. Use `--browser webkit`, `--browser firefox` or `--browser chrome --no-webgl` to check other configurations. Pass `--base https://zhengtongdu.com/` to test the published site.

## Typesetting

The CVs share `cv/layout.tex`. Run XeLaTeX from `cv/` with the TeX Gyre and Fandol fonts installed.

```sh
mkdir -p build
latexmk -xelatex -halt-on-error -outdir=build zhengtong-du.tex zhengtong-du-zh.tex
cp build/zhengtong-du.pdf build/zhengtong-du-zh.pdf ../docs/cv/
```

The link preview and home screen icon are rendered from `preview/card.html` at 1200 × 630 and 180 × 180 pixels. Newsreader, Source Sans 3, JetBrains Mono and a subset of STIX Two Math are hosted locally under the SIL Open Font License. The font licenses accompany the files.
