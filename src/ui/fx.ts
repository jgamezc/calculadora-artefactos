import { reducedMotion } from './dom';

/** Desliza el resaltado (".ind") hasta la opción activa de un grupo de pestañas/botones. */
export function moveIndicator(box: HTMLElement | null): void {
  if (!box || !box.offsetWidth) return;
  let ind = box.querySelector<HTMLElement>(':scope > .ind');
  if (!ind) { ind = document.createElement('span'); ind.className = 'ind'; box.prepend(ind); }
  const a = box.querySelector<HTMLElement>(':scope > [aria-pressed=true], :scope > [aria-selected=true]');
  if (!a || a.hidden) { ind.style.opacity = '0'; return; }
  const first = !ind.dataset.on;
  if (first) ind.style.transition = 'none';
  Object.assign(ind.style, { opacity: '1', left: `${a.offsetLeft}px`, top: `${a.offsetTop}px`, width: `${a.offsetWidth}px`, height: `${a.offsetHeight}px` });
  if (first) { void ind.offsetWidth; ind.style.transition = ''; ind.dataset.on = '1'; }
}

let layer: HTMLDivElement | null = null;
const fxLayer = () => {
  if (!layer) { layer = document.createElement('div'); layer.className = 'fx'; layer.setAttribute('aria-hidden', 'true'); document.body.append(layer); }
  return layer;
};

export interface BurstOptions { n?: number; spread?: number; size?: number; duration?: number }
const COLORS = ['#fff6d8', '#ffd36b', '#f0b429', '#ffffff'];

/** Chispas doradas en forma de rombo. */
export function burst(x: number, y: number, { n = 14, spread = 70, size = 7, duration = 750 }: BurstOptions = {}): void {
  if (reducedMotion()) return;
  const L = fxLayer();
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const ang = Math.random() * Math.PI * 2, r = spread * (0.35 + Math.random() * 0.65), s = size * (0.5 + Math.random() * 0.9);
    const col = COLORS[i % COLORS.length]!;
    p.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;background:${col};color:${col}`;
    L.append(p);
    p.animate(
      [{ transform: 'translate(-50%,-50%) rotate(45deg) scale(1)', opacity: 1 },
       { transform: `translate(calc(-50% + ${Math.cos(ang) * r}px),calc(-50% + ${Math.sin(ang) * r}px)) rotate(225deg) scale(0)`, opacity: 0 }],
      { duration: duration * (0.7 + Math.random() * 0.6), easing: 'cubic-bezier(.15,.8,.3,1)' },
    ).onfinish = () => p.remove();
  }
}

export function burstAt(el: Element | null, o?: BurstOptions): void {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.width) burst(r.left + r.width / 2, r.top + r.height / 2, o);
}

/** Onda de luz al pulsar botones. */
export function initRipples(): void {
  document.addEventListener('pointerdown', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('.go,.up,.chip,.tabs button,.ftabs button,.boxtog,.pswitch,.seg button');
    if (!b || (b as HTMLButtonElement).disabled || reducedMotion()) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2, k = document.createElement('span');
    k.className = 'rip';
    k.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.append(k);
    setTimeout(() => k.remove(), 650);
  });
}

/** Cielo nocturno con estrellas que titilan y estrellas fugaces ocasionales. */
export function initSky(): void {
  const sky = document.createElement('div');
  sky.className = 'sky';
  sky.setAttribute('aria-hidden', 'true');
  let h = '';
  for (let i = 0; i < 90; i++) {
    const s = Math.random() < 0.85 ? 1 + Math.random() * 1.4 : 2.4 + Math.random() * 1.6;
    h += `<i style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${s}px;height:${s}px;--d:${3 + Math.random() * 5}s;--l:-${Math.random() * 8}s;--o:${0.25 + Math.random() * 0.6}"></i>`;
  }
  for (let i = 0; i < 9; i++) h += `<b style="left:${Math.random() * 100}%;top:${Math.random() * 70}%;--d:${4 + Math.random() * 4}s;--l:-${Math.random() * 8}s;--s:${8 + Math.random() * 10}px"></b>`;
  sky.innerHTML = h;
  document.body.prepend(sky);
  const meteor = () => {
    if (!reducedMotion() && !document.hidden) {
      const m = document.createElement('u');
      m.style.left = `${30 + Math.random() * 70}%`;
      m.style.top = `${Math.random() * 35}%`;
      sky.append(m);
      setTimeout(() => m.remove(), 1600);
    }
    setTimeout(meteor, 7000 + Math.random() * 9000);
  };
  setTimeout(meteor, 2500);
}
