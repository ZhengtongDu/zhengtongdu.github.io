# Zhengtong Du · 杜政彤

[English](https://zhengtongdu.github.io/) · [中文](https://zhengtongdu.github.io/zh/)

This is my academic homepage at Zhejiang University. GitHub Pages serves the static files in `docs/` on the `academic-homepage` branch.

## Local preview

Run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` from the repository root, then open [the local page](http://127.0.0.1:8000/).

The English and Chinese pages are in `docs/index.html` and `docs/zh/index.html`. Both share the stylesheet, scripts and fonts in `docs/assets/`. The page content, CVs and bibliography work without JavaScript.

## Geometry

The interactive figure follows the formal construction in [Appendix A of GenesisGeo](https://arxiv.org/pdf/2509.21896v2#page=18). Drag point C or use the slider to vary the quadrilateral. Select **Auxiliary points** to see the circle through O, W and C.

Run `node --test tests/geometry.test.cjs` to check the tangencies, both incircles, the common external tangents and the auxiliary points over the range of the figure.

## Typesetting

The CVs share `cv/layout.tex`. Run XeLaTeX from `cv/` with the TeX Gyre and Fandol fonts installed.

```sh
mkdir -p build
latexmk -xelatex -halt-on-error -outdir=build zhengtong-du.tex zhengtong-du-zh.tex
cp build/zhengtong-du.pdf build/zhengtong-du-zh.pdf ../docs/cv/
```

The link preview and home screen icon are rendered from `preview/card.html` at 1200 × 630 and 180 × 180 pixels. Newsreader and Source Sans 3 are hosted locally under the SIL Open Font License. The font licenses accompany the files.
