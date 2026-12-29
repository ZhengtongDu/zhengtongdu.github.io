import { films, installCredits } from './credits.js';
import { installMusic } from './music.js';

const root = document.documentElement;
const study = root.dataset.study;
const film = films[study];
const t = (en, zh) => root.lang.startsWith('zh') ? zh : en;

function inspectGeometry() {
  const panel = document.getElementById(study === 'pocari' ? 'drawer' : 'panel');
  if (!panel) return;
  const row = document.createElement('div');
  row.dataset.labUi = '';
  row.className = 'lab-geometry';
  row.innerHTML = '<span></span><b></b><small></small>';
  let task;
  const digits = new Intl.NumberFormat('en-US');
  function draw() {
    const lod = window.labLOD;
    if (!lod || !lod.full) return;
    const kind = study === 'pocari' ? t('Character triangles', '人物三角面') :
      study === 'wall' ? t('Scene triangles', '场景三角面') : t('Scene primitives', '场景图元');
    const ratio = Math.round(lod.active / lod.full * 100);
    const title = t('Dynamic LOD', '动态 LOD') + ' · ' + lod.levels.length + t(' levels', ' 档');
    const numbers = digits.format(lod.active) + ' / ' + digits.format(lod.full);
    const description = kind + t(' · current / full', ' · 当前 / 最高精度');
    if (row.firstChild.textContent !== title) row.firstChild.textContent = title;
    if (row.children[1].textContent !== numbers) row.children[1].textContent = numbers;
    if (row.lastChild.textContent !== description) row.lastChild.textContent = description;
    row.style.setProperty('--used', ratio + '%');
  }
  function inspect() {
    clearInterval(task);
    const open = study === 'pocari' ? !panel.hidden : panel.open;
    if (!open) return;
    const after = panel.querySelector('#monitor, #status, #quality');
    if (!after) return;
    if (!row.isConnected) after.after(row);
    draw();
    task = setInterval(draw, 350);
  }
  const watch = new MutationObserver(inspect);
  watch.observe(panel,{ attributes: true, attributeFilter: ['hidden','open'] });
  if (study === 'wall') watch.observe(document.getElementById('body'), {childList:true});
  window.addEventListener('lab-language', inspect);
  inspect();
}

function setup() {
  const header = document.querySelector('body > header');
  header.classList.add('lab-header');
  const name = document.createElement('div');
  name.className = 'lab-name';
  name.dataset.labUi = '';
  name.innerHTML =
    '<a class="lab-brand" target="_top" href="../">' +
    '<svg class="lab-back" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4l-6 6 6 6M4 10h13"/></svg>' +
    '<svg class="lab-brand-mark" viewBox="0 0 32 32" aria-hidden="true">' +
    '<path class="lab-brand-frame" d="M4 8V4H8M24 4H28V8M28 24V28H24M8 28H4V24"/>' +
    '<path class="lab-brand-take" d="M1 20.5C11 21.5 21 19 21 13C21 10 19 8 16 8C13 8 11 10 11 13C11 19 21 21.5 31 20.5"/>' +
    '</svg></a><span class="lab-seq">' + film.number + '</span>' +
    '<h1 lang="' + (study === 'pocari' ? 'ja' : 'en') + '">' + film.title + '</h1>';
  header.prepend(name);
  const top = document.createElement('div');
  top.className = 'lab-more';
  top.dataset.labUi = '';
  top.innerHTML =
    '<button type="button" data-lab-credits aria-haspopup="dialog" aria-controls="lab-credits">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M11 11h1v5h1M12 7.5v.25"/></svg>' +
    '<span></span></button>' +
    '<div class="lab-languages" role="group"><button type="button" lang="en" data-lab-language="en">EN</button>' +
    '<button type="button" lang="zh-CN" data-lab-language="zh">中文</button></div>';
  header.append(top);
  const extras = header.querySelector('.top-tools, .end, .tools');
  extras.classList.add('lab-actions');
  const compare = document.createElement('a');
  compare.id = 'compare';
  compare.className = 'lab-compare';
  compare.dataset.labUi = '';
  compare.href = film.video;
  compare.target = '_blank';
  compare.rel = 'noopener noreferrer';
  compare.innerHTML = '<svg viewBox="0 0 24 18" aria-hidden="true"><rect x=".5" y="1" width="23" height="16" rx="4.8" fill="#e51a28"/><path d="M10 5.3 16 9l-6 3.7Z" fill="white"/></svg><span></span>';
  function pauseFilm() {
    if (window.labClock?.().playing) window.labPause();
  }
  compare.addEventListener('click', pauseFilm);
  compare.addEventListener('auxclick', event => { if (event.button === 1) pauseFilm(); });
  extras.prepend(compare);
  const home = name.querySelector('a');
  const credits = top.querySelector('[data-lab-credits]');
  const group = top.querySelector('.lab-languages');
  const buttons = group.querySelectorAll('button');
  const translate = () => {
    const locale = t('en', 'zh');
    const brand = t('One Take Lab', '一镜到底研究室');
    document.title = film.title + ' · ' + brand;
    home.href = '../?lang=' + locale;
    home.title = t('All films', '全部作品') + ' · ' + brand;
    home.setAttribute('aria-label', home.title);
    credits.title = t('Credits, sources & removal', '作者、来源与联系删除');
    credits.setAttribute('aria-label', credits.title);
    credits.querySelector('span').textContent = t('Credits', '作者与来源');
    compare.title = t('Compare on YouTube · Opens in a new tab', '在 YouTube 对照原片 · 新标签页打开');
    compare.setAttribute('aria-label', compare.title);
    compare.querySelector('span').textContent = t('Compare', '原片对照');
    group.setAttribute('aria-label', t('Language', '语言'));
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.labLanguage === locale));
  };
  for (const button of buttons) button.addEventListener('click', () => {
    const lang = button.dataset.labLanguage;
    try {
      localStorage.setItem('one-take-lab:language', lang);
    } catch (error) {
      console.warn('Language preference unavailable', error.name);
    }
    const url = new URL(location.href);
    url.searchParams.set('lang', lang);
    window.history.replaceState(history.state, '', url);
    window.dispatchEvent(new CustomEvent('lab-language', { detail: lang }));
  });
  window.addEventListener('lab-language', translate);
  translate();
  inspectGeometry();
  if (study !== 'pocari') installMusic(study, extras, t);
}

if (film) setup();
installCredits(study, t);
window.addEventListener('pagehide', () => {
  if (window.labClock?.().playing) window.labPause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && window.labClock?.().playing) window.labPause();
});
