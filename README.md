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
| Game AI | The page canvas rests. Two canvases of their own draw a spire and a fan of cards (`game-field.js`). |
| one-take lab | A strip of film twists across the viewport. Particles draw the frames, sprocket holes and the moving subject. On narrow screens the strip loops back into view. |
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

## Interests

[Interests](https://zhengtongdu.com/#interests) and [兴趣](https://zhengtongdu.com/zh/#interests) share a navigation item for Game AI and one-take lab. Each section also has a direct link. The drawings move on their own and keep their shape under the pointer.

The three project links start a full-screen transition in `docs/assets/entrances.js`. A traveler lights a beacon, five cards turn over, or a single line follows a camera and becomes the one-take lab logo. The destination comes from the link. Skip or Escape goes there immediately. Paused motion, the system reduced-motion setting and ordinary modified clicks keep the native link behavior. The project lists and logos work without scripts.

Use `python tests/entrances.py --base http://127.0.0.1:8000/` to exercise the desktop and touch entrances, skipping and history. Use `--games-only` to avoid loading the study. The one-take lab logo in both homepages shares its paths with `LINE`, `RIG` and `BEAM` in `entrances.js`.

### Game AI

[Game AI](https://zhengtongdu.com/#projects) opens in English. [游戏 AI](https://zhengtongdu.com/zh/#projects) and both Chinese project pages live under `/zh/`. The language switch keeps readers in the same project.

Each project page is a five-page deck. Swipe, scroll sideways, drag the picture with a mouse, press the left and right arrow keys, or use the buttons below. The address keeps the current page, and so does the language switch. Without JavaScript the pages run from top to bottom.

- [AlphaSpire](https://zhengtongdu.com/alphaspire/) · [中文](https://zhengtongdu.com/zh/alphaspire/) shows a spire, a branching map, a shield that turns gold on the last of 21 simulations of one position, a tower with one window for each of 1,024 runs (205 lit), and a campfire. The win rate belongs to the student model. The moment on floor 49 comes from a separate teaching example.
- [AlphaBalatro](https://zhengtongdu.com/alphabalatro/) · [中文](https://zhengtongdu.com/zh/alphabalatro/) shows a fan of cards, a checkered board with 26 spades and 26 hearts, a hand that turns into its final score, two chips with 1,024 points each (one gold per model), and a shuffle. Replaying each winning start in the original game checks reproducibility. Each start counts once per model.

Results are dated snapshots. Update both homepage entries and both translations of the relevant project page together when a new evaluation finishes. The counts drawn by `windows` and `chips` in `game-field.js` must match the text. External leaderboards use their own rules. The pages fetch no model files or evaluation data.

`docs/assets/game-field.js` draws the particles and `docs/assets/deck.js` handles paging. To add a picture, write a function that fills positions, tones, opacities and sizes, add it to `makers`, then name it in a `data-art` attribute. Swiping moves the same particles from one picture to the next. The script uses WebGL and falls back to a 2D canvas with fewer particles. Drawing stops when the canvas is off screen or the tab is hidden. With reduced motion, or on any page reached while paused, each picture shows its finished frame. A scene with a timeline sets that frame in `settle()`. `spire.svg` and `cards.svg` stand in when scripts are off. The logos and pictures are original drawings. Colors for both themes are at the top of `docs/assets/projects.css`.

The link previews are the elements `#alphaspire` and `#alphabalatro` in `preview/games.html`, 1200 × 630 pixels each. Serve the repository root to open that file, then save the screenshots as `docs/assets/alphaspire.png` and `docs/assets/alphabalatro.png`.

To test the local preview with Playwright for Python and Chromium installed, run `python tests/projects.py`. Use `--browser webkit`, `--browser firefox` or `--browser chrome --no-webgl` to check other configurations. Pass `--base https://zhengtongdu.com/` to test the published site.

### one-take lab

The [English](https://zhengtongdu.com/#one-take-lab) and [Chinese](https://zhengtongdu.com/zh/#one-take-lab) introductions lead to [One Take Lab](https://zhengtongdu.com/one-take-lab/). The gallery and three interactive 3D studies default to English. The Chinese homepage opens the gallery in Chinese. The language buttons update the interface without restarting playback. Each study requires WebGL 2. Playback starts on request.

Activating the link starts the film transition and loads the gallery in a full-size, inert frame. The animation runs in a worker on browsers that support OffscreenCanvas. When the iris closes or the visitor skips the animation, the same frame becomes interactive. Visiting or scrolling through the homepage does not request gallery files. Opening a film loads its models and media in the top-level page. Direct links, refresh and reduced motion work independently of the transition.

| Study | Interactive controls | Geometry |
| --- | --- | --- |
| [ポカリ青ダンス 魂の叫び](https://zhengtongdu.com/one-take-lab/pocari/) | Follow a dancer, switch among three camera feeds and four synchronized tracks, edit a path | Five levels for character meshes |
| [The Writing’s on the Wall](https://zhengtongdu.com/one-take-lab/wall/) | Track four performers through 28 viewpoints, isolate a layer or change the camera path | Three levels for the set, performers and camera rigs |
| [Love](https://zhengtongdu.com/one-take-lab/love/) | Trace a reflection or move a mirror | Three levels for geometry seen directly and in mirrors |

Use W, A, S and D to explore the set in each study. A full run stops on the last frame. Play starts another run. In the school study, select a student or teacher to follow their route after the groups meet. For example, [follow a student at 29 seconds](https://zhengtongdu.com/one-take-lab/pocari/?watch=student-b1&t=29).

The studies sample lighting from a baked 3D grid. During playback, the size of each object on screen and the current frame rate guide how much geometry to draw. High quality increases the rendering resolution when paused. The two OK Go studies use projected proportions from public previews. Physical dimensions and movements between those frames are estimates.

`docs/one-take-lab/` contains the release built by the separate One Take Lab project. Run `sh build-web.sh` there and publish `rapid/one-take-lab/`. Retain earlier content-addressed resources for open tabs. The gallery shows small previews with the film links and then loads the full covers together. Each film loads its own verified player package. Only the campus player requests two additional files for the models and movement. Audio stays on this site.

The navigation worker handles only the four gallery and film documents. Slow requests can use the same public files in the GitHub repository. The loader checks the expected byte length and SHA-256 digest before reuse. When the gallery document changes, update its Git blob ID and SHA-256 integrity value in `assistLab` in `docs/assets/entrances.js`, then update both homepage script URLs. The separate One Take Lab build prints these values. Keep raw recordings, local comparison files and research exports outside the website.

Compare pauses playback and opens the corresponding YouTube video in a new tab. The credits on each card and in each player list the creators, sources and email link for removal requests. The OK Go tracks retain their album tempo and use entry points chosen for these studies. In The Writing’s on the Wall, Display → Local file allows a visitor to synchronize their own recording. The soundtrack pauses until the visitor removes that file.

With the local preview running, use `python tests/one_take.py` for Chrome or `python tests/one_take.py --browser webkit` for WebKit. Both leave the study paused. Use `--home-only` to check navigation without requesting any media. The optional `--play-muted` check uses both Chrome's audio mute and a zero-gain audio output.

## Typesetting

The CVs share `cv/layout.tex`. Run XeLaTeX from `cv/` with the TeX Gyre and Fandol fonts installed.

```sh
mkdir -p build
latexmk -xelatex -halt-on-error -outdir=build zhengtong-du.tex zhengtong-du-zh.tex
cp build/zhengtong-du.pdf build/zhengtong-du-zh.pdf ../docs/cv/
```

The link preview and home screen icon are rendered from `preview/card.html` at 1200 × 630 and 180 × 180 pixels. Newsreader, Source Sans 3, JetBrains Mono and a subset of STIX Two Math are hosted locally under the SIL Open Font License. The font licenses accompany the files.
