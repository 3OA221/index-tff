/**
 * Events strip (8.1.1): an endless loop of the events (two identical runs, the copies hidden from
 * assistive technology and the tab order), still under reduced motion. An item opens its pop-up
 * below the strip; the same item again, Esc or a click elsewhere closes it. The × hides the strip
 * until the next page load (not remembered).
 */
export interface Strip {
  render: () => void;
  close: () => void;
  isOpen: () => boolean;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function initStrip(signal: AbortSignal, reduce: MediaQueryList): Strip {
  const strip = document.querySelector<HTMLElement>('[data-strip]');
  if (!strip) return { render() {}, close() {}, isOpen: () => false };
  const track = strip.querySelector<HTMLElement>('[data-strip-track]')!;
  const items = track.querySelector('.strip__set')!.innerHTML;
  const dup = items.replace(/<button /g, '<button tabindex="-1" aria-hidden="true" ');
  const evts = [...document.querySelectorAll<HTMLElement>('[data-evt]')];
  let open: string | null = null;

  function render(): void {
    strip!.classList.remove('is-looping');
    track.innerHTML = `<div class="strip__set">${items}</div>`;
    if (reduce.matches) return;
    const w0 = track.firstElementChild!.scrollWidth || 600;
    const k = Math.max(1, Math.ceil((innerWidth + 40) / w0));
    track.innerHTML = `<div class="strip__set">${items}${dup.repeat(k - 1)}</div><div class="strip__set" aria-hidden="true">${dup.repeat(k)}</div>`;
    const setW = track.firstElementChild!.getBoundingClientRect().width;
    track.style.setProperty('--set', `${setW}px`);
    track.style.setProperty('--dur', `${(setW / 55).toFixed(1)}s`);
    strip!.classList.add('is-looping');
    if (open) mark(open);
  }
  const mark = (id: string | null) =>
    track
      .querySelectorAll<HTMLElement>('[data-event]')
      .forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.event === id)));
  function close(): void {
    open = null;
    evts.forEach((e) => (e.hidden = true));
    strip!.classList.remove('is-open');
    mark(null);
  }
  function show(btn: HTMLElement): void {
    const id = btn.dataset.event!;
    const evt = document.getElementById(`evt-${id}`);
    if (!evt) return;
    close();
    open = id;
    evt.hidden = false;
    strip!.classList.add('is-open');
    mark(id);
    evt.style.left = `${clamp(btn.getBoundingClientRect().left, 12, innerWidth - evt.offsetWidth - 12)}px`;
  }

  strip.addEventListener(
    'click',
    (e) => {
      const t = e.target as Element;
      if (t.closest('[data-strip-close]')) {
        close();
        document.body.classList.add('strip-off');
        return;
      }
      const b = t.closest<HTMLElement>('[data-event]');
      if (b) (open === b.dataset.event ? close : () => show(b))();
    },
    { signal },
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (open && !(e.target as Element).closest('[data-evt], [data-event]')) close();
    },
    { signal },
  );
  render();
  document.fonts?.ready.then(() => !signal.aborted && render());
  return { render, close, isOpen: () => open !== null };
}
