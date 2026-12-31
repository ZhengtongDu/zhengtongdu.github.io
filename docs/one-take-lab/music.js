import { films } from './credits.js';

// 两首专辑录音保持原速。输入文件已经按 24 fps 时间轴补入前后静音。
const timing = { wall: { frame: 229, end: 219.98 }, love: { frame: 219, end: 237.295 } };

export function installMusic(id, container, t) {
  const cue = timing[id];
  const audio = document.createElement('audio');
  audio.preload = 'none';
  audio.id = 'lab-audio';
  audio.src = './audio.mp3';
  audio.hidden = true;
  audio.preservesPitch = true;
  document.body.append(audio);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'lab-sound';
  toggle.dataset.labUi = '';
  toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/>' +
    '<path class="lab-wave" d="M16 8q4 4 0 8M19 5q7 7 0 14"/><path class="lab-cross" d="m16 9 6 6m0-6-6 6"/></svg>';
  container.prepend(toggle);
  const cueBox = document.createElement('div');
  cueBox.className = 'lab-cue';
  cueBox.dataset.labUi = '';
  const jump = document.createElement('button');
  jump.type = 'button';
  const fallback = document.createElement('a');
  fallback.href = films[id].video;
  fallback.target = '_blank';
  fallback.rel = 'noopener noreferrer';
  cueBox.append(jump, fallback);
  document.querySelector(id === 'wall' ? '#big' : '#arena').append(cueBox);
  // 操作音乐按钮时不移动三维机位。
  for (const event of ['pointerdown', 'mousedown', 'click', 'dblclick']) cueBox.addEventListener(event, e => e.stopPropagation());
  let muted = false, failed = false, denied = false, pending = null;
  let lastStatus = '', nextCheck = 0;
  let current = window.labClock?.() || {time: 0, playing: false, speed: 1};
  const handoff = cue.frame / 24 - .45;
  let transition = null;

  function status(force = false) {
    const local = window.labHasReference?.() || false;
    const show = Math.max(0, Math.ceil(cue.frame / 24 - current.time));
    const tail = current.time >= cue.end;
    const value = [local, failed, denied, muted, show, tail].join('/');
    if (!force && value === lastStatus) return;
    lastStatus = value;
    toggle.disabled = local || failed;
    toggle.setAttribute('aria-pressed', String(!muted && !local && !failed && !denied));
    toggle.title = local ? t('Using local media', '使用本地文件的声音') :
      failed ? t('Audio unavailable', '音频不可用') :
      (denied || muted) ? t('Enable music', '打开音乐') : t('Mute music', '关闭音乐');
    toggle.setAttribute('aria-label', toggle.title);
    if (!toggle.disabled) toggle.title += ' · Q';
    cueBox.hidden = local || muted || (!failed && !denied && !show && !tail);
    fallback.hidden = !failed;
    jump.hidden = failed;
    if (failed) fallback.textContent = t('Audio unavailable · Original video ↗', '音频不可用 · 观看原片 ↗');
    if (denied) jump.textContent = t('♪ Enable music', '♪ 打开音乐');
    else if (tail) jump.textContent = t('♪ Replay from music', '♪ 从音乐开头重播');
    else jump.textContent = t('♪ Music in ' + show + 's · Skip ›', '♪ ' + show + ' 秒后响起 · 跳过片头 ›');
    jump.title = denied ? toggle.title : t('Play from the start of the song', '从音乐开头播放');
  }

  function synchronize(time, playing, speed, force = false) {
    if (force || current.playing !== playing || current.speed !== speed) transition = null;
    current = { time, playing, speed };
    status();
    // 录音结束后只让动画时钟继续走。返回歌曲范围时再同步一次，不在无声片尾反复定位。
    if (time >= cue.end) {
      if (!audio.paused) audio.pause();
      nextCheck = 0;
      return;
    }
    if (failed || denied || window.labHasReference?.() || muted) {
      if (!audio.paused) audio.pause();
      return;
    }
    if (!playing && !audio.paused) audio.pause();
    if (audio.playbackRate !== speed) audio.playbackRate = speed;
    const now = performance.now();
    if (audio.readyState > 0 && (force || (!audio.seeking && now >= nextCheck))) {
      const drift = time - audio.currentTime;
      if (Math.abs(drift) > (force ? 0.025 : 0.15)) {
        transition = null;
        audio.currentTime = Math.min(time, audio.duration);
      }
      nextCheck = now + 400;
    }
    if (playing && !pending && audio.paused) {
      pending = audio.play().catch(error => {
        if (error.name === 'AbortError' && (!current.playing || current.time >= cue.end || muted || window.labHasReference?.())) return;
        if (error.name === 'NotAllowedError' || error.name === 'AbortError') denied = true;
        else failed = true;
        console.warn('Music playback interrupted', error.name);
        status();
      }).finally(() => { pending = null; });
    }
  }

  function refresh() {
    const { time, playing, speed } = window.labClock?.() || current;
    synchronize(time, playing, speed, true);
  }
  // 以浏览器当前播放的采样时间驱动画面，静音和无声片尾沿用各自的动画时钟。
  window.labMusicTime = (expected = current.time) => {
    if (failed || denied || muted || window.labHasReference?.() || audio.paused ||
        current.time >= cue.end || audio.readyState === 0) return null;
    // 在无声片头内逐渐消除动画与音频的起步时间差，音乐开始前只使用采样时钟。
    if (current.time < handoff - 2.5) return null;
    // 浏览器换速或定位时，等当前音频帧可用再前进，避免先播动画又把歌曲拖向前面。
    if (audio.seeking || audio.readyState === 1) {
      transition = null;
      return current.time < handoff ? null : current.time;
    }
    const sample = audio.currentTime;
    if (Math.abs(sample - current.time) > .65) return null;
    if (sample >= handoff || current.time >= handoff) {
      transition = null;
      return sample;
    }
    if (!transition) {
      const shift = expected - sample;
      const remaining = handoff - sample;
      if (remaining < .15 || Math.abs(shift) > remaining * .2) return sample;
      transition = { shift, remaining };
    }
    const ratio = Math.min(1, (handoff - sample) / transition.remaining);
    return sample + transition.shift * ratio * ratio * (3 - 2 * ratio);
  };
  function enable() {
    muted = false;
    denied = false;
    refresh();
  }
  audio.addEventListener('loadedmetadata', refresh);
  audio.addEventListener('playing', () => {
    if (Math.abs(current.time - audio.currentTime) > 0.4) refresh();
  });
  audio.addEventListener('error', () => {
    failed = true;
    console.error('Audio unavailable', audio.error?.message);
    status();
  });
  toggle.addEventListener('click', () => {
    if (muted || denied) return enable();
    muted = true;
    refresh();
  });
  document.addEventListener('keydown', event => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.key.toLowerCase() !== 'q') return;
    if (event.target.matches('input, select, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    toggle.click();
  });
  jump.addEventListener('click', () => {
    if (denied) return enable();
    const seek = document.getElementById('seek');
    seek.value = String(cue.frame);
    seek.dispatchEvent(new Event('input', {bubbles:true}));
    if (!window.labClock().playing) document.getElementById('play').click();
    document.getElementById('play').focus({preventScroll:true});
  });
  window.addEventListener('lab-language', () => status(true));
  window.addEventListener('pagehide', () => audio.pause());
  window.labSync = synchronize;
  refresh();
}
