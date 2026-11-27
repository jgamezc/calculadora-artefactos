import { $, isMobile } from './dom';

/**
 * Listas desplegables con estilo propio, construidas sobre <select> nativos (que siguen
 * siendo la fuente del valor y disparan 'change'). Accesibles con teclado.
 */

const owner = new WeakMap<HTMLButtonElement, HTMLSelectElement>();
let pop: HTMLElement;
let open: HTMLButtonElement | null = null;
let active = -1;

const enabled = () => [...pop.querySelectorAll<HTMLElement>('[role=option]:not([aria-disabled])')];

/** Sustituye visualmente los <select> dentro de `root` por botones con lista propia. */
export function enhanceSelects(root: ParentNode): void {
  root.querySelectorAll<HTMLSelectElement>('select:not([data-dd])').forEach((sel) => {
    sel.dataset.dd = '1';
    sel.classList.add('sr');
    sel.tabIndex = -1;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ddb';
    b.setAttribute('aria-haspopup', 'listbox');
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', sel.getAttribute('aria-label') ?? sel.closest('label')?.querySelector('.lbl')?.textContent ?? '');
    b.textContent = sel.options[sel.selectedIndex]?.text ?? '';
    owner.set(b, sel);
    sel.after(b);
  });
}

export function closeDropdown(): HTMLButtonElement | null {
  if (!open) return null;
  const b = open;
  b.setAttribute('aria-expanded', 'false');
  pop.classList.remove('open');
  pop.setAttribute('aria-hidden', 'true');
  open = null;
  return b;
}

function mark(i: number) {
  const items = enabled();
  items.forEach((x) => x.classList.remove('act'));
  active = Math.max(0, Math.min(items.length - 1, i));
  const x = items[active];
  if (x) { x.classList.add('act'); x.scrollIntoView({ block: 'nearest' }); }
}

function openFor(b: HTMLButtonElement) {
  closeDropdown();
  const sel = owner.get(b);
  if (!sel) return;
  open = b;
  b.setAttribute('aria-expanded', 'true');
  pop.innerHTML = [...sel.options].map((o, i) =>
    `<div role="option" data-i="${i}" style="--i:${Math.min(i, 14)}" aria-selected="${o.selected}"${o.disabled ? ' aria-disabled="true"' : ''}>${o.text}</div>${o.value === 'CRIT' ? '<hr>' : ''}`,
  ).join('');
  pop.classList.add('open');
  pop.setAttribute('aria-hidden', 'false');
  pop.style.maxHeight = '';

  if (isMobile()) {
    // En el teléfono: centrada en pantalla, con el fondo oscurecido.
    pop.classList.remove('up');
    pop.classList.add('mid');
    pop.style.minWidth = '';
    pop.style.maxHeight = `${Math.round(innerHeight * 0.7)}px`;
    const w = Math.min(340, innerWidth - 32);
    pop.style.width = `${w}px`;
    pop.style.left = `${Math.round((innerWidth - w) / 2)}px`;
    pop.style.top = `${Math.round((innerHeight - pop.offsetHeight) / 2)}px`;
  } else {
    pop.classList.remove('mid');
    pop.style.width = '';
    const r = b.getBoundingClientRect();
    pop.style.minWidth = `${Math.max(180, r.width)}px`;
    const below = innerHeight - r.bottom - 12, above = r.top - 12, full = pop.offsetHeight;
    const up = below < full && above > below, room = Math.max(160, up ? above : below);
    if (full > room) pop.style.maxHeight = `${room}px`;
    const ph = pop.offsetHeight;
    pop.classList.toggle('up', up);
    pop.style.top = `${Math.max(8, up ? r.top - ph - 4 : r.bottom + 4)}px`;
    pop.style.left = `${Math.min(r.left, innerWidth - pop.offsetWidth - 8)}px`;
  }
  mark(enabled().findIndex((x) => x.getAttribute('aria-selected') === 'true'));
}

function choose(i: number) {
  const b = closeDropdown();
  if (!b) return;
  const sel = owner.get(b)!;
  if (sel.selectedIndex !== i) {
    sel.selectedIndex = i;
    b.textContent = sel.options[i]?.text ?? '';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  b.focus();
}

export function initDropdowns(): void {
  pop = $('ddPop');
  document.addEventListener('click', (e) => {
    const t = e.target as Element;
    const b = t.closest<HTMLButtonElement>('.ddb');
    if (b) { if (open === b) closeDropdown(); else openFor(b); return; }
    const o = t.closest<HTMLElement>('#ddPop [role=option]:not([aria-disabled])');
    if (o) { choose(Number(o.dataset.i)); return; }
    closeDropdown();
  });
  pop.addEventListener('mousemove', (e) => {
    const o = (e.target as Element).closest<HTMLElement>('[role=option]');
    if (o && !o.hasAttribute('aria-disabled')) mark(enabled().indexOf(o));
  });
  document.addEventListener('keydown', (e) => {
    if (!open) {
      const b = (e.target as Element).closest?.<HTMLButtonElement>('.ddb');
      if (b && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openFor(b); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); closeDropdown()?.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); mark(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mark(active - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const x = enabled()[active]; if (x) choose(Number(x.dataset.i)); }
    else if (e.key === 'Tab') closeDropdown();
  });
  addEventListener('resize', () => closeDropdown());
  addEventListener('scroll', (e) => { if (!pop.contains(e.target as Node)) closeDropdown(); }, true);
}
