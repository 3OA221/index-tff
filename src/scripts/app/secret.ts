/**
 * Secret room (8.9), ported from the prototype: the visitor stands inside the cube. The filtered
 * works are dealt over four walls; drag turns the view and it snaps to the nearest wall; the arrow
 * buttons and keys turn by 90°.
 */
interface Env {
  scene: HTMLElement;
  room: HTMLElement;
  label: HTMLElement;
  signal: AbortSignal;
  reduce: MediaQueryList;
  pool: () => string[];
  ratio: (id: string) => number;
  src: (id: string) => string;
  title: (id: string) => string;
  wall: string;
  open: (id: string) => void;
  hover: (id: string, x: number, y: number) => void;
  unhover: () => void;
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const SHADES = ['#d9d9d9', '#cdcdcd', '#d3d3d3', '#c8c8c8'];

export function createSecret(env: Env) {
  const { scene, room, signal, reduce } = env;
  const on = (type: string, fn: (e: PointerEvent & KeyboardEvent) => void) =>
    scene.addEventListener(type, fn as EventListener, { signal });
  let yaw = 0;

  function paint(): void {
    room.style.transform = `rotateY(${yaw}deg)`;
    const n = ((Math.round(yaw / 90) % 4) + 4) % 4;
    env.label.textContent = env.wall.replace('{n}', String(n + 1));
    // Only the wall in front is in the tab order.
    room.querySelectorAll<HTMLElement>('.wall').forEach((w, k) => {
      const front = k === n;
      w.querySelectorAll('button').forEach((b) => (b.tabIndex = front ? 0 : -1));
    });
  }
  function render(): void {
    const vw = scene.clientWidth;
    const vh = scene.clientHeight;
    const W = vw * 1.15;
    const H = vh * 1.2;
    scene.style.perspective = `${W * 0.76}px`;
    const walls: string[][] = [[], [], [], []];
    env.pool().forEach((id, i) => walls[i % 4]!.push(id));
    const box = (w: number, h: number, l: number, t: number, bg: string, tf: string) =>
      `width:${w}px;height:${h}px;left:${l}px;top:${t}px;background:${bg};transform:${tf}`;
    room.innerHTML =
      walls
        .map(
          (list, k) =>
            `<div class="wall" style="${box(W, H, -W / 2, -H / 2, SHADES[k]!, `rotateY(${k * -90}deg) translateZ(${-W / 2}px)`)};gap:${W * 0.045}px;padding:${W * 0.05}px">` +
            list
              .map((id) => {
                const r = env.ratio(id);
                const h = Math.min(H * 0.3, (W * 0.26) / r);
                return `<button type="button" data-id="${id}" aria-label="${esc(env.title(id))}"><img src="${esc(env.src(id))}" alt="" draggable="false" style="height:${h}px;width:${h * r}px"></button>`;
              })
              .join('') +
            '</div>',
        )
        .join('') +
      `<div class="plane" style="${box(W, W, -W / 2, -W / 2, '#a9a9a9', `rotateX(90deg) translateZ(${-H / 2}px)`)}"></div>` +
      `<div class="plane" style="${box(W, W, -W / 2, -W / 2, '#eaeaea', `rotateX(-90deg) translateZ(${-H / 2}px)`)}"></div>`;
    paint();
  }
  function turn(deg: number): void {
    room.style.transition = reduce.matches ? 'none' : 'transform .7s cubic-bezier(.3,.1,.1,1)';
    yaw = deg;
    paint();
  }

  let look: { x: number; yaw: number; moved: boolean; el: HTMLElement | null } | null = null;
  on('pointerdown', (e) => {
    if (e.button !== 0) return;
    look = {
      x: e.clientX,
      yaw,
      moved: false,
      el: (e.target as Element).closest<HTMLElement>('[data-id]'),
    };
    try {
      scene.setPointerCapture(e.pointerId);
    } catch {
      // synthetic event
    }
  });
  on('pointermove', (e) => {
    if (look) {
      const dx = e.clientX - look.x;
      if (Math.abs(dx) > 6) look.moved = true;
      if (look.moved) {
        env.unhover();
        room.style.transition = 'none';
        yaw = look.yaw - dx * 0.16;
        paint();
      }
    } else if (e.pointerType === 'mouse') {
      const b = (e.target as Element).closest<HTMLElement>('[data-id]');
      if (b) env.hover(b.dataset.id!, e.clientX, e.clientY);
      else env.unhover();
    }
  });
  const end = (e: PointerEvent) => {
    if (!look) return;
    const l = look;
    look = null;
    if (!l.moved && l.el && e.type === 'pointerup') env.open(l.el.dataset.id!);
    else if (l.moved) turn(Math.round((yaw + (yaw - l.yaw) * 0.35) / 90) * 90);
  };
  on('pointerup', end);
  on('pointercancel', end);
  on('pointerleave', () => !look && env.unhover());
  // Keyboard: Enter / Space on a work button arrive as a click with no pointer down before them.
  on('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-id]');
    if (b && e.detail === 0) env.open(b.dataset.id!);
  });
  on('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      turn(yaw + (e.key === 'ArrowLeft' ? -90 : 90));
    }
  });

  const reset = () => {
    yaw = 0;
    room.style.transition = 'none';
  };
  return { render, reset, turn: (d: number) => turn(yaw + d) };
}
