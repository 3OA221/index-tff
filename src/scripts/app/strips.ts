/**
 * Image strips behind the cube (8.3.5): four rows drifting in alternate directions; the row under the
 * pointer stops; they follow a cube drag and coast with it; a click turns the cube to that work.
 * The arrangement is in arrange.ts. Still under reduced motion.
 */
import { dealRows, type Pic } from './arrange';

export interface StripsEnv {
  el: HTMLElement;
  signal: AbortSignal;
  reduce: MediaQueryList;
  pool: () => string[];
  pics: (id: string) => Pic[];
  title: (id: string) => string;
  isActive: () => boolean;
  focus: (id: string) => void;
  /** The element whose cursor shows a pointer over a picture (the cube's drag layer). */
  cursor: HTMLElement;
}
interface Row {
  track: HTMLElement;
  setW: number;
  dir: number;
  speed: number;
  k: number;
  pos: number;
}

const SPEED = [26, 34, 22, 30];
const SK = [1, 0.8, 1.25, 0.9];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function createStrips(env: StripsEnv) {
  const { el, reduce } = env;
  let on = false;
  let rows: Row[] = [];
  let vel = 0;
  let last = 0;
  let raf = 0;
  let hot = -1;
  let hotEl: HTMLElement | null = null;
  let dimT = 0;

  function render(): void {
    el.classList.toggle('is-on', on);
    document.querySelector('[data-strips]')?.setAttribute('aria-pressed', String(on));
    rows = [];
    cancelAnimationFrame(raf);
    raf = 0;
    hotEl = null;
    hot = -1;
    if (!on) {
      el.innerHTML = '';
      return;
    }
    const H = Math.round(clamp(innerHeight * 0.125, 84, 150));
    const G = 18;
    const band = el.clientWidth || innerWidth * 0.6;
    el.style.setProperty('--rh', `${H}px`);
    el.style.setProperty('--gap', `${G}px`);
    const info: { r: number; setW: number }[] = [];
    el.innerHTML = dealRows(env.pool(), env.pics)
      .map((seq, r) => {
        if (!seq.length) return '';
        const one = seq.reduce((a, x) => a + Math.round(H * x.ratio) + G, 0);
        const n = Math.max(1, Math.ceil((band + H) / one));
        const set = Array.from({ length: n }, () => seq).flat();
        const cell = (x: Pic, dup: boolean) =>
          `<button type="button" class="strips__img" tabindex="-1" data-work="${x.id}" style="width:${Math.round(H * x.ratio)}px"${dup ? ' aria-hidden="true"' : ''} aria-label="${esc(env.title(x.id))}"><img src="${x.src}" alt="" draggable="false" loading="lazy" decoding="async"></button>`;
        info.push({ r, setW: one * n });
        return `<div class="strips__row" data-row="${r}"><div class="strips__track"><div class="strips__set">${set.map((x) => cell(x, false)).join('')}</div><div class="strips__set">${set.map((x) => cell(x, true)).join('')}</div></div></div>`;
      })
      .join('');
    rows = [...el.querySelectorAll<HTMLElement>('.strips__row')].map((row, i) => ({
      track: row.firstElementChild as HTMLElement,
      setW: info[i]!.setW,
      dir: i % 2 ? -1 : 1,
      speed: SPEED[info[i]!.r]!,
      k: SK[info[i]!.r]!,
      pos: Math.random() * info[i]!.setW,
    }));
    rows.forEach((r) => (r.track.style.transform = `translate3d(${-r.pos}px,0,0)`));
    go();
  }
  function go(): void {
    if (!raf && rows.length && env.isActive()) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }
  function tick(now: number): void {
    if (env.signal.aborted) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    vel *= Math.pow(0.04, dt);
    if (Math.abs(vel) < 1) vel = 0;
    rows.forEach((r, i) => {
      const base = reduce.matches || i === hot ? 0 : r.speed * r.dir;
      r.pos = (((r.pos + (base - vel * r.k) * dt) % r.setW) + r.setW) % r.setW;
      r.track.style.transform = `translate3d(${-r.pos}px,0,0)`;
    });
    raf = on && env.isActive() ? requestAnimationFrame(tick) : 0;
  }
  /** A cube drag pushes the rows; they coast and slow down. */
  function kick(dx: number, dt: number): void {
    if (!on || dt <= 0 || reduce.matches) return;
    vel = vel * 0.5 + (dx / dt) * 1000 * 0.35 * 0.5;
    go();
  }
  const at = (x: number, y: number) =>
    document.elementsFromPoint(x, y).find((e) => e.classList.contains('strips__img')) as
      | HTMLElement
      | undefined;
  /** Hit-test through the cube layer; returns whether a picture is under the pointer. */
  function hover(x: number, y: number): boolean {
    const e = on && x >= 0 ? (at(x, y) ?? null) : null;
    if (e === hotEl) return !!e;
    hotEl?.classList.remove('is-hot');
    hotEl = e;
    hot = e ? +e.closest<HTMLElement>('.strips__row')!.dataset.row! : -1;
    e?.classList.add('is-hot');
    env.cursor.style.cursor = e ? 'pointer' : '';
    return !!e;
  }
  function click(x: number, y: number): boolean {
    const e = on ? at(x, y) : undefined;
    if (e) pick(e.dataset.work!);
    return !!e;
  }
  function pick(id: string): void {
    env.focus(id);
    el.classList.add('is-dim');
    clearTimeout(dimT);
    dimT = window.setTimeout(() => el.classList.remove('is-dim'), 2600);
  }
  // Pictures outside the cube's drag layer get the pointer directly.
  el.addEventListener(
    'click',
    (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-work]');
      if (b) pick(b.dataset.work!);
    },
    { signal: env.signal },
  );
  el.addEventListener('pointermove', (e) => hover(e.clientX, e.clientY), { signal: env.signal });
  el.addEventListener('pointerleave', () => hover(-1, -1), { signal: env.signal });
  env.signal.addEventListener('abort', () => cancelAnimationFrame(raf));

  return {
    set(v: boolean) {
      on = v;
      render();
    },
    isOn: () => on,
    render,
    go,
    kick,
    hover,
    click,
  };
}
