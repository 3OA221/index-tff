/**
 * Books (8.8), ported from the prototype: a 1440 × 900 one-point-perspective room with a table,
 * three depth layers that tilt with the mouse, each book a 3D box that turns toward the cursor;
 * a click opens the book card (the cover moves from the table to the card).
 */
export interface Book {
  title: string;
  authors: string;
  year: number;
  price: number | null;
  soldOut: boolean;
  flat: boolean;
  isbn: string;
  pages: number;
  desc: string;
  credits: [string, string][];
  artmap: string;
  cover: string;
  w: number;
  h: number;
  edge: string;
}
interface Env {
  view: HTMLElement;
  scene: HTMLElement;
  card: HTMLElement;
  signal: AbortSignal;
  reduce: MediaQueryList;
  books: Book[];
  email: string;
  t: Record<string, string>;
}

const esc = (s: string | number) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!,
  );
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const X_ICON =
  '<svg class="x" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5.5 5.5l13 13M18.5 5.5l-13 13" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
/* The room and the table are two layers at different depths, so the parallax shows when the mouse moves. */
const ROOM_SVG =
  '<svg class="blayer broom" width="1440" height="900" viewBox="0 0 1440 900" aria-hidden="true">' +
  '<polygon points="221,153 1219,153 2716,-783 -1276,-783" fill="#e8e8e8"/><polygon points="221,153 221,780 -1276,1725 -1276,-783" fill="#cbcbcb"/><polygon points="1219,153 1219,780 2716,1725 2716,-783" fill="#cbcbcb"/>' +
  '<rect x="221" y="153" width="998" height="627" fill="#dcdcdc"/><polygon points="221,780 1219,780 2716,1725 -1276,1725" fill="#b4b4b4"/></svg>';
/* The table: a thick top and four square legs in the same perspective (vanishing point 720, 465); three greys, no outlines. */
const TABLE_SVG =
  '<svg class="blayer btable" width="1440" height="900" viewBox="0 0 1440 900" aria-hidden="true">' +
  '<g fill="#7e7c78"><rect x="415.9" y="633.7" width="29.0" height="176.7"/><rect x="995.1" y="633.7" width="29.0" height="176.7"/></g><g fill="#6b6965"><polygon points="340.0,698.0 356.5,687.9 356.5,921.3 340.0,942.0"/><polygon points="1100.0,698.0 1083.5,687.9 1083.5,921.3 1100.0,942.0"/><polygon points="444.9,633.7 453.6,628.4 453.6,799.4 444.9,810.3"/><polygon points="995.1,633.7 986.4,628.4 986.4,799.4 995.1,810.3"/></g><g fill="#7e7c78"><rect x="300" y="698" width="40" height="244"/><rect x="1100" y="698" width="40" height="244"/><rect x="300" y="668" width="840" height="30"/></g><g fill="#8e8c88"><polygon points="300.0,668.0 1140.0,668.0 978.6,590.0 461.4,590.0"/></g></svg>';
/* Table positions: centres 148 scene px apart around the table centre, bottoms on one line, about 90 % of the prototype's ~212 px. */
const CENTRE = 720;
const STEP = 148;
const BOTTOM = 646;
const HEIGHT = 190;
const DEPTH = 20;

/** Centre x of each book on the table, newest (first) on the left. */
const FACES = (front: string) =>
  `<span class="bf bf--front">${front}</span><span class="bf bf--back"></span><span class="bf bf--side"></span><span class="bf bf--left"></span><span class="bf bf--top"></span>`;

export const bookX = (n: number) =>
  Array.from({ length: n }, (_, i) => CENTRE + (i - (n - 1) / 2) * STEP);

export function createBooks(env: Env) {
  const { view, scene, card, signal, reduce, books, t } = env;
  const on = (el: HTMLElement, type: string, fn: (e: PointerEvent & MouseEvent) => void) =>
    el.addEventListener(type, fn as EventListener, { signal });
  const cover = (b: Book, cls = '') =>
    `<span class="cv${cls}"><img src="${esc(b.cover)}" alt="" draggable="false"></span>`;
  const tilt = { x: 0, y: 0, tx: 0, ty: 0, raf: 0 };
  let open = -1;
  let opener: HTMLElement | null = null;

  function render(): void {
    const xs = bookX(books.length);
    scene.innerHTML =
      ROOM_SVG +
      TABLE_SVG +
      '<div class="blayer bbooks">' +
      books
        .map((b, n) => {
          const w = Math.round((HEIGHT * b.w) / b.h);
          return (
            `<button type="button" class="book" data-book="${n}" style="left:${xs[n]}px;top:${BOTTOM}px;width:${w}px;height:${HEIGHT}px;--d:${DEPTH}px;--i:${n};--edge:${esc(b.edge)}" aria-label="${esc(b.title)}">` +
            `<span class="b3d">${FACES(cover(b))}</span></button>`
          );
        })
        .join('') +
      '</div>';
    fit();
  }
  function fit(): void {
    const k = Math.min(view.clientWidth / 1440, view.clientHeight / 900) || 1;
    scene.style.transform = `translate(-50%, calc(-50% - ${Math.round(100 * k)}px)) scale(${k}) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)`;
  }
  function tick(): void {
    tilt.x += (tilt.tx - tilt.x) * 0.08;
    tilt.y += (tilt.ty - tilt.y) * 0.08;
    fit();
    tilt.raf =
      Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) > 0.01
        ? requestAnimationFrame(tick)
        : 0;
  }
  const level = (el: HTMLElement) => {
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--rx', '0deg');
  };
  on(view, 'pointermove', (e) => {
    if (reduce.matches || e.pointerType !== 'mouse') return;
    const v = view.getBoundingClientRect();
    tilt.tx = ((e.clientX - v.left) / v.width - 0.5) * 8;
    tilt.ty = -((e.clientY - v.top) / v.height - 0.5) * 4;
    if (!tilt.raf) tilt.raf = requestAnimationFrame(tick);
    const bk = (e.target as Element).closest<HTMLElement>('.book');
    scene.querySelectorAll<HTMLElement>('.book').forEach((el) => {
      if (el !== bk) return level(el);
      const r = el.getBoundingClientRect();
      el.style.setProperty(
        '--ry',
        clamp(((e.clientX - r.left) / r.width - 0.5) * 34, -17, 17) + 'deg',
      );
      el.style.setProperty(
        '--rx',
        clamp(-((e.clientY - r.top) / r.height - 0.5) * 14, -7, 7) + 'deg',
      );
    });
  });
  on(view, 'pointerleave', () => {
    tilt.tx = tilt.ty = 0;
    if (!tilt.raf) tilt.raf = requestAnimationFrame(tick);
    scene.querySelectorAll<HTMLElement>('.book').forEach(level);
  });

  function cardHTML(n: number): string {
    const b = books[n]!;
    const row = (k: string, v: string | number, cls = '') =>
      `<div><dt>${esc(k)}</dt><dd${cls ? ` class="${cls}"` : ''}>${esc(v)}</dd></div>`;
    const meta = [
      b.soldOut && !b.price
        ? row(t.bkAvail!, t.bkSold!)
        : row(t.bkPrice!, b.price ? `${b.price} Kč` : '–', b.soldOut ? 'bk__old' : ''),
      row(t.bkYear!, b.year),
      row('ISBN', b.isbn),
      row(t.bkPages!, b.pages),
    ].join('');
    const link = (label: string, url: string) =>
      `<li><a class="bk__btn" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}<span aria-hidden="true">↗</span></a></li>`;
    const where = b.soldOut
      ? ''
      : link('artmap.cz', b.artmap) + link('E-mail', `mailto:${env.email}`);
    return (
      `<div class="bk__veil" data-bkclose></div><div class="bk__card" role="dialog" aria-modal="true" aria-label="${esc(b.title)}"><button type="button" class="bk__x" data-bkclose aria-label="${esc(t.close!)}">${X_ICON}</button>` +
      `<div class="bk__cover" style="aspect-ratio:${b.w} / ${b.h};--edge:${esc(b.edge)}">${cover(b, b.flat ? ' cv--flat' : '')}</div>` +
      `<div class="bk__info"><div class="bk__top"><p class="bk__kicker">${n + 1}/${books.length}</p><div class="bk__nav"><button type="button" data-bkstep="-1" aria-label="${esc(t.bkPrev!)}">←</button><button type="button" data-bkstep="1" aria-label="${esc(t.bkNext!)}">→</button></div></div>` +
      `<h2 class="bk__title">${esc(b.title)}</h2><p class="bk__auth">${esc(b.authors)}</p>` +
      `<dl class="bk__meta">${meta}</dl><p class="bk__desc">${esc(b.desc)}</p>` +
      (where
        ? `<h3 class="bk__h">${esc(t.bkWhere!)}</h3><ul class="bk__where">${where}</ul>`
        : '') +
      `<h3 class="bk__h">${esc(t.bkCredits!)}</h3><dl class="bk__credits">${b.credits.map(([k, v]) => row(k, v)).join('')}</dl>` +
      '</div></div>'
    );
  }
  function openBook(n: number): void {
    const fromEl = scene.querySelector<HTMLElement>(`[data-book="${n}"]`);
    const first = card.hidden;
    if (first) opener = fromEl;
    open = n;
    card.innerHTML = cardHTML(n);
    card.hidden = false;
    scene
      .querySelectorAll<HTMLElement>('.book')
      .forEach((e) => e.classList.toggle('is-away', +e.dataset.book! === n));
    card.querySelector<HTMLElement>('.bk__x')!.focus({ preventScroll: true });
    if (reduce.matches) return;
    const cv = card.querySelector<HTMLElement>('.bk__cover')!;
    const info = card.querySelector<HTMLElement>('.bk__info')!;
    const ease = 'cubic-bezier(.2,.7,.2,1)';
    if (first && fromEl) {
      const a = fromEl.querySelector('.cv')!.getBoundingClientRect();
      const b = cv.querySelector('.cv')!.getBoundingClientRect();
      cv.animate(
        [
          {
            transformOrigin: '0 0',
            transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`,
          },
          { transformOrigin: '0 0', transform: 'none' },
        ],
        { duration: 560, easing: ease },
      );
      card.querySelector('.bk__veil')!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
    } else
      cv.animate(
        [
          { opacity: 0, transform: 'translateX(-18px) rotateY(-14deg)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: 400,
          easing: ease,
        },
      );
    info.animate(
      [
        { opacity: 0, transform: 'translateX(22px)' },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration: 420,
        delay: first ? 200 : 60,
        easing: ease,
        fill: 'backwards',
      },
    );
  }
  function closeBook(): void {
    if (card.hidden) return;
    const back = opener;
    const done = () => {
      card.hidden = true;
      card.innerHTML = '';
      open = -1;
      scene.querySelectorAll('.book').forEach((e) => e.classList.remove('is-away'));
      back?.focus({ preventScroll: true });
    };
    if (reduce.matches) return done();
    card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 }).finished.then(done, done);
  }
  on(scene, 'click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-book]');
    if (b) openBook(+b.dataset.book!);
  });
  on(card, 'click', (e) => {
    const target = e.target as Element;
    if (target.closest('[data-bkclose]')) return closeBook();
    const st = target.closest<HTMLElement>('[data-bkstep]');
    if (st) openBook((open + +st.dataset.bkstep! + books.length) % books.length);
  });

  return { render, fit, close: closeBook, isOpen: () => !card.hidden };
}
