# Zhengtong Du · 杜政彤

[English](https://zhengtongdu.com/) · [中文](https://zhengtongdu.com/zh/)

This is my academic homepage at Zhejiang University. GitHub Pages serves the static files in `docs/` on the `academic-homepage` branch.

## Local preview

Run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` from the repository root, then open [the local page](http://127.0.0.1:8000/).

The English and Chinese pages are in `docs/index.html` and `docs/zh/index.html`. Both share the stylesheet, scripts and fonts in `docs/assets/`. The page content, CVs and bibliography work without JavaScript.

## AI for Math

The [interactive example](https://zhengtongdu.com/#example) presents a question about primes in natural language, LaTeX and Lean. Swapping the quantifiers changes the claim. The [Lean file](docs/assets/Primes.lean) contains a proof of the original statement and a proof of the negation of the swapped statement. Both were checked locally with Lean 4.15.0 and [Mathlib](https://github.com/leanprover-community/mathlib4/tree/9837ca9d65d9de6fad1ef4381750ca688774e608).

Run `lake env lean /path/to/Primes.lean` inside a project with this version of Mathlib. The browser displays the checked examples without sending data to a server for inference.

The example cycles through the question, LaTeX and Lean, then swaps the quantifiers. Hover over it or move keyboard focus into it to pause. Select the moving numbers to try another example. The circular button toggles autoplay. Touch input pauses the cycle for 12 seconds after the last interaction. Autoplay starts disabled when the device requests reduced motion.

## GenesisGeo

The interactive figure follows the formal construction in [Appendix A of GenesisGeo](https://arxiv.org/pdf/2509.21896v2#page=18). Drag point C or use the slider to vary the quadrilateral. Select **Auxiliary points** to see the circle through O, W and C.

Run `node --test tests/geometry.test.cjs` to check the tangencies, both incircles, the common external tangents and the auxiliary points over the range of the figure.

## Typesetting

The CVs share `cv/layout.tex`. Run XeLaTeX from `cv/` with the TeX Gyre and Fandol fonts installed.

```sh
mkdir -p build
latexmk -xelatex -halt-on-error -outdir=build zhengtong-du.tex zhengtong-du-zh.tex
cp build/zhengtong-du.pdf build/zhengtong-du-zh.pdf ../docs/cv/
```

The link preview and home screen icon are rendered from `preview/card.html` at 1200 × 630 and 180 × 180 pixels. Newsreader, Source Sans 3, JetBrains Mono and a subset of STIX Two Math are hosted locally under the SIL Open Font License. The font licenses accompany the files.
