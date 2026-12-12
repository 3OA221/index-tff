/**
 * Music player (8.10), ported from the prototype. Built once; it lives in an element the
 * ClientRouter persists, so the music keeps playing across the language switch. After each
 * navigation only the labels and texts are set again. No autoplay; paused while a work is open
 * (the app sends `tff:pause`). Tracks without an audio file are placeholders: nothing plays.
 */
type Text = string | { cs: string; en: string };
interface Track {
  title: Text;
  artist: Text;
  src: string | null;
  spotify: string | null;
  soundcloud: string | null;
  duration: number;
}
type Labels = Record<string, string>;

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;

const IC = {
  play: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>',
  pause:
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 5h2v14H6zM19 5v14L9 12z" fill="currentColor"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M16 5h2v14h-2zM5 5v14l10-7z" fill="currentColor"/></svg>',
  shuffle:
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.7 0 2.9-1.2 3.9-2.7M21 7h-3.5c-1.7 0-2.9 1.2-3.9 2.7M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  up: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  soundcloud:
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9.5 18V9.4c1-.7 2.3-1 3.5-.7 1.5.3 2.6 1.4 3.1 2.8h.5a3.2 3.2 0 010 6.5z" fill="currentColor"/><path d="M3 13.6v3.8M5.3 12.2v5.2M7.5 11v6.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  spotify:
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="currentColor"/><path d="M5.8 9.1c4.3-1.2 8.9-.9 12.8 1.3M6.6 12.5c3.5-1 7.3-.7 10.4 1.1M7.5 15.6c2.8-.8 5.6-.5 8.1.9" fill="none" stroke="var(--pl-bg)" stroke-width="1.7" stroke-linecap="round"/></svg>',
};
const ic2 = (a: string, b: string) =>
  `<span class="ic ic--a">${a}</span><span class="ic ic--b">${b}</span>`;

let el: HTMLElement | null = null;
let tracks: Track[] = [];
let labels: Record<string, Labels> = {};
const s = { i: 0, playing: false, open: false, shuffle: true, pos: 0, last: 0, shown: -1 };
let audio: HTMLAudioElement | null = null;

const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'cs');
const t = (k: string, n?: number) => (labels[lang()]?.[k] ?? k).replace('{n}', String(n ?? ''));
const tx = (v: Text) => (typeof v === 'string' ? v : v[lang()] || v.cs);
const $ = <T extends Element>(sel: string) => el!.querySelector<T>(sel)!;
const $$ = (sel: string) => [...el!.querySelectorAll<HTMLElement>(sel)];

function spLink(tr: Track, cls: string): string {
  const sc = !!tr.soundcloud;
  const lab = esc(t(sc ? 'pSoundcloud' : 'pSpotify'));
  return `<a class="sp ${cls}" href="${esc((sc ? tr.soundcloud : tr.spotify)!)}" target="_blank" rel="noopener" aria-label="${lab}" title="${lab}">${sc ? IC.soundcloud : IC.spotify}</a>`;
}

/** Built from scratch on the first load and after a language switch; otherwise only classes and text change. */
function render(): void {
  const sp = (tr: Track, cls = '') =>
    tr.spotify || tr.soundcloud ? spLink(tr, cls) : '<span></span>';
  const rows = tracks
    .map(
      (tr, i) =>
        `<div class="pl__row" data-row="${i}"><button type="button" class="pl__pick" data-pick="${i}"><i class="pl__num"><em>${String(i + 1).padStart(2, '0')}</em><s class="eq"><u></u><u></u><u></u></s></i><span><b>${esc(tx(tr.title))}</b><small>${esc(tx(tr.artist))}</small></span><i>${mmss(tr.duration)}</i></button>${sp(tr)}</div>`,
    )
    .join('');
  const tg = (cls: string) =>
    `<button type="button" class="${cls}" data-pc="toggle">${ic2(IC.play, IC.pause)}</button>`;
  const data = el!.querySelector('[data-player-data]')!;
  el!.innerHTML =
    `<div class="pl__wrap"><div class="pl__inner" id="plList"><div class="pl__head"><b>${esc(t('pTitle'))}</b><span>${esc(t('pTracks', tracks.length))}</span></div>${rows}` +
    `<div class="pl__ctl"><button type="button" data-pc="prev" aria-label="${esc(t('pPrev'))}">${IC.prev}</button>${tg('')}<button type="button" data-pc="next" aria-label="${esc(t('pNext'))}">${IC.next}</button><button type="button" data-pc="shuffle" aria-label="${esc(t('pShuffle'))}">${IC.shuffle}</button></div></div></div>` +
    `<div class="pl__bar">${tg('pl__play')}<span class="pl__now"><b></b><span></span></span><span class="pl__sp"></span><button type="button" class="pl__more" data-pc="list" aria-controls="plList">${ic2(IC.up, IC.down)}</button><div class="pl__prog"><i></i></div></div>`;
  el!.append(data);
  el!.setAttribute('aria-label', t('pTitle'));
  update(true);
}

function update(rebuild = false): void {
  const c = tracks[s.i]!;
  el!.classList.toggle('is-playing', s.playing);
  el!.classList.toggle('is-open', s.open);
  $$('[data-pc="toggle"]').forEach((b) =>
    b.setAttribute('aria-label', t(s.playing ? 'pPause' : 'pPlay')),
  );
  const more = $('[data-pc="list"]');
  more.setAttribute('aria-expanded', String(s.open));
  more.setAttribute('aria-label', t(s.open ? 'pClose' : 'pOpen'));
  $('[data-pc="shuffle"]').setAttribute('aria-pressed', String(s.shuffle));
  $$('.pl__row').forEach((r, i) => r.classList.toggle('is-on', i === s.i));
  const now = $<HTMLElement>('.pl__now');
  const nb = now.querySelector('b')!;
  const title = tx(c.title);
  if (nb.textContent !== title || rebuild) {
    nb.textContent = title;
    now.querySelector('span')!.textContent = tx(c.artist);
    $('.pl__sp').outerHTML =
      c.spotify || c.soundcloud ? spLink(c, 'pl__sp') : '<span class="pl__sp"></span>';
    if (!rebuild && !reduce.matches) {
      now.classList.remove('is-new');
      void now.offsetWidth;
      now.classList.add('is-new');
    }
  }
  progress();
}

function progress(): void {
  const bar = el!.querySelector<HTMLElement>('.pl__prog i');
  const d = tracks[s.i]?.duration;
  if (!bar) return;
  const p = d ? Math.min(1, s.pos / d) : 0;
  if (Math.abs(p - s.shown) > 0.0015 || p === 0) {
    bar.style.transform = `scaleX(${p})`;
    s.shown = p;
  }
}

function load(): void {
  audio?.pause();
  audio = null;
  s.pos = 0;
  const tr = tracks[s.i];
  if (tr?.src) {
    audio = new Audio(tr.src);
    audio.addEventListener('ended', () => next(1));
    audio.addEventListener('loadedmetadata', () => {
      if (audio) tr.duration = audio.duration;
    });
  }
}

function tick(now: number): void {
  if (!s.playing) return;
  s.pos = audio ? audio.currentTime : s.pos + (now - s.last) / 1000;
  s.last = now;
  const tr = tracks[s.i];
  if (!audio && tr && s.pos >= tr.duration) return next(1);
  progress();
  requestAnimationFrame(tick);
}

function play(): void {
  s.playing = true;
  s.last = performance.now();
  audio?.play().catch(() => {
    s.playing = false;
    update();
  });
  requestAnimationFrame(tick);
  update();
}
function pause(): void {
  if (!s.playing && !s.open) return;
  s.playing = false;
  audio?.pause();
  s.open = false;
  update();
}
function next(dir: number): void {
  const n = tracks.length;
  const was = s.playing || dir === 1;
  s.i =
    s.shuffle && n > 1 ? (s.i + 1 + Math.floor(Math.random() * (n - 1))) % n : (s.i + dir + n) % n;
  load();
  if (was) play();
  else update();
}

function init(root: HTMLElement): void {
  el = root;
  const data = JSON.parse(root.querySelector('[data-player-data]')!.textContent!) as {
    labels: Record<string, Labels>;
    tracks: Track[];
  };
  ({ labels, tracks } = data);
  s.i = Math.floor(Math.random() * tracks.length);
  load();
  render();
  root.hidden = false;
  root.addEventListener('click', (e) => {
    const target = e.target as Element;
    const pick = target.closest<HTMLElement>('[data-pick]');
    if (pick) {
      s.i = Number(pick.dataset.pick);
      load();
      return play();
    }
    const k = target.closest<HTMLElement>('[data-pc]')?.dataset.pc;
    if (k === 'toggle') {
      if (s.playing) {
        s.playing = false;
        audio?.pause();
        update();
      } else play();
    } else if (k === 'next') next(1);
    else if (k === 'prev') next(-1);
    else if (k === 'shuffle') {
      s.shuffle = !s.shuffle;
      update();
    } else if (k === 'list') {
      s.open = !s.open;
      update();
    }
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (s.open && !el!.contains(e.target as Node)) {
        s.open = false;
        update();
      }
    },
    true,
  );
  document.addEventListener('tff:pause', pause);
  document.addEventListener('tff:close-list', () => {
    s.open = false;
    update();
  });
}

/** Whether the list is open (for the Escape order). */
export const playerListOpen = () => s.open;

document.addEventListener('astro:page-load', () => {
  const root = document.querySelector<HTMLElement>('[data-player]');
  if (!root) return;
  if (root !== el) init(root);
  else if (root.dataset.lang !== lang()) render();
  root.dataset.lang = lang();
});
