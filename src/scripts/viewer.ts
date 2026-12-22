/**
 * Enlarges the frame you pick: by click, with Previous and Next, or with the
 * arrow keys. The frame is in the address (#arcade-12), so it can be shared and
 * the browser's Back button works. Everything it needs is in the page already.
 */
const stage = document.querySelector<HTMLElement>('[data-viewer]');
const frames = [...document.querySelectorAll<HTMLAnchorElement>('.frame[data-src]')];

if (stage && frames.length) {
  const picture = stage.querySelector('img')!;
  const part = (name: string) => stage.querySelector<HTMLAnchorElement>(`[data-${name}]`);
  const [title, place, alt, caption, previous, next] = ['title', 'place', 'alt', 'caption', 'previous', 'next'].map(part);
  const first = Math.max(0, frames.findIndex((frame) => frame.getAttribute('aria-current')));
  const large = new Map<HTMLAnchorElement, HTMLImageElement>();
  let at = first;
  /** Set for a moment after each step. */
  let moving: number | undefined;

  const near = (step: number) => frames[(at + step + frames.length) % frames.length]!;
  const write = (element: HTMLElement | null | undefined, text = '') => {
    // Screen readers announce every write, so skip the ones that change nothing.
    if (element && element.textContent !== text) element.textContent = text;
  };
  const point = (image: HTMLImageElement, src = '', srcset = '', sizes = '') => {
    image.sizes = sizes;
    image.srcset = srcset;
    image.src = src;
  };
  const load = (frame: HTMLAnchorElement) => {
    let image = large.get(frame);
    if (!image) {
      image = new Image();
      large.set(frame, image);
      image.onerror = () => large.delete(frame); // The next visit tries again.
      point(image, frame.dataset.src, frame.dataset.srcset, frame.dataset.sizes);
    }
    return image;
  };

  const show = (index: number) => {
    if (index === at) return;
    at = index;
    const frame = near(0);
    const { src, srcset, sizes, width, height } = frame.dataset;
    const small = frame.querySelector('img')!;
    const image = load(frame);
    const enlarge = () => {
      if (near(0) === frame && image.naturalWidth) point(picture, src, srcset, sizes);
    };

    // The small picture is there at once and holds the place until the large one arrives. If that fails, it stays.
    if (image.complete && image.naturalWidth) enlarge();
    else {
      if (small.currentSrc) point(picture, small.currentSrc);
      else point(picture, small.src, small.srcset, small.sizes);
      image.decode().then(enlarge, enlarge);
    }
    picture.alt = small.alt;
    picture.width = Number(width);
    picture.height = Number(height);
    write(title, frame.dataset.title);
    write(place, frame.dataset.place);
    write(alt, small.alt);
    write(caption, frame.dataset.caption);
    for (const other of frames) other.removeAttribute('aria-current');
    frame.setAttribute('aria-current', 'true');
    if (previous && next) {
      previous.href = near(-1).href;
      next.href = near(1).href;
    }
    load(near(1));
    load(near(-1));
  };

  /** Puts the frame in the address. A run of steps is one entry in the browser's history. */
  const save = (step = false) => {
    const { hash } = near(0);
    if (hash === location.hash) return;
    if (step && history.state?.step) history.replaceState({ step }, '', hash);
    else history.pushState({ step }, '', hash);
  };
  const stop = () => {
    clearTimeout(moving);
    moving = undefined;
  };
  const rest = () => {
    if (moving) save(true);
    stop();
  };
  /** Shows a frame you picked. */
  const go = (index: number) => {
    rest();
    show(index);
    save();
  };
  /** Shows the next frame or the previous one. Browsers limit how often an address may change, so while a key is held it waits. */
  const move = (step: number) => {
    if (frames.length < 2) return;
    show(frames.indexOf(near(step)));
    if (!moving) save(true);
    clearTimeout(moving);
    moving = window.setTimeout(rest, 250);
  };

  /** The frame named in the address. No frame: the one the page opened with. Another part of the page: no change. */
  const read = () => {
    stop();
    const named = frames.findIndex((frame) => frame.hash === location.hash);
    if (named >= 0) show(named);
    else if (!location.hash) show(first);
  };

  document.addEventListener('click', (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const index = frames.indexOf(link);
    if (index < 0 && link !== previous && link !== next) return;
    event.preventDefault();
    if (index < 0) return move(link === next ? 1 : -1);
    go(index);
    stage.scrollIntoView({ block: 'nearest' });
  });
  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // In a text field or a scrolling table, the arrows have a job already.
    if ((event.target as Element).closest?.('input, textarea, select, [contenteditable], [tabindex]')) return;
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  });
  addEventListener('popstate', read);
  read();
}

export {};
