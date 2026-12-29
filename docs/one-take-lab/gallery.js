(() => {
  'use strict';

  const STORE_KEY = 'one-take-lab:language';

  const COPY = {
    en: {
      title: 'One Take Lab · Zhengtong Du',
      meta: 'Three original, interactive 3D studies of long takes. Step out of the shot, look around the set and change the shot.',
      brand: 'One Take Lab',
      home: 'Zhengtong Du’s homepage',
      language: 'Language',
      headlineLead: 'Step out of',
      headlineShot: 'the shot',
      intro: 'Three original 3D studies of long takes. Leave the camera path, look around the set, then change the shot.',
      duration: 'Running time',
      about1: 'Three leads, each with a camera operator, approach the same hall. Switch dancers mid-stride and follow another route.',
      about2: 'From one viewpoint, objects at different depths form a perfect circle. Move the camera half a metre to see it come apart.',
      about3: 'In a mirrored hall, follow one reflection back to its source. Or turn a single mirror.',
      alt1: 'Pale dancers fill a sunlit wooden hall around three leads in blue, orange and green',
      alt2: 'A geometric owl inside a ring, formed by painted pieces at different depths',
      alt3: 'A figure in a green uniform stands among bright ribbons, repeated at odd angles by mirrors',
      colophon: 'Independent geometric studies by Zhengtong Du',
      sources: 'Credits & links',
      credits: 'Credits & removal'
    },
    zh: {
      title: '一镜到底研究室 · Zhengtong Du',
      meta: '三件关于长镜头的原创互动三维习作。走出镜头，看看布景，再亲手改变这个镜头。',
      brand: '一镜到底研究室',
      home: 'Zhengtong Du 的主页',
      language: '语言',
      headlineLead: '走出',
      headlineShot: '镜头',
      intro: '三件关于长镜头的原创三维习作。离开机位路线，看看四周的布景，再亲手改变这个镜头。',
      duration: '时长',
      about1: '三位领舞各有一位摄影师跟随，奔向同一座大厅。中途换一位舞者，就能跟上另一条路线。',
      about2: '远近不同的物件，在一个视点上合成正圆。把机位移开半米，看它散开。',
      about3: '在满是镜子的大厅里，跟着一个倒影找到它的源头，或者转动其中一面镜子。',
      alt1: '阳光照进木地板大厅，浅色舞者围绕着蓝、橙、绿三位领舞',
      alt2: '圆环中的几何猫头鹰，由远近不同的彩色部件组成',
      alt3: '身穿绿色制服的人站在彩带之间，镜子从不同角度映出同一个身影',
      colophon: '由 Zhengtong Du 独立创作的几何习作',
      sources: '作者与链接',
      credits: '原作与联系删除'
    }
  };

  const all = (selector) => Array.from(document.querySelectorAll(selector));
  const isLanguage = (value) => value === 'en' || value === 'zh';

  /* 语言 */

  function readLanguage() {
    const asked = new URLSearchParams(window.location.search).get('lang');
    if (isLanguage(asked)) return asked;
    try {
      const stored = window.localStorage.getItem(STORE_KEY);
      if (isLanguage(stored)) return stored;
    } catch (error) {
      /* 存储不可用时使用英文 */
    }
    return 'en';
  }

  function rememberLanguage(language) {
    let stored = false;
    try {
      window.localStorage.setItem(STORE_KEY, language);
      stored = true;
    } catch (error) {
      /* 存储不可用时改由网址保留选择 */
    }
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('lang') || !stored) {
        url.searchParams.set('lang', language);
        window.history.replaceState(window.history.state, '', url);
      }
    } catch (error) {
      /* 网址无法改写时，当前页面仍会切换 */
    }
  }

  function withLanguage(href, language) {
    const [, path, query = '', hash = ''] = href.match(/^([^?#]*)(?:\?([^#]*))?(#.*)?$/);
    const params = new URLSearchParams(query);
    params.set('lang', language);
    return `${path}?${params}${hash}`;
  }

  function translate(language) {
    const copy = COPY[language];
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
    document.title = copy.title;
    all('[data-i18n]').forEach((node) => { node.textContent = copy[node.dataset.i18n]; });
    all('[data-i18n-alt]').forEach((node) => { node.alt = copy[node.dataset.i18nAlt]; });
    all('[data-i18n-label]').forEach((node) => { node.setAttribute('aria-label', copy[node.dataset.i18nLabel]); });
    all('[data-i18n-content]').forEach((node) => { node.content = copy[node.dataset.i18nContent]; });
    all('[data-lab-link]').forEach((link) => {
      link.setAttribute('href', withLanguage(link.getAttribute('href'), language));
    });
    all('a.home').forEach((link) => {
      link.setAttribute('href', language === 'zh' ? '/zh/#one-take-lab' : '/#one-take-lab');
    });
    all('[data-lab-language]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.labLanguage === language));
    });
    window.dispatchEvent(new CustomEvent('lab-language', { detail: language }));
  }

  /* 机位线。路径由三条场记行的实际位置生成，因此适用于每种版式 */

  const stage = document.querySelector('[data-stage]');
  const track = document.querySelector('[data-track]');
  const taken = document.querySelector('[data-taken]');
  const camera = document.querySelector('[data-camera]');
  const studies = all('[data-study]');
  const rules = studies.map((study) => study.querySelector('[data-rule]'));
  const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');

  let stops = [];
  let total = 0;
  let sideBySide = true;
  let current = -1;
  let along = 0.5;
  let position = 0;
  let target = 0;
  let ticking = 0;
  let lastTime = 0;

  function lengthOf(d) {
    track.setAttribute('d', d);
    return track.getTotalLength();
  }

  function measure() {
    const box = stage.getBoundingClientRect();
    if (!box.width || !box.height) return;

    const lines = rules.map((rule) => {
      const rect = rule.getBoundingClientRect();
      return {
        left: rect.left - box.left,
        right: rect.right - box.left,
        y: Math.round(rect.top - box.top + rect.height / 2)
      };
    });
    sideBySide = lines[1].left >= lines[0].right;

    const next = [];
    let d = `M0 ${lines[0].y}`;

    if (sideBySide) {
      lines.forEach((line, index) => {
        if (index) {
          const before = lines[index - 1];
          const reach = (line.left - before.right) * 0.62;
          d += `C${before.right + reach} ${before.y} ${line.left - reach} ${line.y} ${line.left} ${line.y}`;
        }
        const left = lengthOf(`${d}H${line.left}`);
        d += `H${line.right}`;
        next.push({ left, right: lengthOf(d) });
      });
      d += `H${box.width}`;
    } else {
      // 单列时沿左右页边蜿蜒向下
      const innerLeft = Math.min(...lines.map((line) => line.left));
      const innerRight = Math.max(...lines.map((line) => line.right));
      const edgeLeft = innerLeft / 2;
      const edgeRight = innerRight + (box.width - innerRight) / 2;
      const radius = Math.min(edgeLeft, 24);

      lines.forEach((line, index) => {
        const rightward = index % 2 === 0;
        if (index) {
          const edge = rightward ? edgeLeft : edgeRight;
          const inward = rightward ? radius : -radius;
          const before = lines[index - 1];
          d += `H${edge + inward}Q${edge} ${before.y} ${edge} ${before.y + radius}`;
          d += `V${line.y - radius}Q${edge} ${line.y} ${edge + inward} ${line.y}`;
        }
        const enter = lengthOf(`${d}H${rightward ? line.left : line.right}`);
        d += `H${rightward ? line.right : line.left}`;
        const leave = lengthOf(d);
        next.push(rightward ? { left: enter, right: leave } : { left: leave, right: enter });
      });
      d += `H${box.width}`;
    }

    const before = total;
    total = lengthOf(d);
    taken.setAttribute('d', d);
    stops = next;
    if (before) position *= total / before;
    stage.classList.add('has-path');
    aim();
    draw();
  }

  function draw() {
    if (!total) return;
    const point = track.getPointAtLength(position);
    camera.setAttribute('transform', `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})`);
    taken.setAttribute('stroke-dasharray', `${position.toFixed(2)} ${(total + 1).toFixed(2)}`);
  }

  function tick(now) {
    const elapsed = Math.min(Math.max(now - lastTime, 0), 50);
    lastTime = now;
    position += (target - position) * (1 - Math.exp(-elapsed / 190));
    if (Math.abs(target - position) < 0.3) position = target;
    draw();
    ticking = position === target ? 0 : window.requestAnimationFrame(tick);
  }

  function aim() {
    if (current < 0 || !stops.length) return;
    const stop = stops[current];
    target = stop.left + (stop.right - stop.left) * along;
    if (stillness.matches) {
      position = target;
      draw();
    } else if (!ticking && position !== target) {
      lastTime = performance.now();
      ticking = window.requestAnimationFrame(tick);
    }
  }

  function choose(index, fraction = 0.5) {
    along = fraction;
    if (index !== current) {
      current = index;
      studies.forEach((study, i) => study.classList.toggle('is-current', i === index));
    }
    aim();
  }

  function chooseByScroll() {
    if (sideBySide || studies.some((study) => study.matches(':focus-within'))) return;
    const middle = window.innerHeight / 2;
    let nearest = 0;
    let distance = Infinity;
    studies.forEach((study, index) => {
      const rect = study.getBoundingClientRect();
      const away = Math.abs((rect.top + rect.bottom) / 2 - middle);
      if (away < distance) {
        distance = away;
        nearest = index;
      }
    });
    if (nearest !== current) choose(nearest);
  }

  /* 启动 */

  translate(readLanguage());

  all('[data-lab-language]').forEach((button) => {
    button.addEventListener('click', () => {
      const language = button.dataset.labLanguage;
      rememberLanguage(language);
      translate(language);
      measure();
    });
  });

  studies.forEach((study, index) => {
    // 鼠标在画面上横移时，机位沿线同步移动
    study.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      const rect = rules[index].getBoundingClientRect();
      const fraction = (event.clientX - rect.left) / rect.width;
      choose(index, Math.min(Math.max(fraction, 0.24), 0.76));
    });
    study.addEventListener('focusin', () => choose(index));
  });

  let scrollQueued = false;
  window.addEventListener('scroll', () => {
    if (scrollQueued) return;
    scrollQueued = true;
    window.requestAnimationFrame(() => {
      scrollQueued = false;
      chooseByScroll();
    });
  }, { passive: true });

  measure();
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    studies.forEach((study) => observer.observe(study));
  } else {
    window.addEventListener('resize', measure);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  window.setTimeout(() => {
    if (current >= 0) return;
    if (sideBySide) choose(0);
    else chooseByScroll();
  }, 300);
})();
