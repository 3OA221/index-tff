/**
 * The cube (8.3, 1–4), ported from the prototype: a CSS 3D cube whose faces are grids of works,
 * turned with a quaternion trackball (drag, inertia, arrow keys 30°), pictures kept upright, a slight
 * sway, hidden faces refilled, every work at most once among the faces in view, and the burst when
 * a work opens.
 */
import { shuffle } from './arrange';
import { matrix, mv, qa, qm, qn, slerp, type Mat, type Quat, type Vec } from './quat';

export interface CubeEnv {
  stage: HTMLElement;
  signal: AbortSignal;
  reduce: MediaQueryList;
  /** Filtered work ids in the app's random order. */
  pool: () => string[];
  density: () => number;
  title: (id: string) => string;
  tileSrc: (id: string, big: boolean) => string;
  isActive: () => boolean;
  open: (id: string) => void;
  hover: (id: string, x: number, y: number, on: () => void) => void;
  unhover: () => void;
  pin: (id: string) => void;
  announce: (id: string) => void;
  /** The image strips behind the cube: pointer events reach them through the cube layer. */
  under: {
    hover: (x: number, y: number) => boolean;
    kick: (dx: number, dt: number) => void;
    click: (x: number, y: number) => boolean;
  };
}

interface Face {
  n: Vec;
  up: Vec;
  el: HTMLElement;
  sheet: HTMLElement;
  shade: HTMLElement;
  ids: (string | null)[];
  vis: boolean;
}

/** CSS transform, normal and the direction of "up" on each face (front, right, back, left, top, bottom). */
const FACES: [string, Vec, Vec][] = [
  ['', [0, 0, 1], [0, -1, 0]],
  ['rotateY(90deg)', [1, 0, 0], [0, -1, 0]],
  ['rotateY(180deg)', [0, 0, -1], [0, -1, 0]],
  ['rotateY(-90deg)', [-1, 0, 0], [0, -1, 0]],
  ['rotateX(90deg)', [0, -1, 0], [0, 0, -1]],
  ['rotateX(-90deg)', [0, 1, 0], [0, 0, 1]],
];
/** A face counts as visible as soon as it turns towards the viewer. */
const SEEN = 0.02;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const easeOut = (k: number) => 1 - (1 - k) ** 3;

export function createCube(env: CubeEnv) {
  const { signal, reduce } = env;
  const cubeEl = env.stage.querySelector<HTMLElement>('[data-cube]')!;
  const drag = env.stage.querySelector<HTMLElement>('[data-drag]')!;
  let q: Quat = qm(qa(1, 0, 0, -24), qa(0, 1, 0, -34)); // where the cube is, and where it stays
  let qv: Quat = q; // what is drawn: the same plus a small sway
  let anim = 0;
  let spin = 0;
  let queue: string[] = [];
  let bursting = false;

  const faces: Face[] = FACES.map(([tf, n, up]) => {
    const el = document.createElement('div');
    el.className = 'side';
    el.style.transform = `${tf} translateZ(calc(var(--s) / 2))`;
    el.innerHTML = '<div class="sheet"></div><div class="shade"></div>';
    cubeEl.append(el);
    return {
      n,
      up,
      el,
      sheet: el.firstElementChild as HTMLElement,
      shade: el.lastElementChild as HTMLElement,
      ids: [],
      vis: false,
    };
  });
  const z = (f: Face) => mv(matrix(qv), f.n)[2];
  const front = () => faces.slice().sort((a, b) => z(b) - z(a))[0]!;

  /* Every work appears on at most one visible face. Hidden faces are prepared in advance; when one
     turns into view it is checked again against the faces in view. With fewer works than tiles,
     the rest are crossed out instead of repeating a work. */
  const seenIds = (except: Face) =>
    new Set(
      faces
        .filter((f) => f !== except && f.vis)
        .flatMap((f) => f.ids.filter((x): x is string => !!x)),
    );
  function nextWorks(p: string[], taken: Set<string>, n: number): string[] {
    queue = queue.filter((id) => p.includes(id));
    const out: string[] = [];
    for (let pass = 0; pass < 2 && out.length < n; pass++) {
      for (let i = 0; i < queue.length && out.length < n;) {
        if (taken.has(queue[i]!) || out.includes(queue[i]!)) i++;
        else out.push(...queue.splice(i, 1));
      }
      if (out.length < n)
        queue = queue.concat(shuffle(p.filter((id) => !queue.includes(id) && !out.includes(id))));
    }
    return out;
  }
  // Three faces are in view at once.
  const capacity = (p: string[]) => Math.min(env.density() ** 2, Math.ceil(p.length / 3));
  function compose(face: Face): void {
    const S = env.density() ** 2;
    const p = env.pool();
    const picks = nextWorks(p, seenIds(face), capacity(p));
    const slots = shuffle([...Array(S).keys()]);
    face.ids = Array<string | null>(S).fill(null);
    picks.forEach((id, i) => {
      face.ids[slots[i]!] = id;
    });
    renderFace(face);
  }
  function reveal(face: Face): void {
    const taken = seenIds(face);
    const p = env.pool();
    const S = env.density() ** 2;
    const was = face.ids.join();
    face.ids = Array.from({ length: S }, (_, i) => {
      const id = face.ids[i];
      return id && !taken.has(id) && p.includes(id) ? id : null;
    });
    const have = face.ids.filter((x): x is string => !!x);
    const need = capacity(p) - have.length;
    if (need > 0) {
      const repl = nextWorks(p, new Set([...taken, ...have]), need);
      const slots = shuffle(face.ids.map((id, i) => (id ? -1 : i)).filter((i) => i >= 0));
      repl.forEach((id, k) => {
        face.ids[slots[k]!] = id;
      });
    }
    if (face.ids.join() !== was) renderFace(face);
  }
  function renderFace(face: Face): void {
    const d = env.density();
    face.sheet.style.setProperty('--d', String(d));
    face.sheet.innerHTML = face.ids
      .map((id) =>
        id
          ? `<button type="button" class="tile" tabindex="-1" data-id="${id}" aria-label="${esc(env.title(id))}"><img src="${env.tileSrc(id, d === 1)}" alt="" draggable="false"></button>`
          : '<span class="tile tile--empty"></span>',
      )
      .join('');
  }
  function fillAll(): void {
    queue = [];
    faces.forEach((f) => {
      f.ids = [];
      f.vis = false;
    });
    faces
      .slice()
      .sort((a, b) => z(b) - z(a))
      .forEach((f) => {
        compose(f);
        f.vis = z(f) > SEEN;
      });
  }

  /* The pictures keep their feet down: inside every tile the picture is turned against the face. */
  function upright(f: Face, m: Mat): void {
    const u = mv(m, f.up);
    const a = -Math.atan2(u[0], -u[1]);
    const c = Math.abs(Math.cos(a)) + Math.abs(Math.sin(a));
    f.sheet.style.setProperty('--roll', `${((a * 180) / Math.PI).toFixed(2)}deg`);
    f.sheet.style.setProperty('--zc', c.toFixed(3));
    f.sheet.style.setProperty('--zw', (1 / c).toFixed(3));
  }
  const sway = (t: number): Quat =>
    reduce.matches
      ? [1, 0, 0, 0]
      : qm(qa(1, 0, 0, 1.6 * Math.sin(t / 2300)), qa(0, 1, 0, 2.4 * Math.sin(t / 3100 + 1)));
  function paint(t = performance.now()): void {
    qv = qm(sway(t), q);
    const m = matrix(qv);
    cubeEl.style.transform = `matrix3d(${m[0][0]},${m[1][0]},${m[2][0]},0,${m[0][1]},${m[1][1]},${m[2][1]},0,${m[0][2]},${m[1][2]},${m[2][2]},0,0,0,0,1)`;
    const now = faces.map((f) => ({ f, v: mv(m, f.n) }));
    const changed = now.filter(({ f, v }) => v[2] > SEEN !== f.vis);
    changed.forEach(({ f, v }) => {
      f.vis = v[2] > SEEN;
    });
    changed.filter(({ f }) => !f.vis).forEach(({ f }) => compose(f));
    changed.filter(({ f }) => f.vis).forEach(({ f }) => reveal(f));
    for (const { f, v } of now) {
      if (f.vis || changed.some((c) => c.f === f)) upright(f, m);
      f.shade.style.opacity = clamp(0.5 * (1 - (0.6 * v[2] - 0.4 * v[1])) - 0.2, 0, 0.46).toFixed(
        3,
      );
    }
  }
  let loop = 0;
  const floatLoop = (t: number) => {
    if (signal.aborted) return;
    if (env.isActive() && !reduce.matches && !document.hidden) paint(t);
    loop = requestAnimationFrame(floatLoop);
  };
  loop = requestAnimationFrame(floatLoop);
  signal.addEventListener('abort', () => cancelAnimationFrame(loop));

  function stopMoving(): void {
    cancelAnimationFrame(anim);
    cancelAnimationFrame(spin);
  }
  function announce(): void {
    const id = front().ids.find(Boolean);
    if (id) env.announce(id);
  }
  /** A smooth turn to a fixed position; it stays where it ends. */
  function turnTo(target: Quat): void {
    const from = q;
    const t0 = performance.now();
    const dur = reduce.matches ? 1 : 520;
    stopMoving();
    const run = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      q = slerp(from, target, easeOut(k));
      paint();
      if (k < 1) anim = requestAnimationFrame(run);
      else {
        q = target;
        announce();
      }
    };
    anim = requestAnimationFrame(run);
  }
  const turn = (axis: Vec, deg: number) => {
    env.unhover();
    turnTo(qn(qm(qa(...axis, deg), q)));
  };
  /** After a throw the cube coasts and stops by itself. */
  function coast(vx: number, vy: number): void {
    const ax = -vy;
    const ay = vx;
    let speed = Math.hypot(vx, vy) * 0.42;
    let last = performance.now();
    if (reduce.matches || speed < 0.15) return announce();
    cancelAnimationFrame(spin);
    const run = (now: number) => {
      const dt = Math.min(40, now - last) / 16.7;
      last = now;
      q = qn(qm(qa(ax, ay, 0, speed * dt), q));
      paint();
      speed *= Math.pow(0.955, dt);
      if (speed > 0.05) spin = requestAnimationFrame(run);
      else announce();
    };
    spin = requestAnimationFrame(run);
  }

  let press: {
    x: number;
    y: number;
    lx: number;
    ly: number;
    tile: HTMLElement | null;
    vx: number;
    vy: number;
    moved: boolean;
    at: number;
    id: number;
  } | null = null;
  drag.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    stopMoving();
    const tile = (e.target as Element).closest<HTMLElement>('[data-id]');
    press = {
      x: e.clientX,
      y: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      tile,
      vx: 0,
      vy: 0,
      moved: false,
      at: e.timeStamp,
      id: e.pointerId,
    };
    try {
      drag.setPointerCapture(e.pointerId);
    } catch {
      // synthetic event
    }
  });
  drag.addEventListener('pointermove', (e) => {
    if (press && press.id === e.pointerId) {
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) return;
      press.moved = true;
      drag.classList.add('is-drag');
      env.unhover();
      env.under.hover(-1, -1);
      const dx = e.clientX - press.lx;
      const dy = e.clientY - press.ly;
      env.under.kick(dx, Math.max(8, e.timeStamp - press.at));
      if (dx || dy) q = qn(qm(qa(-dy, dx, 0, Math.hypot(dx, dy) * 0.42), q));
      paint();
      press.vx = dx;
      press.vy = dy;
      press.lx = e.clientX;
      press.ly = e.clientY;
      press.at = e.timeStamp;
    } else if (e.pointerType === 'mouse') {
      const tile = (e.target as Element).closest<HTMLElement>('[data-id]');
      if (!tile) {
        env.unhover();
        env.under.hover(cubeEl.contains(e.target as Node) ? -1 : e.clientX, e.clientY);
        return;
      }
      env.under.hover(-1, -1);
      env.hover(tile.dataset.id!, e.clientX, e.clientY, () => {
        tile.classList.add('is-hot');
        cubeEl.classList.add('is-hover');
      });
    }
  });
  function release(e: PointerEvent): void {
    if (!press || press.id !== e.pointerId) return;
    const p = press;
    press = null;
    drag.classList.remove('is-drag');
    if (!p.moved && p.tile && e.type === 'pointerup') {
      if (e.pointerType === 'mouse') env.open(p.tile.dataset.id!);
      else {
        // Touch or pen: the first tap pins the pop-up with an "open" button.
        env.unhover();
        p.tile.classList.add('is-hot');
        cubeEl.classList.add('is-hover');
        env.pin(p.tile.dataset.id!);
      }
      return;
    }
    if (!p.moved) {
      env.unhover();
      if (e.type === 'pointerup' && !cubeEl.contains(e.target as Node))
        env.under.click(e.clientX, e.clientY);
      return;
    }
    if (e.timeStamp - p.at < 80) coast(p.vx, p.vy);
    else announce();
  }
  drag.addEventListener('pointerup', release);
  drag.addEventListener('pointercancel', release);
  drag.addEventListener('pointerleave', () => {
    if (press) return;
    env.unhover();
    env.under.hover(-1, -1);
  });
  drag.addEventListener('keydown', (e) => {
    const k = (
      {
        ArrowLeft: [[0, 1, 0], -30],
        ArrowRight: [[0, 1, 0], 30],
        ArrowUp: [[1, 0, 0], 30],
        ArrowDown: [[1, 0, 0], -30],
      } as Record<string, [Vec, number]>
    )[e.key];
    if (k) {
      e.preventDefault();
      turn(...k);
    }
    if (e.key === 'Enter') {
      const id = front().ids.find(Boolean);
      if (id) env.open(id);
    }
  });

  /** The cube comes apart: every tile on the visible faces flies off, the chosen one last. */
  async function burst(id: string): Promise<void> {
    const vis = faces.filter((f) => f.vis);
    const all = vis.flatMap((f) => [...f.sheet.querySelectorAll<HTMLElement>('.tile')]);
    const pick = all.find((el) => el.dataset.id === id);
    if (!pick || reduce.matches || !all.length) return;
    bursting = true;
    cubeEl.classList.add('is-burst');
    faces.forEach((f) => {
      f.el.style.visibility = f.vis ? '' : 'hidden';
    });
    const pr = pick.getBoundingClientRect();
    const px = pr.left + pr.width / 2;
    const py = pr.top + pr.height / 2;
    const dist = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py);
    };
    const far = Math.max(...all.map(dist), 1);
    const S =
      parseFloat(getComputedStyle(cubeEl.parentElement!).getPropertyValue('--s')) ||
      cubeEl.parentElement!.clientWidth / 2.1;
    const R = (k: number) => (Math.random() - 0.5) * 2 * k;
    const run = all.map((el) => {
      if (el === pick)
        return el.animate(
          [
            { transform: 'translateZ(0) scale(1)', opacity: 1 },
            { transform: `translateZ(${S * 0.5}px) scale(1.06)`, opacity: 1, offset: 0.7 },
            { transform: `translateZ(${S * 0.9}px) scale(1.12)`, opacity: 0 },
          ],
          { duration: 700, easing: 'cubic-bezier(.3,0,.5,1)', fill: 'both' },
        ).finished;
      const dx = R(S * 1.5);
      const dy = R(S * 1.5) - S * 0.15;
      const dz = S * (0.3 + Math.random() * 1.1);
      return el.animate(
        [
          { transform: 'none', opacity: 1 },
          {
            transform: `translate3d(${dx}px,${dy}px,${dz}px) rotate3d(${R(1)},${R(1)},${R(1)},${R(260)}deg) scale(${0.5 + Math.random() * 0.5})`,
            opacity: 0,
          },
        ],
        {
          duration: 640,
          delay: (dist(el) / far) * 150,
          easing: 'cubic-bezier(.45,0,.85,.45)',
          fill: 'both',
        },
      ).finished;
    });
    await Promise.allSettled(run);
  }
  function burstEnd(): void {
    bursting = false;
    faces.forEach((f) => {
      f.el.style.visibility = '';
    });
    cubeEl.classList.remove('is-burst');
    cubeEl
      .querySelectorAll<HTMLElement>('.tile')
      .forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
  }

  /** Turn the cube so that a work faces the viewer (from a strip click); its tile pulses. */
  function faceQuat(n: Vec): Quat {
    const d = n[2];
    if (d > 0.9999) return [1, 0, 0, 0];
    if (d < -0.9999) return qa(0, 1, 0, 180);
    return qa(n[1], -n[0], 0, (Math.acos(d) * 180) / Math.PI);
  }
  function focus(id: string): void {
    env.unhover();
    stopMoving();
    let face = faces.find((f) => f.vis && f.ids.includes(id));
    if (!face) {
      face = front();
      faces.forEach((f) => {
        if (f !== face && f.vis && f.ids.includes(id)) {
          f.ids = f.ids.map((x) => (x === id ? null : x));
          renderFace(f);
        }
      });
      face.ids[Math.floor(Math.random() * face.ids.length)] = id;
      renderFace(face);
    }
    turnTo(qn(qm(qa(1, 0, 0, -9), qm(qa(0, 1, 0, -13), faceQuat(face.n)))));
    const f = face;
    setTimeout(
      () => {
        const tile = f.sheet.querySelector<HTMLElement>(`.tile[data-id="${id}"]`);
        if (!tile) return;
        tile.classList.add('is-focus');
        setTimeout(() => tile.classList.remove('is-focus'), 2200);
      },
      reduce.matches ? 0 : 480,
    );
  }

  return {
    focus,
    fillAll,
    paint,
    burst,
    burstEnd,
    isBursting: () => bursting,
    rerender: () => faces.forEach(renderFace),
    clearHover: () => cubeEl.classList.remove('is-hover'),
  };
}
