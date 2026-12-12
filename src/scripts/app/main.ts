/**
 * The app on the root page (8.1–8.10): views in the hash, the random landing, the cube with its
 * strips, the room, the index, the books, the secret room, the words and their filter panels, the pop-up, the dock, opening a
 * work in place, the events strip and Esc. Runs on every `astro:page-load` (the language switch
 * swaps the page); everything one run sets up hangs on an AbortController that the next swap aborts.
 */
import { initWorkMedia } from '../work-media';
import { playerListOpen } from '../player';
import { shuffle } from './arrange';
import { createBooks, type Book } from './books';
import { createCube } from './cube';
import { pickLanding, randomCube, type ViewName } from './landing';
import { createRoom, type RoomRender } from './room';
import { createSecret } from './secret';
import { initStrip } from './strip';
import { createStrips } from './strips';

interface Work {
  id: string;
  w: number;
  h: number;
  pics: [string, number][];
  title: string;
  authors: string[];
  year: number;
  study: number;
  mediums: string[];
  thumb: string;
  big: string;
  preview: string | null;
  href: string;
}
interface AppData {
  works: Work[];
  books: Book[];
  email: string;
  mediums: { id: string; label: string }[];
  t: Record<string, string> & { subFilter: string[] };
}
type Word = 'text' | 'forma' | 'funkce';
type Order = 'byTitle' | 'byName' | 'byYear';

const esc = (s: string | number) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!,
  );
const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (m, k: string) => String(v[k] ?? m));
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const collator = new Intl.Collator('cs');
const X_ICON =
  '<svg class="x" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5.5 5.5l13 13M18.5 5.5l-13 13" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
const LANDING_KEY = 'tff-landing';
/** The words sit in one row at the bottom in these views. */
const BOTTOM_ROW: ViewName[] = ['room', 'index'];

let controller: AbortController | null = null;
document.addEventListener('astro:before-swap', () => controller?.abort());
document.addEventListener('astro:page-load', () => {
  controller?.abort();
  const stage = document.querySelector<HTMLElement>('[data-stage]');
  if (!stage) return;
  controller = new AbortController();
  init(stage, controller.signal);
});

function init(stage: HTMLElement, signal: AbortSignal): void {
  const on = <K extends keyof WindowEventMap>(
    target: Document | Window | HTMLElement,
    type: K,
    fn: (e: WindowEventMap[K]) => void,
    passive = false,
  ) => target.addEventListener(type, fn as EventListener, { signal, passive });
  const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
    root.querySelector<T>(sel)!;
  const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [
    ...root.querySelectorAll<T>(sel),
  ];

  const data = JSON.parse($('[data-app]').textContent!) as AppData;
  const { t, works, mediums } = data;
  const byId = new Map(works.map((w) => [w.id, w]));
  const work = (id: string) => byId.get(id)!;
  const mediumName = (id: string) => mediums.find((m) => m.id === id)?.label ?? id;
  const names = (w: Work) => w.authors.join(', ');
  const randomOrder = shuffle(works.map((w) => w.id));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const html = document.documentElement;
  const body = document.body;
  /* Animated previews play only with hover, no reduced motion, no data saver and not on weak devices. */
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  const ANIM =
    !reduce.matches &&
    matchMedia('(hover: hover)').matches &&
    !nav.connection?.saveData &&
    !(nav.deviceMemory && nav.deviceMemory <= 2);
  const still = (id: string, big: boolean) => (big ? work(id).big : work(id).thumb);
  const moving = (id: string, big: boolean) => (ANIM && work(id).preview) || still(id, big);

  const state = {
    view: 'cube' as ViewName,
    prevView: 'cube' as ViewName,
    work: null as string | null,
    density: 3,
    q: '',
    medium: null as string | null,
    year: null as number | null,
    study: null as number | null,
    order: null as Order | null,
    /** The view the secret room was opened from; its Back and Esc return there. */
    secretFrom: 'cube' as ViewName,
  };
  let booted = false;
  let opening = false;
  let openWord: Word | null = null;

  /* ---------- the filtered pool and its orders ---------- */
  const surname = (w: Work) => w.authors[0]!.trim().split(/\s+/).at(-1)!;
  const CMP: Record<Order, (a: string, b: string) => number> = {
    byTitle: (a, b) => collator.compare(work(a).title, work(b).title) || a.localeCompare(b),
    byName: (a, b) =>
      collator.compare(surname(work(a)), surname(work(b))) ||
      collator.compare(names(work(a)), names(work(b))),
    byYear: (a, b) => work(b).year - work(a).year || CMP.byName(a, b),
  };
  const orderNow = (): Order | 'random' =>
    state.order ?? (state.view === 'index' ? 'byTitle' : 'random');
  function pool(ord: Order | 'random' = orderNow()): string[] {
    const q = plain(state.q.trim());
    const ids = randomOrder.filter((id) => {
      const w = work(id);
      return (
        (!q || plain(`${w.title} ${names(w)}`).includes(q)) &&
        (!state.medium || w.mediums.includes(state.medium)) &&
        (!state.year || w.year === state.year) &&
        (!state.study || w.study === state.study)
      );
    });
    return ord === 'random' ? ids : ids.sort(CMP[ord]);
  }
  const filtered = () => !!(state.q.trim() || state.medium || state.year || state.study);

  /* ---------- pop-up: appears at once and follows the pointer; pinned (touch) with an "open" button ---------- */
  const pop = $('[data-pop]');
  let popFor: string | null = null;
  const prows = (w: Work, pinned: boolean) => {
    const row = (cls: string, word: string, inner: string) =>
      `<div class="prow"><b class="${cls}">${word}</b><div>${inner}</div></div>`;
    return (
      row('w-t', 'text', `<div class="ptitle">${esc(w.title)}</div><div>${esc(names(w))}</div>`) +
      row('w-f', 'forma', esc(w.mediums.map(mediumName).join(', '))) +
      row('w-k', 'funkce', `${w.year} · ${esc(fill(t.study, { n: w.study }))}`) +
      (pinned
        ? `<button type="button" class="popen" data-open="${w.id}">${esc(t.open)}</button>`
        : '')
    );
  };
  /** With a picture (index): the work in its own shape, sized by area, the card attached below. */
  function popHTML(w: Work, pinned: boolean, img: boolean): string {
    if (!img) return prows(w, pinned);
    const k = Math.min(350 / w.w, 400 / w.h, Math.sqrt(105000 / (w.w * w.h)));
    return `<div class="pop__img" style="width:${Math.round(w.w * k)}px;height:${Math.round(w.h * k)}px"><img src="${moving(w.id, true)}" alt=""></div><div class="pop__card">${prows(w, false)}</div>`;
  }
  function showPop(id: string, x: number, y: number, pinned: boolean, img = false): void {
    const key = `${id}${pinned}${img}`;
    if (pop.dataset.id !== key) {
      pop.innerHTML = popHTML(work(id), pinned, img);
      pop.dataset.id = key;
    }
    pop.classList.toggle('is-pinned', pinned);
    pop.classList.toggle('pop--img', img);
    pop.hidden = false;
    if (pinned) return;
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const dx = img ? 26 : 18;
    const dy = img ? 38 : 20;
    pop.style.left = `${Math.max(8, x + dx + w > innerWidth ? x - w - 14 : x + dx)}px`;
    pop.style.top = `${Math.max(8, y + dy + h > innerHeight ? y - h - 18 : y + dy)}px`;
  }
  function hidePop(): void {
    popFor = null;
    pop.hidden = true;
    pop.classList.remove('is-pinned');
    $$('.is-hot').forEach((e) => e.classList.remove('is-hot'));
    cube.clearHover();
    room.clearHover();
  }
  const unhover = () => {
    popFor = null;
    if (!pop.classList.contains('is-pinned')) hidePop();
  };
  const hover = (id: string, x: number, y: number, lit?: () => void, img = false) => {
    if (popFor !== id) {
      unhover();
      popFor = id;
      lit?.();
    }
    showPop(id, x, y, false, img);
  };
  on(pop, 'click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-open]');
    if (b) openWork(b.dataset.open!);
  });

  /* ---------- the cube and its strips ---------- */
  const live = $('[data-live]');
  const cube = createCube({
    stage,
    signal,
    reduce,
    pool: () => pool(),
    density: () => state.density,
    title: (id) => work(id).title,
    tileSrc: (id, big) => moving(id, big),
    isActive: () => state.view === 'cube' && !cube.isBursting(),
    open: (id) => openWork(id),
    hover,
    unhover,
    pin: (id) => showPop(id, 0, 0, true),
    announce: (id) => {
      const w = work(id);
      live.textContent = `${w.title}, ${names(w)}`;
    },
    under: {
      hover: (x, y) => strips.hover(x, y),
      kick: (dx, dt) => strips.kick(dx, dt),
      click: (x, y) => strips.click(x, y),
    },
  });
  const strips = createStrips({
    el: $('[data-strips-rows]', stage),
    signal,
    reduce,
    pool: () => pool(),
    pics: (id) => work(id).pics.map(([src, ratio]) => ({ id, src, ratio })),
    title: (id) => work(id).title,
    isActive: () => state.view === 'cube',
    focus: (id) => cube.focus(id),
    cursor: $('[data-drag]', stage),
  });

  /* ---------- the room ---------- */
  const room = createRoom({
    scene: $('[data-fscene]', stage),
    field: $('[data-field]', stage),
    signal,
    reduce,
    pool: () => pool(),
    ratio: (id) => work(id).w / work(id).h,
    src: (id) => moving(id, false),
    title: (id) => work(id).title,
    open: (id) => openWork(id),
    hover,
    unhover,
  });

  /* ---------- the books and the secret room ---------- */
  const books = createBooks({
    view: $('[data-v="books"]', stage),
    scene: $('[data-bscene]', stage),
    card: $('[data-bk]'),
    signal,
    reduce,
    books: data.books,
    email: data.email,
    t,
  });
  const secret = createSecret({
    scene: $('[data-rscene]', stage),
    room: $('[data-sroom]', stage),
    label: $('[data-wall]', stage),
    signal,
    reduce,
    pool: () => pool(),
    ratio: (id) => work(id).w / work(id).h,
    src: (id) => still(id, false),
    title: (id) => work(id).title,
    wall: t.wall!,
    open: (id) => openWork(id),
    hover,
    unhover,
  });
  const leaveSecret = () => setView(state.secretFrom);
  on($('[data-secret-back]', stage), 'click', leaveSecret);
  on($('[data-v="secret"] .roomnav', stage), 'click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-turn]');
    if (b) secret.turn(+b.dataset.turn!);
  });

  /* ---------- the index: every title in one running text ---------- */
  const run = $('[data-run]', stage);
  function renderIndex(): void {
    run.innerHTML = pool()
      .map((id) => {
        const w = work(id);
        return `<span class="run__i"><a class="run__t" href="${w.href}" data-astro-reload data-id="${id}">${esc(w.title)}</a><sup>${esc(names(w))}</sup></span>`;
      })
      .join('<span class="run__plus" aria-hidden="true">+</span>');
  }
  on(run, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const b = (e.target as Element).closest<HTMLElement>('[data-id]');
    if (!b) return unhover();
    hover(b.dataset.id!, e.clientX, e.clientY, undefined, true);
  });
  on(run, 'pointerleave', unhover);
  on(run, 'click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-id]');
    // A modified click opens the real /work/NN/ page (data-astro-reload keeps the router out of it).
    if (!b || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openWork(b.dataset.id!);
  });

  /* ---------- the words and their panels ---------- */
  const panel = $('[data-panel]');
  const wordsEl = $('[data-words]');
  function words(): void {
    const order =
      state.view === 'index' && state.order && state.order !== 'byTitle' ? t[state.order]! : '';
    const active: Record<Word, string> = {
      text: state.q.trim() || order,
      forma: state.medium ? mediumName(state.medium) : '',
      funkce: [state.year ?? '', state.study ? fill(t.study, { n: state.study }) : '']
        .filter(Boolean)
        .join(' · '),
    };
    (['text', 'forma', 'funkce'] as const).forEach((k, i) => {
      const b = $(`[data-word="${k}"]`);
      $('.word__sub', b).textContent = active[k] || t.subFilter[i]!;
      b.parentElement!.classList.toggle('has-filter', !!active[k]);
      b.setAttribute('aria-expanded', String(openWord === k));
    });
  }
  function panelHTML(k: Word): string {
    const chip = (
      group: string,
      value: string | number,
      label: string | number,
      pressed: boolean,
    ) =>
      `<button type="button" data-set="${group}" data-val="${esc(value)}" aria-pressed="${pressed}">${esc(label)}</button>`;
    const uniq = (key: 'year' | 'study') =>
      [...new Set(works.map((w) => w[key]))].sort((a, b) => a - b);
    if (k === 'text') {
      const people = [...new Set(works.flatMap((w) => w.authors))].sort(collator.compare);
      const orders = (['byTitle', 'byName', 'byYear'] as const)
        .map((o) => chip('order', o, t[o]!, orderNow() === o))
        .join('');
      return (
        `<h3><label for="q">${esc(t.search)}</label></h3><div class="pq"><input id="q" type="search" autocomplete="off" placeholder=" " value="${esc(state.q)}"><button type="button" class="pq__x" data-clearq aria-label="${esc(t.close)}">${X_ICON}</button></div>` +
        (state.view === 'index'
          ? `<h3>${esc(t.order)}</h3><div class="chips">${orders}</div>`
          : '') +
        `<h3>${esc(t.name)}</h3><div class="chips">${people.map((n) => chip('q', n, n, state.q === n)).join('')}</div>`
      );
    }
    if (k === 'forma')
      return `<h3>${esc(t.medium)}</h3><div class="chips">${mediums.map((m) => chip('medium', m.id, m.label, state.medium === m.id)).join('')}</div>`;
    return (
      `<h3>${esc(t.year)}</h3><div class="chips">${uniq('year')
        .map((y) => chip('year', y, y, state.year === y))
        .join('')}</div>` +
      `<h3>${esc(t.studyYear)}</h3><div class="chips">${uniq('study')
        .map((s) => chip('study', s, fill(t.study, { n: s }), state.study === s))
        .join('')}</div>`
    );
  }
  const panelFoot = () =>
    filtered()
      ? `<p class="pfoot"><button type="button" data-reset>${esc(t.reset)}</button></p>`
      : '';
  function placePanel(k: Word): void {
    const word = $(`[data-word="${k}"]`).parentElement!;
    const box = wordsEl.getBoundingClientRect();
    const r = word.getBoundingClientRect();
    const pw = panel.offsetWidth;
    const ph = panel.offsetHeight;
    if (BOTTOM_ROW.includes(state.view)) {
      // The words sit in a row at the bottom: the panel opens upwards above its word.
      panel.style.left = `${clamp(r.left + r.width / 2 - pw / 2, 12, innerWidth - pw - 12) - box.left}px`;
      panel.style.top = `${Math.max(70, r.top - ph - 18) - box.top}px`;
      return;
    }
    const left = r.left - box.left;
    const top = r.top - box.top;
    panel.style.left = `${left < box.width / 2 ? left + r.width + 24 : left - pw - 24}px`;
    panel.style.top = `${clamp(top - 20, 76, Math.max(76, box.height - ph - 20))}px`;
  }
  function showPanel(k: Word): void {
    openWord = k;
    panel.innerHTML = panelHTML(k) + panelFoot();
    panel.hidden = false;
    placePanel(k);
    const q = panel.querySelector<HTMLInputElement>('#q');
    if (q) {
      q.focus({ preventScroll: true });
      q.setSelectionRange(q.value.length, q.value.length);
    }
    words();
  }
  function closePanel(): void {
    if (!openWord) return;
    openWord = null;
    panel.hidden = true;
    words();
  }
  /** After a filter change: the cube refills, the strips are dealt again, the view redraws. */
  function refresh(): void {
    cube.fillAll();
    if (strips.isOn()) strips.render();
    renderView();
  }
  function reset(): void {
    Object.assign(state, { q: '', medium: null, year: null, study: null, order: null });
    if (openWord) panel.innerHTML = panelHTML(openWord) + panelFoot();
    refresh();
  }
  on(wordsEl, 'click', (e) => {
    const target = e.target as Element;
    const w = target.closest<HTMLElement>('[data-word]');
    if (w) {
      const k = w.dataset.word as Word;
      return openWord === k ? closePanel() : showPanel(k);
    }
    if (target.closest('[data-reset]')) return reset();
    if (target.closest('[data-clearq]')) {
      const q = $<HTMLInputElement>('#q', panel);
      q.value = '';
      q.dispatchEvent(new Event('input', { bubbles: true }));
      q.focus();
      return;
    }
    const c = target.closest<HTMLElement>('[data-set]');
    if (!c || !openWord) return;
    const raw = c.dataset.val!;
    // A chosen value is active; choosing it again switches it off (the order falls back to the view's default).
    if (c.dataset.set === 'order') state.order = orderNow() === raw ? null : (raw as Order);
    else if (c.dataset.set === 'q') state.q = state.q === raw ? '' : raw;
    else if (c.dataset.set === 'medium') state.medium = state.medium === raw ? null : raw;
    else if (c.dataset.set === 'year') state.year = state.year === +raw ? null : +raw;
    else if (c.dataset.set === 'study') state.study = state.study === +raw ? null : +raw;
    refresh();
    panel.innerHTML = panelHTML(openWord) + panelFoot();
    panel
      .querySelector<HTMLElement>(`[data-set="${c.dataset.set}"][data-val="${CSS.escape(raw)}"]`)
      ?.focus();
  });
  on(panel, 'input', (e) => {
    const q = e.target as HTMLInputElement;
    if (q.id !== 'q') return;
    state.q = q.value;
    refresh();
    panel.querySelector('.pfoot')?.remove();
    panel.insertAdjacentHTML('beforeend', panelFoot());
  });
  on($('[data-reset]', $('[data-status]')), 'click', reset);

  /* ---------- the dock: grid density, strips, crop / whole ---------- */
  const pressed = (sel: string, key: string, val: string | number) =>
    $$(`${sel} [data-${key}]`).forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset[key] === String(val))),
    );
  function setDensity(d: number): void {
    state.density = d;
    pressed('[data-density]', 'd', d);
  }
  function setFit(fit: string): void {
    body.dataset.fit = fit;
    pressed('[data-fits]', 'fit', fit);
  }
  on($('[data-density]'), 'click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-d]');
    if (!b) return;
    unhover();
    setDensity(+b.dataset.d!);
    cube.fillAll();
    cube.paint();
  });
  on($('[data-fits]'), 'click', (e) => {
    const target = e.target as Element;
    if (target.closest('[data-strips]')) return strips.set(!strips.isOn());
    const b = target.closest<HTMLElement>('[data-fit]');
    if (b) setFit(b.dataset.fit!);
  });
  /** Every return to the cube (and Cube in the cube) draws a new grid, fit and strips. */
  function newCube(): void {
    const c = randomCube();
    setDensity(c.density);
    setFit(c.fit);
    cube.fillAll();
    cube.paint();
    strips.set(c.strips);
  }

  /* ---------- the words fly to their place when the view changes (FLIP) ---------- */
  const wordEls = () => $$('.word', wordsEl);
  const wordRects = () =>
    wordEls().map((w) => {
      const r = $('.word__big', w).getBoundingClientRect();
      return r.width ? r : null;
    });
  /** Off screen: around the cube the words leave to the sides; the bottom row drops down. */
  const away = (r: DOMRect, el: HTMLElement, side: boolean) =>
    side
      ? {
          x: el.classList.contains('word--funkce')
            ? innerWidth - r.left + 40
            : -(r.left + r.width + 40),
          y: 0,
        }
      : { x: 0, y: innerHeight - r.top + 60 };
  function wordsOut(side: boolean): void {
    if (reduce.matches) return;
    wordEls().forEach((w) => {
      const r = $('.word__big', w).getBoundingClientRect();
      if (!r.width) return;
      const o = away(r, w, side);
      w.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${o.x}px, ${o.y}px)`, opacity: 0 },
        ],
        { duration: 340, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'both' },
      );
    });
  }
  function flyWords(before: (DOMRect | null)[] | null, fromWork: boolean): void {
    wordEls().forEach((w) => w.getAnimations().forEach((a) => a.cancel()));
    if (reduce.matches || !before || state.view === 'work') return;
    const after = wordRects();
    const side = state.view === 'cube';
    wordEls().forEach((w, i) => {
      const a = before[i];
      const b = after[i];
      if (!b) return;
      if (fromWork || !a) {
        const o = away(b, w, side);
        w.animate(
          [
            { transformOrigin: '0 0', transform: `translate(${o.x}px, ${o.y}px)`, opacity: 0 },
            { transformOrigin: '0 0', transform: 'none', opacity: 1 },
          ],
          { duration: 760, delay: i * 60, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
        );
        return;
      }
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      const k = a.width / b.width;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && Math.abs(k - 1) < 0.02) return;
      w.animate(
        [
          {
            transformOrigin: '0 0',
            transform: `translate(${dx}px, ${dy}px) scale(${k})`,
            opacity: 1,
          },
          { transformOrigin: '0 0', transform: 'none', opacity: 1 },
        ],
        { duration: 820, delay: i * 70, easing: 'cubic-bezier(.65,0,.2,1)', fill: 'backwards' },
      );
    });
  }
  /** Fixed things (the words in the index) rise above the footer when it comes into view. */
  const footer = document.getElementById('footer');
  const lift = () =>
    html.style.setProperty(
      '--lift',
      `${Math.max(0, innerHeight - (footer?.getBoundingClientRect().top ?? innerHeight))}px`,
    );
  on(window, 'scroll', lift, true);

  /* ---------- views and the hash ---------- */
  const workView = $('[data-v="work"]');
  function renderView(roomKind: RoomRender = 'filter'): void {
    const n = pool().length;
    const overview = ['cube', 'room', 'index'].includes(state.view);
    $('[data-none]').hidden = n > 0 || !overview;
    $('[data-status]').hidden = !filtered() || !overview;
    $('[data-status-text]').textContent = fill(t.count, { n, m: works.length });
    if (state.view === 'index') renderIndex();
    if (state.view === 'room') room.render(roomKind);
    if (state.view === 'secret') secret.render();
    words();
  }
  function route(): void {
    const h = state.view === 'work' ? `work-${state.work}` : state.view;
    // The language links carry the view, so the other language opens the same one (the router reads the link on click).
    $$<HTMLAnchorElement>('[data-lang-link]').forEach((a) => (a.hash = h));
    try {
      history.replaceState(history.state, '', `#${h}`);
    } catch {
      // sandboxed
    }
  }
  function renderWork(): void {
    const id = state.work!;
    const tpl = document.querySelector<HTMLTemplateElement>(`template[data-work-tpl="${id}"]`);
    if (!tpl) return;
    workView.replaceChildren(tpl.content.cloneNode(true));
    initWorkMedia(workView);
    // Previous / next and the counter follow the title order (or the index order) within the filters.
    const ids = pool(state.order ?? 'byTitle');
    const list = ids.includes(id) ? ids : ids.concat(id);
    const i = list.indexOf(id);
    const pad = (n: number) => String(n).padStart(2, '0');
    $('[data-count]', workView).textContent = `${pad(i + 1)} / ${pad(list.length)}`;
    $$<HTMLAnchorElement>('[data-step]', workView).forEach((a) => {
      const to = list[(i + +a.dataset.step! + list.length) % list.length]!;
      a.dataset.to = to;
      a.href = a.href.replace(/\/work\/\d+\/$/, `/work/${to}/`);
    });
  }
  function setView(v: ViewName): void {
    const old = state.view;
    const before = booted && v !== old ? wordRects() : null;
    hidePop();
    closePanel();
    strip.close();
    books.close();
    if (v === 'secret' && old !== 'secret' && old !== 'work') {
      state.secretFrom = old;
      secret.reset();
    }
    if (v === 'cube' && booted && old !== 'cube' && old !== 'work') newCube();
    if (v === 'work' && old !== 'work') state.prevView = old;
    state.view = v;
    body.dataset.view = v;
    html.dataset.view = v;
    $$('[data-v]', stage).forEach((s) => (s.hidden = s.dataset.v !== v));
    pressed('[data-views]', 'view', v);
    if (v === 'work') {
      renderWork();
      document.dispatchEvent(new Event('tff:pause'));
    } else workView.replaceChildren();
    if (v === 'books' && old !== 'books') books.render();
    if (v !== 'cube') scrollTo({ top: 0 });
    if (v === 'cube') {
      cube.paint();
      strips.go();
    }
    lift();
    renderView(old === 'work' ? 'resize' : 'enter');
    flyWords(before, old === 'work');
    route();
  }
  on($('[data-views]'), 'click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-view]');
    if (!b || b.disabled) return;
    if (b.dataset.view === 'cube' && state.view === 'cube') newCube();
    else setView(b.dataset.view as ViewName);
  });

  /* ---------- opening a work in place ---------- */
  function openWork(id: string): void {
    if (opening || cube.isBursting() || !byId.has(id)) return;
    hidePop();
    closePanel();
    strip.close();
    const from = state.view;
    if (from === 'work') return swapWork(id);
    const go = () => {
      state.work = id;
      setView('work');
      cube.burstEnd();
      opening = false;
      body.classList.remove('opening');
      workView.querySelector<HTMLElement>('[data-wback]')?.focus({ preventScroll: true });
    };
    opening = true;
    body.classList.add('opening'); // the strip slides up while the words leave
    html.dataset.view = 'work'; // the page fades to white from the click, not after the cube has come apart
    wordsOut(from === 'cube');
    (from === 'cube'
      ? cube.burst(id)
      : new Promise((r) => setTimeout(r, reduce.matches ? 0 : 360))
    ).then(go);
  }
  function swapWork(id: string): void {
    const art = workView.querySelector<HTMLElement>('.work');
    const apply = () => {
      state.work = id;
      renderWork();
      scrollTo({ top: 0 });
      route();
    };
    if (reduce.matches || !art) return apply();
    art.classList.add('is-swap');
    setTimeout(apply, 190);
  }
  function leaveWork(): void {
    const id = state.work;
    setView(state.prevView === 'work' ? 'cube' : state.prevView);
    // Focus returns to the work in the view it was opened from, or to the cube.
    const back =
      state.view === 'cube'
        ? $('[data-drag]', stage)
        : stage.querySelector<HTMLElement>(`[data-v="${state.view}"] [data-id="${id}"]`);
    (back ?? stage).focus({ preventScroll: true });
  }
  on(workView, 'click', (e) => {
    const target = e.target as Element;
    if (target.closest('[data-wback]')) {
      e.preventDefault();
      return leaveWork();
    }
    const s = target.closest<HTMLElement>('[data-step]');
    if (s) {
      e.preventDefault();
      swapWork(s.dataset.to!);
    }
  });

  /* ---------- events strip, outside clicks, keys, resize ---------- */
  const strip = initStrip(signal, reduce);
  on(document, 'pointerdown', (e) => {
    const target = e.target as Element;
    if (openWord && !target.closest('[data-words]')) closePanel();
    if (pop.classList.contains('is-pinned') && !target.closest('[data-pop], [data-id]')) hidePop();
  });
  on(document, 'keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.querySelector('dialog[open]')) return; // the lightbox closes itself
      if (books.isOpen()) books.close();
      else if (playerListOpen()) document.dispatchEvent(new Event('tff:close-list'));
      else if (strip.isOpen()) strip.close();
      else if (openWord) {
        const k = openWord;
        closePanel();
        $(`[data-word="${k}"]`).focus();
      } else if (state.view === 'work') leaveWork();
      else if (state.view === 'secret') leaveSecret();
      unhover();
      return;
    }
    if (
      document.querySelector('dialog[open]') ||
      (e.target as Element).closest?.('input, textarea')
    )
      return;
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (books.isOpen()) return dir ? $(`[data-bkstep="${dir}"]`).click() : undefined;
    if (dir && state.view === 'work') {
      const a = $(`[data-step="${dir}"]`, workView);
      if (a?.dataset.to) swapWork(a.dataset.to);
      return;
    }
    // Typing "tff" anywhere (not in an input) opens the secret room.
    typed = (typed + e.key.toLowerCase()).slice(-3);
    if (typed === 'tff' && state.view !== 'secret') setView('secret');
  });
  let typed = '';
  let resizeT = 0;
  let lastW = innerWidth;
  let lastH = innerHeight;
  on(window, 'resize', () => {
    clearTimeout(resizeT);
    resizeT = window.setTimeout(() => {
      if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 90) return;
      lastW = innerWidth;
      lastH = innerHeight;
      strip.render();
      unhover();
      lift();
      if (state.view === 'room') room.render('resize');
      if (state.view === 'secret') secret.render();
      books.fit();
      if (strips.isOn()) strips.render();
    }, 180);
  });
  on(window, 'hashchange', () => setView(fromHash() ?? 'cube'));

  /* ---------- landing ---------- */
  function fromHash(): ViewName | null {
    const h = location.hash.slice(1);
    const m = /^work-(\d+)$/.exec(h);
    if (m && byId.has(m[1]!)) {
      state.work = m[1]!;
      return 'work';
    }
    return (['cube', 'room', 'index', 'books', 'secret'] as const).find((v) => v === h) ?? null;
  }
  let land = fromHash();
  let landStrips = false;
  if (!land) {
    let last: string | null = null;
    try {
      last = sessionStorage.getItem(LANDING_KEY);
    } catch {
      // storage blocked
    }
    const pick = pickLanding(last);
    try {
      sessionStorage.setItem(LANDING_KEY, pick.key);
    } catch {
      // storage blocked
    }
    land = pick.view;
    if (pick.density) setDensity(pick.density);
    landStrips = !!pick.strips;
  }
  if (!byId.size) return;
  pressed('[data-density]', 'd', state.density);
  setFit('crop');
  cube.paint();
  cube.fillAll();
  setView(land);
  strips.set(landStrips);
  booted = true;
}
