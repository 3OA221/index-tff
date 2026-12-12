/**
 * Work media (8.7.4–5): the lightbox, a modal <dialog> with the thin ×, previous / next at the
 * bottom corners (wrapping; also the arrow keys) and `n / total`; Esc closes (native), focus returns
 * to the image that opened it. And the video posters: a click swaps in the youtube-nocookie player.
 */
/** Set up the media of one work article (the page's, or one the app has just shown). */
export function initWorkMedia(root: ParentNode): void {
  root.querySelectorAll<HTMLButtonElement>('button[data-yt]').forEach((b) =>
    b.addEventListener('click', () => {
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(b.dataset.yt!)}?autoplay=1`;
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.title = b.getAttribute('aria-label') ?? '';
      b.replaceWith(f);
      f.focus(); // keyboard users stay on the video; YouTube draws its own focus inside
    }),
  );
  const dialog = root.querySelector<HTMLDialogElement>('[data-lightbox]');
  const openers = [...root.querySelectorAll<HTMLButtonElement>('[data-lightbox-index]')];
  if (dialog && openers.length && !dialog.dataset.ready) init(dialog, openers);
}

// A work page: its one article. In the app the work view calls initWorkMedia itself.
if (!document.querySelector('[data-stage]')) initWorkMedia(document);

function init(dialog: HTMLDialogElement, openers: HTMLButtonElement[]): void {
  dialog.dataset.ready = '1';
  const q = <T extends Element>(sel: string) => dialog.querySelector<T>(sel);
  const img = q<HTMLImageElement>('[data-lightbox-img]')!;
  const stage = q<HTMLElement>('[data-lightbox-stage]')!;
  const status = q<HTMLElement>('[data-lightbox-status]')!;
  const total = openers.length;
  let current = 0;
  let opener: HTMLElement | null = null;

  function show(index: number): void {
    current = (index + total) % total;
    const button = openers[current]!;
    img.src = button.dataset.full ?? '';
    img.width = Number(button.dataset.w);
    img.height = Number(button.dataset.h);
    img.alt = button.querySelector('img')?.alt ?? '';
    status.textContent = `${current + 1} / ${total}`;
  }

  openers.forEach((b, i) =>
    b.addEventListener('click', () => {
      opener = b;
      show(i);
      dialog.showModal();
    }),
  );
  q('[data-lightbox-close]')?.addEventListener('click', () => dialog.close());
  q('[data-lightbox-prev]')?.addEventListener('click', () => show(current - 1));
  q('[data-lightbox-next]')?.addEventListener('click', () => show(current + 1));
  dialog.addEventListener('keydown', (e) => {
    if (total < 2 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    show(current + (e.key === 'ArrowLeft' ? -1 : 1));
  });
  // Clicks outside the image and the controls land on the dialog or the stage.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target === stage) dialog.close();
  });
  dialog.addEventListener('close', () => opener?.focus());
}
