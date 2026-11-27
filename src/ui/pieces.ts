import { SLOTS, SLOT_IDS, SUBS, slotById, type MainId, type SlotDef, type SlotId, type SubId } from '../core/data';
import { activeSlots } from '../core/config';
import { feasible, sanitize, type Req } from '../core/requirements';
import { cfg, save } from './store';
import { $, esc, isMobile, qsa, replay } from './dom';
import { enhanceSelects } from './dropdown';
import { burstAt, moveIndicator } from './fx';

const STARS = '<i>★</i>'.repeat(5);
let onChange: () => void = () => {};

function cardHTML(slot: SlotDef): string {
  const sc = cfg.slots[slot.id];
  const main = slot.mains.length < 2
    ? `<div class="fixed">${esc(slot.mains[0]!.name)}</div>`
    : `<select data-slot="${slot.id}" data-f="main" aria-label="Estadística principal de ${slot.name}">${slot.mains.map((m) => `<option value="${m.id}"${m.id === sc.main ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>`;
  const cand: Array<[Req, string]> = [['GOOD', 'Buena'], ['CRIT', 'Valor Crítico'], ...SUBS.filter((s) => s.id !== sc.main).map((s): [Req, string] => [s.id, s.name])];
  const subs = sc.subs.map((v, i) => {
    const ok = (o: Req) => o === v || feasible(sc.main, sc.subs.map((x, j) => (j === i ? o : x)), cfg.good);
    return `<li class="${v ? 'set' : ''}"><select data-slot="${slot.id}" data-f="sub" data-i="${i}" aria-label="Subestadística ${i + 1} de ${slot.name}"><option value="">—</option>${cand.map(([c, l]) => `<option value="${c}"${v === c ? ' selected' : ''}${ok(c) ? '' : ' disabled'}>${esc(l)}</option>`).join('')}</select></li>`;
  }).join('');
  return `<article class="art ${sc.on ? 'on' : 'off'}${cfg.currentSlot === slot.id ? ' cur' : ''}" id="card-${slot.id}">
 <header data-head="${slot.id}"><span class="nm">${slot.name}</span><span class="stars">${STARS}</span>
 <svg class="glyph" viewBox="0 0 100 100" aria-hidden="true"><use href="#g-${slot.id}"/></svg>
 <input class="tog" type="checkbox" data-slot="${slot.id}" data-f="on" aria-label="Incluir ${slot.name}"${sc.on ? ' checked' : ''}></header>
 <div class="body"><div class="mainbox"><p class="k">Estadística principal</p>${main}</div>
 <div><p class="k">Subestadísticas</p><ul class="subs">${subs}</ul></div></div></article>`;
}

function markCurrent() {
  for (const id of SLOT_IDS) $(`card-${id}`).classList.toggle('cur', id === cfg.currentSlot);
}

function rerenderCard(id: SlotId) {
  const el = $(`card-${id}`);
  el.outerHTML = cardHTML(slotById(id));
  enhanceSelects($(`card-${id}`));
}

export function renderCards(): void {
  $('slots').innerHTML = SLOTS.map(cardHTML).join('');
  enhanceSelects($('slots'));
}

export function renderSlotPicker(): void {
  $('slotPick').innerHTML = SLOTS.map((s) =>
    `<button class="sp${cfg.slots[s.id].on ? '' : ' off'}" role="tab" data-sp="${s.id}" aria-selected="${cfg.currentSlot === s.id}"><span class="ic"><svg viewBox="0 0 100 100"><use href="#g-${s.id}"/></svg></span><span>${s.name}</span></button>`,
  ).join('');
}

function pickSlot(id: SlotId) {
  if (id === cfg.currentSlot) return;
  cfg.currentSlot = id;
  markCurrent();
  renderSlotPicker();
  save();
}

/** Selector "Artefactos Requeridos". */
export function renderNeeded(): void {
  const n = activeSlots(cfg).length;
  if (cfg.needed > n) cfg.needed = Math.max(1, n);
  const seg = $('kSeg');
  if (!seg.dataset.built) { seg.innerHTML = [1, 2, 3, 4, 5].map((k) => `<button data-k="${k}">${k}</button>`).join(''); seg.dataset.built = '1'; }
  for (const b of qsa<HTMLButtonElement>('[data-k]', seg)) {
    const k = Number(b.dataset.k);
    b.setAttribute('aria-pressed', String(cfg.needed === k));
    b.disabled = k > n;
  }
  moveIndicator(seg);
}

export function renderGoodChips(): void {
  $('goodChips').innerHTML = SUBS.map((s) => `<button class="chip" data-g="${s.id}" aria-pressed="${cfg.good.includes(s.id)}">${esc(s.name)}</button>`).join('');
}

function changed() { save(); onChange(); }

export function initPieces(callback: () => void): void {
  onChange = callback;
  const slots = $('slots');

  slots.addEventListener('click', (e) => {
    const t = e.target as Element, h = t.closest<HTMLElement>('[data-head]');
    if (!h || t.closest('.tog')) return;
    const cb = h.querySelector<HTMLInputElement>('.tog')!;
    cb.checked = !cb.checked;
    cb.dispatchEvent(new Event('change', { bubbles: true }));
  });

  slots.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement | HTMLSelectElement, id = t.dataset.slot as SlotId | undefined;
    if (!id) return;
    const sc = cfg.slots[id];
    if (t.dataset.f === 'on') {
      sc.on = (t as HTMLInputElement).checked;
      const card = $(`card-${id}`);
      card.classList.toggle('on', sc.on);
      card.classList.toggle('off', !sc.on);
      renderNeeded();
      renderSlotPicker();
      if (sc.on) { burstAt(t, { n: 16, spread: 60 }); replay(card, 'wake'); }
    } else if (t.dataset.f === 'main') {
      sc.main = t.value as MainId;
      sc.subs = sanitize(sc.main, sc.subs.map((x) => (x === t.value ? '' : x)), cfg.good) as typeof sc.subs;
      rerenderCard(id);
      $(`card-${id}`).querySelector<HTMLElement>('.mainbox .ddb')?.focus();
    } else if (t.dataset.f === 'sub') {
      const i = Number(t.dataset.i);
      sc.subs[i] = t.value as Req;
      rerenderCard(id);
      qsa('.subs .ddb', $(`card-${id}`))[i]?.focus();
    }
    changed();
  });

  $('goodChips').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-g]');
    if (!b) return;
    const g = b.dataset.g as SubId, i = cfg.good.indexOf(g);
    if (i < 0) cfg.good.push(g); else cfg.good.splice(i, 1);
    b.setAttribute('aria-pressed', String(i < 0));
    if (i < 0) burstAt(b, { n: 8, spread: 38, size: 6 });
    for (const id of SLOT_IDS) cfg.slots[id].subs = sanitize(cfg.slots[id].main, cfg.slots[id].subs, cfg.good) as typeof cfg.slots.flor.subs;
    renderCards();
    changed();
  });

  $('kSeg').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-k]');
    if (!b || b.disabled) return;
    cfg.needed = Number(b.dataset.k);
    renderNeeded();
    changed();
  });

  $('slotPick').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-sp]');
    if (b) pickSlot(b.dataset.sp as SlotId);
  });

  // Deslizar la tarjeta para cambiar de pieza (teléfono).
  let x0: number | null = null, y0 = 0;
  slots.addEventListener('touchstart', (e) => {
    if ((e.target as Element).closest('.ddb')) return;
    x0 = e.touches[0]!.clientX; y0 = e.touches[0]!.clientY;
  }, { passive: true });
  slots.addEventListener('touchend', (e) => {
    if (x0 === null || !isMobile()) return;
    const dx = e.changedTouches[0]!.clientX - x0, dy = e.changedTouches[0]!.clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    const i = SLOT_IDS.indexOf(cfg.currentSlot);
    pickSlot(SLOT_IDS[Math.max(0, Math.min(4, i + (dx < 0 ? 1 : -1)))]!);
  }, { passive: true });

  renderSlotPicker();
  renderCards();
  renderNeeded();
  renderGoodChips();
}
