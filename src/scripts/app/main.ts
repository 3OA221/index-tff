/**
 * The app on the root page (8.1–8.6): views in the hash, the random landing, the cube, the words
 * and their filter panels, the pop-up, the dock, opening a work in place, the events strip and Esc.
 * Runs on every `astro:page-load` (the language switch swaps the page); everything one run sets up
 * hangs on an AbortController that the next swap aborts.
 */
import { initLightbox } from '../lightbox';
import { playerListOpen } from '../player';
import { createCube, shuffle } from './cube';
import { pickLanding, randomCube, type ViewName } from './landing';
import { initStrip } from './strip';

interface Work {
  id: string;
  title: string;
  authors: string[];
  year: number;
  study: number;
  mediums: string[];
  thumb: string;
  big: string;
  preview: string | null;
}
interface AppData {
  works: Work[];
  mediums: { id: string; label: string }[];
  t: Record<string, string> & { subFilter: string[] };
}
type Word = 'text' | 'forma' | 'funkce';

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
// shortcut: the room, the index, the books and the secret room come in Stages 4 and 5; until then their hashes show the cube.
const BUILT: ViewName[] = ['cube', 'work'];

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
  ) => target.addEventListener(type, fn as EventListener, { signal });
  const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
    root.querySelector<T>(sel)!;
  const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [
    ...root.querySelectorAll<T>(sel),
  ];

  const data = JSON.parse($('[data-app]').textContent!) as AppData;
  const { t, works, mediums } = data;
  const byId = new Map(works.map((w) => [w.id, w]));
  const mediumName = (id: string) => mediums.find((m) => m.id === id)?.label ?? id;
  const names = (w: Work) => w.authors.join(', ');
  const randomOrder = shuffle(works.map((w) => w.id));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const html = document.documentElement;
  const body = document.body;

  const state = {
    view: 'cube' as ViewName,
    prevView: 'cube' as ViewName,
    work: null as string | null,
    density: 3,
    q: '',
    medium: null as string | null,
    year: null as number | null,
    study: null as number | null,
  };
  let booted = false;
  let opening = false;
  let openWord: Word | null = null;

  /* ---------- the filtered pool ---------- */
  function pool(byTitle = false): string[] {
    const q = plain(state.q.trim());
    const ids = randomOrder.filter((id) => {
      const w = byId.get(id)!;
      return (
        (!q || plain(`${w.title} ${names(w)}`).includes(q)) &&
        (!state.medium || w.mediums.includes(state.medium)) &&
        (!state.year || w.year === state.year) &&
        (!state.study || w.study === state.study)
      );
    });
    return byTitle
      ? ids.sort(
          (a, b) => collator.compare(byId.get(a)!.title, byId.get(b)!.title) || a.localeCompare(b),
        )
      : ids;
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
  function showPop(id: string, x: number, y: number, pinned: boolean): void {
    const key = id + pinned;
    if (pop.dataset.id !== key) {
      pop.innerHTML = prows(byId.get(id)!, pinned);
      pop.dataset.id = key;
    }
    pop.classList.toggle('is-pinned', pinned);
    pop.hidden = false;
    if (pinned) return;
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    pop.style.left = `${Math.max(8, x + 18 + w > innerWidth ? x - w - 14 : x + 18)}px`;
    pop.style.top = `${Math.max(8, y + 20 + h > innerHeight ? y - h - 18 : y + 20)}px`;
  }
  function hidePop(): void {
    popFor = null;
    pop.hidden = true;
    pop.classList.remove('is-pinned');
    $$('.is-hot').forEach((e) => e.classList.remove('is-hot'));
    cube.clearHover();
  }
  const unhover = () => {
    popFor = null;
    if (!pop.classList.contains('is-pinned')) hidePop();
  };
  on(pop, 'click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-open]');
    if (b) openWork(b.dataset.open!);
  });

  /* ---------- the cube ---------- */
  const live = $('[data-live]');
  const cube = createCube({
    stage,
    signal,
    reduce,
    pool: () => pool(),
    density: () => state.density,
    title: (id) => byId.get(id)!.title,
    tileSrc: (id, big) => (big ? byId.get(id)!.big : byId.get(id)!.thumb),
    isActive: () => state.view === 'cube' && !cube.isBursting(),
    open: (id) => openWork(id),
    hover: (id, x, y, lit) => {
      if (popFor !== id) {
        unhover();
        popFor = id;
        lit();
      }
      showPop(id, x, y, false);
    },
    unhover,
    pin: (id) => showPop(id, 0, 0, true),
    announce: (id) => {
      const w = byId.get(id)!;
      live.textContent = `${w.title}, ${names(w)}`;
    },
  });

  /* ---------- the words and their panels ---------- */
  const panel = $('[data-panel]');
  const wordsEl = $('[data-words]');
  function words(): void {
    const active: Record<Word, string> = {
      text: state.q.trim(),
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
      return (
        `<h3><label for="q">${esc(t.search)}</label></h3><div class="pq"><input id="q" type="search" autocomplete="off" placeholder=" " value="${esc(state.q)}"><button type="button" class="pq__x" data-clearq aria-label="${esc(t.close)}">${X_ICON}</button></div>` +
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
    // shortcut: only the cube layout (panel beside its word); the bottom row of the index and the room comes in Stage 4.
    const word = $(`[data-word="${k}"]`).parentElement!;
    const box = wordsEl.getBoundingClientRect();
    const r = word.getBoundingClientRect();
    const pw = panel.offsetWidth;
    const ph = panel.offsetHeight;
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
  function refresh(): void {
    cube.fillAll();
    renderView();
  }
  function reset(): void {
    Object.assign(state, { q: '', medium: null, year: null, study: null });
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
    // A chosen value is active; choosing it again switches it off.
    if (c.dataset.set === 'q') state.q = state.q === raw ? '' : raw;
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

  /* ---------- the dock: grid density and crop / whole ---------- */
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
    setDensity(+b.dataset.d!);
    cube.fillAll();
    cube.paint();
  });
  on($('[data-fits]'), 'click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-fit]');
    if (b) setFit(b.dataset.fit!);
  });
  /** Every return to the cube (and Cube in the cube) draws a new grid and fit. */
  function newCube(): void {
    const c = randomCube();
    setDensity(c.density);
    setFit(c.fit);
    // shortcut: c.strips is ignored until the image strips exist (Stage 4).
    cube.fillAll();
    cube.paint();
  }

  /* ---------- the words leave and come back ---------- */
  const away = (w: HTMLElement) => {
    const r = $('.word__big', w).getBoundingClientRect();
    return w.classList.contains('word--funkce')
      ? innerWidth - r.left + 40
      : -(r.left + r.width + 40);
  };
  function wordsOut(): void {
    if (reduce.matches) return;
    $$('.word', wordsEl).forEach((w) =>
      w.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translateX(${away(w)}px)`, opacity: 0 },
        ],
        {
          duration: 340,
          easing: 'cubic-bezier(.5,0,.9,.4)',
          fill: 'both',
        },
      ),
    );
  }
  function wordsIn(): void {
    $$('.word', wordsEl).forEach((w, i) => {
      w.getAnimations().forEach((a) => a.cancel());
      if (reduce.matches) return;
      w.animate(
        [
          { transform: `translateX(${away(w)}px)`, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: 760,
          delay: i * 60,
          easing: 'cubic-bezier(.2,.7,.2,1)',
          fill: 'backwards',
        },
      );
    });
  }

  /* ---------- views and the hash ---------- */
  const workView = $('[data-v="work"]');
  function renderView(): void {
    const n = pool().length;
    const overview = state.view === 'cube';
    $('[data-none]').hidden = n > 0 || !overview;
    $('[data-status]').hidden = !filtered() || !overview;
    $('[data-status-text]').textContent = fill(t.count, { n, m: works.length });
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
    initLightbox(workView);
    // Previous / next and the counter follow the titles within the current filters.
    const ids = pool(true);
    const list = ids.includes(id) ? ids : pool(true).concat(id);
    const i = list.indexOf(id);
    $('[data-count]', workView).textContent = `${i + 1} / ${list.length}`;
    $$<HTMLAnchorElement>('[data-step]', workView).forEach((a) => {
      const to = list[(i + +a.dataset.step! + list.length) % list.length]!;
      a.dataset.to = to;
      a.href = a.href.replace(/\/work\/\d+\/$/, `/work/${to}/`);
    });
  }
  function setView(v: ViewName): void {
    if (!BUILT.includes(v)) v = 'cube';
    const old = state.view;
    hidePop();
    closePanel();
    strip.close();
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
      scrollTo({ top: 0 });
    } else workView.replaceChildren();
    if (v === 'cube') cube.paint();
    renderView();
    if (booted && old === 'work' && v !== 'work') wordsIn();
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
    wordsOut();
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
    setView(state.prevView === 'work' ? 'cube' : state.prevView);
    $('[data-drag]', stage).focus({ preventScroll: true });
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
      if (playerListOpen()) document.dispatchEvent(new Event('tff:close-list'));
      else if (strip.isOpen()) strip.close();
      else if (openWord) {
        const k = openWord;
        closePanel();
        $(`[data-word="${k}"]`).focus();
      } else if (state.view === 'work') leaveWork();
      unhover();
      return;
    }
    if (
      document.querySelector('dialog[open]') ||
      (e.target as Element).closest?.('input, textarea')
    )
      return;
    if (state.view === 'work' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const a = $(`[data-step="${e.key === 'ArrowLeft' ? -1 : 1}"]`, workView);
      if (a?.dataset.to) swapWork(a.dataset.to);
    }
  });
  let resizeT = 0;
  let lastW = innerWidth;
  on(window, 'resize', () => {
    clearTimeout(resizeT);
    resizeT = window.setTimeout(() => {
      if (innerWidth === lastW) return;
      lastW = innerWidth;
      strip.render();
      unhover();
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
  }
  if (!byId.size) return;
  pressed('[data-density]', 'd', state.density);
  setFit('crop');
  cube.paint();
  cube.fillAll();
  setView(land);
  booted = true;
}
