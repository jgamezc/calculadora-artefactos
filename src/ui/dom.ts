import { isPercent, type MainId } from '../core/data';

/** Busca un elemento por id; falla con un mensaje claro si el HTML cambió. */
export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Falta el elemento #${id} en index.html`);
  return el as T;
}

export const qs = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
export const qsa = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

/** Escapa texto para insertarlo en plantillas HTML. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const MQ_MOBILE = '(max-width:760px)';
export const MQ_SHEET = '(max-width:900px),(max-height:640px)';
export const isMobile = () => matchMedia(MQ_MOBILE).matches;
export const isSheet = () => matchMedia(MQ_SHEET).matches;

const LOCALE = 'es-CO';
export const fmtInt = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString(LOCALE) : '—');
export const fmtDays = (n: number) =>
  !Number.isFinite(n) ? '—' : n < 10 ? n.toFixed(1).replace('.', ',') : Math.round(n).toLocaleString(LOCALE);
export const fmt1 = (n: number) => n.toFixed(1).replace('.', ',');
export const fmtStat = (id: MainId, v: number) => (isPercent(id) ? `${fmt1(v)}%` : fmtInt(v));

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Reinicia una animación CSS de clase. */
export function replay(el: Element, cls: string) {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}
