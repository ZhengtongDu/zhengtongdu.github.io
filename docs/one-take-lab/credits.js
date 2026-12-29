export const films = {
  pocari: {
    number: '01', title: 'ポカリ青ダンス 魂の叫び', year: 2019,
    original: 'Pocari Sweat · Otsuka Pharmaceutical',
    video: 'https://www.youtube.com/watch?v=0_7cHOdS-wg',
    rows: [
      ['Director', '导演', 'Koichi Iguchi', '井口弘一'],
      ['Choreography', '编舞', 'Tomohiko Tsujimoto', '辻本知彦'],
      ['Production', '制作', 'Dentsu · GEEK PICTURES', '电通 · GEEK PICTURES'],
      ['Music', '音乐', '汗は君のために流れる'],
      ['Composition', '作曲', 'Taro Umebayashi', '梅林太郎'],
      ['Lyrics', '作词', 'Ren Asahi', '朝日廉'],
      ['Arrangement', '编曲', 'Ryohei Sataka', '佐高陵平'],
    ],
    links: [
      ['Watch on Bilibili', '在哔哩哔哩观看', 'https://www.bilibili.com/video/BV1vb41137R5/?p=3'],
      ['GEEK PICTURES', '出品方作品页', 'https://geekpictures.co.jp/jp/works/ポカリスエット「ポカリ青ダンス-魂の叫び」篇/'],
      ['Broadcast Library', '放送图书馆', 'https://www.bpcj.or.jp/program/detail/A29491/'],
      ['Production credits', '制作名单', 'https://www.sendenkaigi.com/creative/media/brain/016493/'],
    ]
  },
  wall: {
    number: '02', title: 'The Writing’s on the Wall', year: 2014,
    original: 'OK Go', video: 'https://www.youtube.com/watch?v=m86ae_e_ptU',
    rows: [
      ['Directors', '导演', 'Aaron Duffy, Damian Kulash Jr. & Bob Partington'],
      ['Production', '制作', 'SpecialGuest · 1stAveMachine'],
      ['Music', '音乐', 'OK Go · Hungry Ghosts'],
    ],
    links: [
      ['OK Go', 'OK Go 官网', 'https://okgo.net/2014/06/17/new-video-for-the-writings-on-the-wall/index.html'],
      ['Production credits', '制作名单', 'https://www.specialguest.co/projects/writings-on-the-wall'],
    ]
  },
  love: {
    number: '03', title: 'Love', year: 2025,
    original: 'OK Go', video: 'https://www.youtube.com/watch?v=gz9BRl7DVSM',
    rows: [
      ['Directors', '导演', 'Aaron Duffy, Damian Kulash & Miguel Espada'],
      ['Production', '制作', 'SpecialGuest · SpecialGuestX · 1stAveMachine'],
      ['Music', '音乐', 'OK Go · And the Adjacent Possible'],
    ],
    links: [
      ['OK Go', 'OK Go 官网', 'https://okgo.net/'],
      ['Production credits', '制作名单', 'https://www.specialguest.co/projects/love'],
    ]
  },
};

const email = 'zhengtongdu@zju.edu.cn';
const external = (url, label) => '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + ' <span aria-hidden="true">↗</span></a>';

function section(id, t) {
  const film = films[id];
  const links = [
    external(film.video, id === 'pocari' ? t('60-second spot on YouTube', 'YouTube 60 秒版') : t('Official video on YouTube', 'YouTube 官方 MV')),
    ...film.links.map(([en, zh, url]) => external(url, t(en, zh))),
  ];
  const entries = film.rows.map(([en, zh, value, local]) =>
    '<dt>' + t(en, zh) + '</dt><dd>' + t(value, local || value) + '</dd>'
  );
  return '<section data-credit="' + id + '">' +
    '<p class="lab-credit-source">' + film.number + '　' + film.original + ' · ' + film.year + '</p>' +
    '<h3 lang="' + (id === 'pocari' ? 'ja' : 'en') + '">' + film.title + '</h3>' +
    '<dl>' + entries.join('') + '</dl><div class="lab-sources">' + links.join('') + '</div></section>';
}

export function installCredits(study, t) {
  const dialog = document.createElement('dialog');
  dialog.id = 'lab-credits';
  dialog.dataset.labUi = '';
  dialog.setAttribute('aria-labelledby', 'lab-credits-heading');
  document.body.append(dialog);
  function show(event) {
    const chosen = study || event.currentTarget.dataset.labCredits;
    const ids = chosen ? [chosen] : Object.keys(films);
    if (window.labClock?.().playing) window.labPause();
    const title = films[chosen]?.title || 'One Take Lab';
    const subject = encodeURIComponent(t('Removal request · ', '删除请求 · ') + title);
    const source = chosen ? 'https://zhengtongdu.com/one-take-lab/' + chosen + '/' : 'https://zhengtongdu.com/one-take-lab/';
    const body = encodeURIComponent(source + '\n\n' + t('Material to remove', '申请删除的内容') + '\n');
    const request = '<a class="lab-mail" href="mailto:' + email + '?subject=' + subject + '&amp;body=' + body + '">' + email + '</a>';
    dialog.innerHTML =
      '<div class="lab-credit-head"><h2 id="lab-credits-heading">' + t('Credits & removal', '作者、来源与联系删除') +
      '</h2><button type="button" autofocus aria-label="' + t('Close', '关闭') + '">×</button></div>' +
      '<div class="lab-credit-body"><div class="lab-request">' +
      '<p>' + t('If you hold the rights to any material here, email ', '如有侵权，请权利人发邮件至 ') + request +
      t(' with the title and link. I’ll remove the file and link to the original video.', '，注明片名和网页链接。我会删除相关文件，改用原片链接。') +
      (chosen === 'pocari' ? '' : t(' For OK Go, I’ll use the official YouTube videos.', 'OK Go 的作品将改用 YouTube 官方视频。')) + '</p></div>' +
      ids.map(id => section(id, t)).join('') +
      '<p class="lab-byline">' + t('Independent 3D studies by ', '独立三维研究与网页制作由 ') +
      '<a target="_top" href="' + t('/', '/zh/') + '">Zhengtong Du</a>' +
      t('. The sets and camera paths are estimates. The original films and recordings belong to their respective rights holders.', ' 完成。布景与机位为估计值。原片及录音版权归各自权利人所有。') +
      '</p></div>';
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  document.querySelectorAll('[data-lab-credits]').forEach(button => button.addEventListener('click', show));
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  window.addEventListener('keydown', e => {
    if (dialog.open || (e.target.closest?.('[data-lab-ui]') && [' ', 'Enter'].includes(e.key))) e.stopPropagation();
  }, true);
}
