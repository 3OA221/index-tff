/**
 * The room (8.4, "Místnost"): every work is a slab in one plane, in its own cell of a grid chosen so
 * the cells are close to landscape with few empty places; jitter inside the cell, slow drift, a
 * slight parallax with the mouse, hover lifts the slab and dims the others; filter changes animate
 * slabs in and out.
 */
export interface RoomEnv {
  scene: HTMLElement;
  field: HTMLElement;
  signal: AbortSignal;
  reduce: MediaQueryList;
  pool: () => string[];
  ratio: (id: string) => number;
  src: (id: string) => string;
  title: (id: string) => string;
  open: (id: string) => void;
  hover: (id: string, x: number, y: number, on: () => void) => void;
  unhover: () => void;
}
export type RoomRender = 'enter' | 'filter' | 'resize';
interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  sc: number;
  k: number;
  amp: number;
  dur: number;
  dl: number;
  rot: number;
  delay: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** The same jitter for a work every time (seeded by its id). */
const seeded = (n: number) => {
  let a = (n * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export function createRoom(env: RoomEnv) {
  const { field, reduce, signal } = env;
  const slabs = new Map<string, HTMLButtonElement>();

  function layout(ids: string[], W: number, H: number): Map<string, Place> {
    const out = new Map<string, Place>();
    const n = ids.length;
    const m = clamp(W * 0.03, 16, 48);
    const top = 84;
    const bottom = innerWidth < 1100 ? 216 : 150; // the words sit in a row at the bottom (higher in narrower windows)
    const aw = W - 2 * m;
    const ah = H - top - bottom;
    let best = { r: 1, c: n, score: Infinity };
    for (let r = 1; r <= n; r++) {
      const c = Math.ceil(n / r);
      const score = Math.abs(Math.log(aw / c / (ah / r) / 1.5)) + 0.35 * (r * c - n);
      if (score < best.score) best = { r, c, score };
    }
    const { r: rows, c: cols } = best;
    const cw = aw / cols;
    const ch = ah / rows;
    ids.forEach((id, i) => {
      const ratio = env.ratio(id);
      const rnd = seeded(+id * 31 + 7);
      const row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? n - row * cols : cols;
      const w = Math.min(cw * 0.88, ch * 0.88 * ratio, 420);
      const h = w / ratio;
      const jx = (cw - w) * 0.8; // the slab stays inside its own cell, so nothing covers anything else
      const jy = (ch - h) * 0.8;
      const sc = 0.92 + rnd() * 0.14;
      out.set(id, {
        x: m + ((cols - inRow) * cw) / 2 + (i % cols) * cw + (cw - w) / 2 + (rnd() - 0.5) * jx,
        y: top + row * ch + (ch - h) / 2 + (rnd() - 0.5) * jy,
        w,
        h,
        sc,
        k: (sc - 0.85) * 1.6,
        amp: 4 + rnd() * 7,
        dur: 7 + rnd() * 6,
        dl: -rnd() * 10,
        rot: (rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 7),
        delay: rnd() * 260,
      });
    });
    return out;
  }

  function render(kind: RoomRender = 'filter'): void {
    const ids = env.pool();
    const W = env.scene.clientWidth;
    const H = env.scene.clientHeight;
    if (!W) return;
    if (kind === 'enter') {
      slabs.forEach((el) => el.remove());
      slabs.clear();
    }
    const lay = layout(ids, W, H);
    const anim = !reduce.matches && kind !== 'resize';
    slabs.forEach((el, id) => {
      // works that left the selection
      if (lay.has(id)) return;
      slabs.delete(id);
      if (!anim) return el.remove();
      el.style.pointerEvents = 'none';
      el.tabIndex = -1;
      el.animate(
        [
          { opacity: 1, scale: 1, rotate: '0deg' },
          { opacity: 0, scale: 0.55, rotate: `${Math.random() < 0.5 ? -14 : 14}deg` },
        ],
        { duration: 420, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' },
      ).finished.then(
        () => el.remove(),
        () => el.remove(),
      );
    });
    ids.forEach((id) => {
      const L = lay.get(id)!;
      let el = slabs.get(id);
      const fresh = !el;
      if (!el) {
        el = document.createElement('button');
        el.type = 'button';
        el.className = 'slab';
        el.dataset.id = id;
        el.innerHTML = `<img src="${env.src(id)}" alt="" draggable="false">`;
        el.setAttribute('aria-label', env.title(id));
        slabs.set(id, el);
        // shortcut: kept slabs are not moved in the DOM (that would cut their transitions), so after a filter change Tab order can differ from the visual order.
        field.append(el);
      } else el.getAnimations().forEach((a) => a.id === 'in' && a.cancel());
      const moved =
        !fresh &&
        (Math.abs(parseFloat(el.style.left) - L.x) > 2 ||
          Math.abs(parseFloat(el.style.top) - L.y) > 2);
      const d = `${L.delay.toFixed(0)}ms`;
      el.style.cssText =
        `left:${L.x.toFixed(1)}px;top:${L.y.toFixed(1)}px;width:${L.w.toFixed(1)}px;height:${L.h.toFixed(1)}px;--sc:${L.sc.toFixed(3)};--k:${L.k.toFixed(3)};--amp:${L.amp.toFixed(1)}px;--dur:${L.dur.toFixed(1)}s;--dl:${L.dl.toFixed(1)}s;z-index:${Math.round(L.sc * 100)};` +
        (kind === 'resize' ? 'transition:none;' : `transition-delay:${d},${d},${d},${d},0s,0s;`);
      if (!anim) return;
      if (fresh) {
        const a = el.animate(
          [
            { opacity: 0, scale: 0.72, rotate: `${-L.rot}deg` },
            { opacity: 1, scale: 1, rotate: '0deg' },
          ],
          {
            duration: 720,
            delay: kind === 'enter' ? L.delay * 1.6 : 260 + L.delay,
            easing: 'cubic-bezier(.2,.8,.2,1)',
            fill: 'backwards',
          },
        );
        a.id = 'in';
      } else if (moved) {
        el.animate(
          [{ rotate: '0deg' }, { rotate: `${L.rot}deg`, offset: 0.42 }, { rotate: '0deg' }],
          {
            duration: 980,
            delay: L.delay,
            easing: 'ease-in-out',
          },
        );
      }
    });
  }

  const opts = { signal };
  env.scene.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      if (!reduce.matches) {
        field.style.setProperty('--mx', `${((0.5 - e.clientX / innerWidth) * 70).toFixed(1)}px`);
        field.style.setProperty('--my', `${((0.5 - e.clientY / innerHeight) * 40).toFixed(1)}px`);
      }
      const b = (e.target as Element).closest<HTMLElement>('[data-id]');
      if (!b) {
        env.unhover();
        field.classList.remove('is-hover');
        return;
      }
      env.hover(b.dataset.id!, e.clientX, e.clientY, () => {
        b.classList.add('is-hot');
        field.classList.add('is-hover');
      });
    },
    opts,
  );
  env.scene.addEventListener(
    'pointerleave',
    () => {
      env.unhover();
      field.classList.remove('is-hover');
    },
    opts,
  );
  env.scene.addEventListener(
    'click',
    (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-id]');
      if (b) env.open(b.dataset.id!);
    },
    opts,
  );

  return { render, clearHover: () => field.classList.remove('is-hover') };
}
