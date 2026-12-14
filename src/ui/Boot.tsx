import { useEffect, useRef } from 'preact/hooks';
import { db } from '../db';
import { ensureImageBlob } from '../sync/sync';

const SHAPES: Record<string, string> = {
  cell: '<ellipse cx="50" cy="50" rx="46" ry="36"/><circle cx="57" cy="48" r="14"/><circle cx="57" cy="48" r="4"/><circle cx="25" cy="40" r="4"/><circle cx="30" cy="66" r="3"/><circle cx="78" cy="68" r="3"/>',
  helix: '<path d="M5 50 C20 15 35 15 50 50 S80 85 95 50"/><path d="M5 50 C20 85 35 85 50 50 S80 15 95 50"/><path d="M17 33L17 67 M28 27L28 73 M39 33L39 67 M61 33L61 67 M72 27L72 73 M83 33L83 67"/>',
  neuron: '<circle cx="34" cy="50" r="10"/><path d="M27 43L12 28 M15 31L6 32 M26 56L10 70 M14 66L8 78 M33 40L30 18 M31 26L22 16 M44 50L86 50 M78 50L92 40 M80 50L93 61"/>',
  mito: '<ellipse cx="50" cy="50" rx="46" ry="26"/><path d="M12 50Q19 30 26 50Q33 70 40 50Q47 30 54 50Q61 70 68 50Q75 30 82 50Q86 60 89 50"/>',
  chromo: '<path d="M20 12L47 50L20 88 M32 8L50 40L68 8 M80 12L53 50L80 88 M32 92L50 60L68 92"/><circle cx="50" cy="50" r="5"/>',
  curve: '<path d="M10 90L10 8 M10 90L94 90 M10 90C24 42 44 28 92 22 M10 22L92 22"/>',
  enzyme: '<path d="M50 14A36 36 0 1 0 86 50L62 50L62 38L50 38Z"/><rect x="66" y="18" width="16" height="16"/>',
  bilayer: '<path d="M10 28V46 M14 28V46 M25 28V46 M29 28V46 M40 28V46 M44 28V46 M55 28V46 M59 28V46 M70 28V46 M74 28V46 M85 28V46 M89 28V46 M10 72V54 M14 72V54 M25 72V54 M29 72V54 M40 72V54 M44 72V54 M55 72V54 M59 72V54 M70 72V54 M74 72V54 M85 72V54 M89 72V54"/><circle cx="12" cy="22" r="6"/><circle cx="27" cy="22" r="6"/><circle cx="42" cy="22" r="6"/><circle cx="57" cy="22" r="6"/><circle cx="72" cy="22" r="6"/><circle cx="87" cy="22" r="6"/><circle cx="12" cy="78" r="6"/><circle cx="27" cy="78" r="6"/><circle cx="42" cy="78" r="6"/><circle cx="57" cy="78" r="6"/><circle cx="72" cy="78" r="6"/><circle cx="87" cy="78" r="6"/>',
  box: '<rect x="18" y="18" width="64" height="64"/><path d="M18 40H82"/>',
  cluster: '<rect x="8" y="8" width="36" height="36"/><rect x="56" y="8" width="36" height="36"/><rect x="8" y="56" width="36" height="36"/>',
  nodes: '<circle cx="20" cy="76" r="7"/><circle cx="50" cy="20" r="7"/><circle cx="82" cy="70" r="7"/><path d="M24 70L46 26 M55 25L78 64 M27 76L75 71"/>',
  bars: '<path d="M18 88L18 52 M38 88L38 30 M58 88L58 62 M78 88L78 18 M8 88L92 88"/>',
};

const ABSTRACT = new Set(['box', 'cluster', 'nodes', 'bars']);
const random = (seed: number) => () => {
  seed |= 0;
  seed = seed + 0x6d2b79f5 | 0;
  let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
  value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
  return ((value ^ value >>> 14) >>> 0) / 4294967296;
};
const inCentre = (x: number, y: number, width: number, height: number) =>
  x > width * .28 && x < width * .72 && y > height * .34 && y < height * .66;

export function Boot({ onDone }: { onDone: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onDoneRef.current();
      return;
    }

    const intro = host.current;
    if (!intro) return;
    const overlay: HTMLDivElement = intro;
    const urls: string[] = [];
    let finishing = false;
    let timer = 0;
    const finishOnce = () => {
      if (finishing || done.current) return;
      finishing = true;
      removeEventListener('click', finishOnce);
      void endIntro();
    };
    const rand = random(Date.now() % 1_000_000_000);
    const width = innerWidth;
    const height = innerHeight;
    const grid: Array<[number, number]> = [];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 6; col++) {
        if (!inCentre((col + .5) * width / 6, (row + .5) * height / 4, width, height)) {
          grid.push([col, row]);
        }
      }
    }
    grid.sort(() => rand() - .5);
    const keys = Object.keys(SHAPES).sort(() => rand() - .5);
    const placed: Array<{ x: number; y: number; element: HTMLDivElement }> = [];

    grid.slice(0, 18).forEach(([col, row], index) => {
      const size = 56 + rand() * 64;
      const x = (col + .1 + rand() * .5) * width / 6;
      const y = (row + .1 + rand() * .45) * height / 4;
      const key = keys[index % keys.length];
      const shape = document.createElement('div');
      shape.className = `boot-shape${ABSTRACT.has(key) || rand() < .3 ? ' boxed' : ''}`;
      shape.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;rotate:${(rand() - .5) * 16}deg`;
      shape.innerHTML = `<svg viewBox="0 0 100 100">${SHAPES[key].replace(/<(path|circle|ellipse|rect)/g, '<$1 pathLength="1" class="draw"')}</svg>`;
      overlay.append(shape);
      const delay = 80 + index * 70;
      shape.animate([{ opacity: 0, scale: .55 }, { opacity: 1, scale: 1 }], {
        duration: 380,
        delay,
        easing: 'cubic-bezier(.2,.9,.3,1.35)',
        fill: 'both',
      });
      shape.querySelectorAll('.draw').forEach((path) => path.animate(
        [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
        { duration: 650, delay: delay + 60, easing: 'ease-out', fill: 'both' },
      ));
      placed.push({ x: x + size / 2, y: y + size / 2, element: shape });
    });

    for (let index = 0; index < 36; index++) {
      let x = 0;
      let y = 0;
      do {
        x = rand() * width;
        y = rand() * height;
      } while (inCentre(x, y, width, height));
      const size = 4 + rand() * 10;
      const bit = document.createElement('div');
      bit.className = `boot-bit${rand() < .4 ? ' hollow' : ''}`;
      bit.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
      overlay.append(bit);
      bit.animate([
        { opacity: 0, scale: 0 },
        { opacity: .9, scale: 1.3, offset: .3 },
        { opacity: .45, scale: 1 },
      ], { duration: 700, delay: 150 + rand() * 1400, fill: 'both' });
    }

    const links = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    links.setAttribute('class', 'boot-links');
    links.setAttribute('viewBox', `0 0 ${width} ${height}`);
    overlay.prepend(links);
    let lineCount = 0;
    for (let first = 0; first < placed.length; first++) {
      for (let second = first + 1; second < placed.length && lineCount < 24; second++) {
        const a = placed[first];
        const b = placed[second];
        if (Math.hypot(a.x - b.x, a.y - b.y) > width / 4.2) continue;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(a.x));
        line.setAttribute('y1', String(a.y));
        line.setAttribute('x2', String(b.x));
        line.setAttribute('y2', String(b.y));
        line.setAttribute('pathLength', '1');
        line.classList.add('draw');
        links.append(line);
        line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
          duration: 500,
          delay: 1000 + lineCount * 35,
          fill: 'both',
        });
        lineCount++;
      }
    }

    void loadSlidePictures();
    const wordmark = document.createElement('div');
    wordmark.className = 'boot-wordmark';
    wordmark.innerHTML = `<div class="boot-letters">${[...'CORTEX'].map((letter) => `<span>${letter}</span>`).join('')}</div><div class="boot-subtitle">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · loading your day</div>`;
    overlay.append(wordmark);
    wordmark.querySelectorAll('.boot-letters span').forEach((letter, index) => letter.animate(
      [{ opacity: 0, translate: '0 14px', filter: 'blur(6px)' }, { opacity: 1, translate: '0 0', filter: 'blur(0)' }],
      { duration: 420, delay: 1150 + index * 60, easing: 'ease-out', fill: 'both' },
    ));
    wordmark.querySelector('.boot-subtitle')?.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 400, delay: 1650, fill: 'both' },
    );
    timer = window.setTimeout(finishOnce, 2600);
    addEventListener('keydown', finishOnce);
    addEventListener('click', finishOnce, { once: true });

    async function loadSlidePictures() {
      try {
        const list = (await (await db()).getAll('images'))
          .filter((image) => image.status === 'active')
          .sort(() => rand() - .5)
          .slice(0, 4);
        const blobs = await Promise.race([
          Promise.all(list.map(ensureImageBlob)),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 300)),
        ]);
        if (!blobs || finishing) return;
        blobs.filter((blob): blob is Blob => !!blob).forEach((blob, index) => {
          const url = URL.createObjectURL(blob);
          urls.push(url);
          const image = document.createElement('img');
          image.className = 'boot-slide';
          image.src = url;
          image.alt = 'Lecture slide diagram';
          image.style.left = `${16 + index * 18}%`;
          image.style.top = `${22 + index % 2 * 48}%`;
          overlay.append(image);
          image.animate([{ opacity: 0, scale: .7 }, { opacity: .8, scale: 1 }], {
            duration: 420,
            delay: 220 + index * 90,
            fill: 'both',
          });
        });
      } catch {
        // Slide pictures are optional; the intro continues without them.
      }
    }

    async function endIntro() {
      clearTimeout(timer);
      removeEventListener('keydown', finishOnce);
      const centreX = innerWidth / 2;
      const centreY = innerHeight / 2;
      const moving = [...overlay.querySelectorAll<HTMLElement>('.boot-shape, .boot-bit, .boot-slide')];
      const settle = moving.map((element, index) => {
        const bounds = element.getBoundingClientRect();
        return element.animate([
          { translate: '0 0', opacity: getComputedStyle(element).opacity, scale: 1 },
          {
            translate: `${centreX - (bounds.left + bounds.width / 2)}px ${centreY - (bounds.top + bounds.height / 2)}px`,
            opacity: 0,
            scale: .12,
          },
        ], {
          duration: 600,
          delay: index * 5,
          easing: 'cubic-bezier(.5,0,.2,1)',
          fill: 'forwards',
        });
      });
      const lines = overlay.querySelector('.boot-links');
      lines?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
      const title = overlay.querySelector('.boot-wordmark');
      title?.animate([{ opacity: 1 }, { opacity: 0, scale: .92 }], { duration: 400, delay: 200, fill: 'forwards' });
      const fade = overlay.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: 350, delay: 500, fill: 'forwards' },
      );
      await Promise.all([
        ...settle.map((animation) => animation.finished.catch(() => undefined)),
        fade.finished.catch(() => undefined),
      ]);
      if (done.current) return;
      done.current = true;
      onDoneRef.current();
    }

    return () => {
      clearTimeout(timer);
      removeEventListener('keydown', finishOnce);
      removeEventListener('click', finishOnce);
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  return <div class="cortex-boot" ref={host} aria-hidden="true" />;
}
