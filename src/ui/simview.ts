import { MAX_ROLL, NAME_OF, ROLL_TIERS, SLOTS, SLOT_IDS, STAT_ORDER, mainValue, slotById, type SlotId } from '../core/data';
import { critValue, upgradeTier, upgradeToMax, type Artifact } from '../core/artifact';
import { RUN_CAP, bestFor, simulate, type SimResult } from '../core/simulator';
import { activeSlots } from '../core/config';
import { cfg } from './store';
import { $, fmt1, fmtDays, fmtInt, fmtStat, isMobile, isSheet, qsa, reducedMotion, replay, sleep } from './dom';
import { burstAt, moveIndicator } from './fx';

const STARS = '<i>★</i>'.repeat(5);
type Filter = 'all' | 'q' | 'set' | 'box' | 'ex';

let sim: SimResult | null = null;
let filter: Filter = 'all';
let list: Artifact[] = [];
let shown = 0;
let selected: Artifact | null = null;
let busy = false;

const placeholderCount = () => (isMobile() ? 20 : 90);
const inTargetSet = (a: Artifact) => a.targetSet || cfg.setShare === 1;
const best = (id: SlotId) => (sim ? bestFor(sim, id, cfg) : null);

/** Clase de color de un artefacto (igual en la casilla y en la ficha). */
function tone(a: Artifact): string {
  if (a.origin === 'generated') return 'gen';
  if (a.extra) return 'ex';
  if (a.origin === 'strongbox') return 'bx';
  return inTargetSet(a) ? '' : 'other';
}
const detailTone: Record<string, string> = { gen: 'gna', ex: 'exa', bx: 'bxa', other: 'ota', '': '' };

function tile(a: Artifact, i: number, anim: boolean, extraAttr = ''): string {
  const t = tone(a);
  const cls = ['it', a.origin === 'generated' ? 'gen' : a.qualifies ? 'q' : '', a.origin === 'strongbox' ? 'bx' : '', a.extra ? 'ex' : '', t === 'other' ? 'other' : '', a === selected ? 'sel' : '', anim ? 'new' : ''].filter(Boolean).join(' ');
  return `<div class="${cls}" data-i="${i}"${extraAttr} style="${anim ? `animation-delay:${Math.min(i, 40) * 12}ms` : ''}" title="${slotById(a.slot).name}"><div class="im"><svg viewBox="0 0 100 100"><use href="#g-${a.slot}"/></svg></div><div class="lv">+${a.level}</div></div>`;
}

// ---------- inventario ----------
function passes(a: Artifact): boolean {
  if (a.consumed) return false;
  switch (filter) {
    case 'q': return a.qualifies;
    case 'box': return a.origin === 'strongbox';
    case 'ex': return a.extra;
    case 'set': return inTargetSet(a);
    default: return true;
  }
}

function renderInventory(anim: boolean) {
  list = sim ? sim.artifacts.filter(passes) : [];
  $('invCnt').textContent = sim ? `${fmtInt(list.length)} ${list.length === 1 ? 'artefacto' : 'artefactos'}` : '';
  shown = 0;
  $('invGrid').innerHTML = !sim || !list.length ? '<div class="cell"></div>'.repeat(placeholderCount()) : '';
  loadMore(anim);
}

function loadMore(anim = false) {
  const g = $('invGrid'), end = Math.min(list.length, shown + 240);
  if (shown >= end) return;
  const ph = end === list.length && end < placeholderCount() ? '<div class="cell"></div>'.repeat(placeholderCount() - end) : '';
  g.insertAdjacentHTML('beforeend', list.slice(shown, end).map((a, j) => tile(a, shown + j, anim && shown === 0)).join('') + ph);
  shown = end;
}

function setFilter(f: Filter) {
  filter = f;
  for (const x of qsa('[data-f]', $('invTabs'))) x.setAttribute('aria-pressed', String(x.dataset.f === f));
  moveIndicator($('invTabs'));
}

function syncFilterTabs() {
  const tabs = $('invTabs');
  const ex = tabs.querySelector<HTMLElement>('[data-f=ex]')!, bx = tabs.querySelector<HTMLElement>('[data-f=box]')!;
  ex.hidden = !(sim && sim.extraRuns);
  bx.hidden = !cfg.strongbox;
  if ((ex.hidden && filter === 'ex') || (bx.hidden && filter === 'box')) setFilter('all');
}

// ---------- mejor equipamiento ----------
function renderBest() {
  if (!$('totals').hidden) renderTotals();
  $('bestRow').innerHTML = SLOTS.map((s) => {
    const b = best(s.id);
    return b
      ? `<div class="bs" data-slot="${s.id}">${tile(b, -1, false)}<div class="tx"><strong>${s.name}</strong><span>VC ${fmt1(critValue(b))}</span></div></div>`
      : `<div class="bs none"><div class="it ghost" style="width:58px;flex:none"><div class="im"><svg viewBox="0 0 100 100"><use href="#g-${s.id}"/></svg></div><div class="lv">—</div></div><div class="tx"><strong>${s.name}</strong></div></div>`;
  }).join('');
}

// ---------- ficha ----------
function subLi(a: Artifact, i: number, newPip = false): string {
  const s = a.subs[i]!;
  const pips = s.inactive ? '<span class="pend">Se activa en +4</span>'
    : s.rolls ? `<span class="pips">${Array.from({ length: s.rolls }, (_, j) => `<i${newPip && j === s.rolls - 1 ? ' class="nw"' : ''}></i>`).join('')}</span>` : '';
  return `<li data-k="${i}" class="${cfg.good.includes(s.id) ? 'g' : ''}${s.inactive ? ' off' : ''}"><span>${NAME_OF[s.id]}</span><span class="v">+${fmtStat(s.id, s.value)}</span>${pips}</li>`;
}

function renderDetail(anim = true) {
  const a = selected, el = $('detail');
  if (!a) {
    const icon = (SLOT_IDS.find((id) => cfg.slots[id].on) ?? 'reloj');
    el.innerHTML = `<div class="ghostcard"><div class="gh"><svg viewBox="0 0 100 100"><use href="#g-${icon}"/></svg></div><div class="gb"><i></i><i></i><i></i><i></i></div></div>`;
    return;
  }
  const slot = slotById(a.slot), mainName = NAME_OF[a.main]!;
  const badges = (a.origin === 'generated' ? '<span class="genb">Generada</span>' : a.origin === 'strongbox' ? '<span class="bxb">Relicario</span>' : '')
    + (a.extra ? '<span class="exb">Esfuerzo extra</span>' : '') + (a.qualifies && a.origin !== 'generated' ? '<span class="okb">Cumple</span>' : '');
  el.innerHTML = `<article class="art on ${detailTone[tone(a)]}"><header><div class="hd"><span class="nm">${slot.name}</span>${badges}</div>
  <div class="mn">${mainName}</div><div class="mv" id="dMain">${fmtStat(a.main, mainValue(a.main, a.level))}</div><span class="stars">${STARS}</span>
  <svg class="glyph" viewBox="0 0 100 100" aria-hidden="true"><use href="#g-${a.slot}"/></svg></header>
  <div class="body"><div class="lvrow"><span class="lvtag" id="dLv">+${a.level}</span><div class="lvbar"><i id="dBar" style="width:${a.level === 20 ? 100 : 0}%"></i></div><span class="vc">VC <b id="dCv">${fmt1(critValue(a))}</b></span></div>
  <ul id="dSubs">${a.subs.map((_, i) => subLi(a, i)).join('')}</ul>
  <div class="ups">${a.level < 20 ? `<button class="up" id="upOne">Subir a +${a.level + 4}</button><button class="up alt" id="upAll">Hasta +20</button>` : ''}</div></div></article>`;
  if (anim && !reducedMotion()) el.firstElementChild?.classList.add('swapin');
}

function tweenText(el: Element, from: number, to: number, f: (v: number) => string, ms: number): Promise<void> {
  return new Promise((res) => {
    if (reducedMotion()) { el.textContent = f(to); res(); return; }
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3;
      el.textContent = f(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}

/** Anima un tramo de mejora (+4) como en el juego: la barra se llena una vez por nivel. */
async function animateTier(a: Artifact) {
  const from = a.level, to = from + 4, lv = $('dLv'), bar = $('dBar'), rm = reducedMotion();
  for (let l = from + 1; l <= to; l++) {
    if (!rm) { bar.style.transition = 'width 85ms cubic-bezier(.4,0,.6,1)'; bar.style.width = '100%'; await sleep(88); }
    lv.textContent = `+${l}`;
    replay(lv, 'tick');
    $('dMain').textContent = fmtStat(a.main, mainValue(a.main, l));
    bar.style.transition = 'none';
    bar.style.width = l === 20 ? '100%' : '0%';
    void bar.offsetWidth;
    if (!rm && l < to) await sleep(12);
  }
  const before = a.subs.map((s) => s.value);
  const k = upgradeTier(a, Math.random);
  const li = $('dSubs').querySelector(`[data-k="${k}"]`)!;
  li.outerHTML = subLi(a, k, true);
  const fresh = $('dSubs').querySelector(`[data-k="${k}"]`)!;
  fresh.classList.add('hit');
  lv.classList.add('pulse');
  if (before[k] !== a.subs[k]!.value) {
    await tweenText(fresh.querySelector('.v')!, before[k]!, a.subs[k]!.value, (v) => `+${fmtStat(a.subs[k]!.id, v)}`, 240);
  } else fresh.classList.add('wake');
  $('dCv').textContent = fmt1(critValue(a));
  for (const x of qsa('#invGrid .it.sel .lv')) x.textContent = `+${a.level}`;
  burstAt(lv, { n: 12, spread: 46, size: 6 });
  replay($('dMain'), 'flash');
  await sleep(rm ? 0 : 150);
  lv.classList.remove('pulse');
}

async function upgrade(all: boolean) {
  if (busy || !selected) return;
  busy = true;
  const a = selected;
  for (const b of qsa<HTMLButtonElement>('.ups .up')) b.disabled = true;
  do { await animateTier(a); if (all && a.level < 20) await sleep(reducedMotion() ? 0 : 90); } while (all && a.level < 20 && selected === a);
  busy = false;
  if (selected === a) renderDetail(false);
  renderBest();
  const idx = list.indexOf(a), lvl = $('invGrid').querySelector(`.it[data-i="${idx}"] .lv`);
  if (lvl) lvl.textContent = `+${a.level}`;
}

// ---------- totales ----------
function renderTotals() {
  const set = SLOTS.map((s) => best(s.id)), acc: Record<string, number> = {};
  for (const a of set) if (a) {
    acc[a.main] = (acc[a.main] ?? 0) + mainValue(a.main, a.level);
    for (const s of a.subs) if (!s.inactive) acc[s.id] = (acc[s.id] ?? 0) + s.value;
  }
  const order = (k: string) => { const i = STAT_ORDER.indexOf(k); return i < 0 ? 99 : i; };
  const keys = Object.keys(acc).sort((x, y) => order(x) - order(y));
  const tcv = 2 * (acc.CR ?? 0) + (acc.CD ?? 0);
  $('totals').innerHTML = `<h3 class="tth">Totales</h3><div class="mini">${set.map((a, i) => (a ? tile(a, -1, false, ` data-slot="${SLOTS[i]!.id}"`) : '<div class="ph"></div>')).join('')}</div>
  <ul>${keys.map((k) => `<li class="${(cfg.good as string[]).includes(k) ? 'g' : ''}"><span>${NAME_OF[k]}</span><b>${fmtStat(k as never, acc[k]!)}</b></li>`).join('')}</ul>
  <div class="cvt"><span>Valor Crítico total</span><b>${fmt1(tcv)}</b></div>`;
}

function showSide(which: 'art' | 'tot') {
  $('totBtn').setAttribute('aria-pressed', String(which === 'tot'));
  $('detail').hidden = which !== 'art';
  $('totals').hidden = which !== 'tot';
  if (which === 'tot') renderTotals();
}

// ---------- hoja inferior (pantallas pequeñas) ----------
function openSheet() { if (!isSheet()) return; $('side').classList.add('open'); $('scrim').classList.add('on'); }
export function closeSheet() { $('side').classList.remove('open'); $('scrim').classList.remove('on'); }

function select(a: Artifact) {
  selected = a;
  for (const y of qsa('#invGrid .it.sel')) y.classList.remove('sel');
  renderDetail();
  showSide('art');
  openSheet();
}

// ---------- resumen ----------
function renderStats() {
  const box = $('simStats');
  if (!sim) { box.innerHTML = ['vueltas', 'artefactos', 'resina', 'días'].map((s) => `<div class="stat dim"><b>—</b><span>${s}</span></div>`).join(''); return; }
  const items: Array<[string, string]> = [
    [fmtInt(sim.runs), 'vueltas'],
    [fmtInt(sim.domainDrops), 'artefactos'],
    ...(sim.crafted ? [[fmtInt(sim.crafted), 'del relicario'] as [string, string]] : []),
    [fmtInt(sim.runs * cfg.resinPerRun), 'resina'],
    [fmtDays((sim.runs * cfg.resinPerRun) / cfg.resinPerDay), 'días'],
  ];
  if (sim.luck !== null) items.push([`${Math.round(sim.luck * 100)}%`, 'de jugadores con peor suerte']);
  if (sim.extraRuns) items.push([`+${fmtInt(sim.extraRuns)}`, `vueltas extra · ${fmtInt(sim.extraItems)} artefactos`]);
  box.innerHTML = (sim.completed ? '' : `<div class="stat warn"><b>Sin completar</b><span>tope de ${fmtInt(RUN_CAP)} vueltas</span></div>`)
    + items.map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join('');
}

export function renderSim(anim = false): void {
  syncFilterTabs();
  renderStats();
  renderBest();
  renderInventory(anim);
  if (sim && !selected) selected = SLOTS.map((s) => best(s.id)).find(Boolean) ?? sim.artifacts.find((x) => !x.consumed) ?? null;
  renderDetail();
}

/** Reacciones a cambios de ajustes que afectan a una simulación ya hecha. */
export function onSimSettingChanged(kind: 'upgradeAll' | 'prioritizeCV' | 'autoUpgrade' | 'strongbox'): void {
  if (!sim || busy) { syncFilterTabs(); return; }
  if (kind === 'upgradeAll' && cfg.upgradeAll) {
    for (const a of sim.artifacts) if (!a.consumed) upgradeToMax(a, Math.random);
    for (const g of Object.values(sim.generated)) if (g) upgradeToMax(g, Math.random);
  }
  if (kind === 'autoUpgrade' && cfg.autoUpgradeEquipped) for (const id of SLOT_IDS) { const b = best(id); if (b) upgradeToMax(b, Math.random); }
  if (kind === 'strongbox') { syncFilterTabs(); renderInventory(false); return; }
  renderBest();
  renderInventory(false);
  renderDetail(false);
}

export function initSimView(): void {
  $('simGo').addEventListener('click', () => {
    const b = $<HTMLButtonElement>('simGo');
    if (b.disabled || !activeSlots(cfg).length) return;
    b.disabled = true;
    $('simGoTxt').textContent = 'Simulando…';
    setTimeout(() => {
      sim = simulate(cfg);
      selected = null;
      renderSim(true);
      requestAnimationFrame(() => {
        moveIndicator($('invTabs'));
        for (const x of qsa('#bestRow .bs[data-slot] .it')) burstAt(x, { n: 8, spread: 36, size: 5 });
      });
      b.disabled = false;
      $('simGoTxt').textContent = 'Simular de nuevo';
    }, 40);
  });

  $('invGrid').addEventListener('click', (e) => {
    const x = (e.target as Element).closest<HTMLElement>('.it[data-i]');
    if (!x || busy) return;
    const a = list[Number(x.dataset.i)];
    if (!a) return;
    select(a);
    x.classList.add('sel');
  });
  $('invGrid').addEventListener('scroll', (e) => {
    const g = e.target as HTMLElement;
    if (g.scrollTop + g.clientHeight > g.scrollHeight - 300) loadMore();
  });
  addEventListener('scroll', () => {
    if (isMobile() && sim && $('invGrid').getBoundingClientRect().bottom < innerHeight + 400) loadMore();
  }, { passive: true });

  $('invTabs').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-f]');
    if (!b) return;
    setFilter(b.dataset.f as Filter);
    renderInventory(true);
  });
  $('bestRow').addEventListener('click', (e) => {
    const x = (e.target as Element).closest<HTMLElement>('.bs[data-slot]');
    if (!x || busy) return;
    const b = best(x.dataset.slot as SlotId);
    if (b) select(b);
  });
  $('totals').addEventListener('click', (e) => {
    const x = (e.target as Element).closest<HTMLElement>('.it[data-slot]');
    if (!x || busy) return;
    const b = best(x.dataset.slot as SlotId);
    if (b) { selected = b; renderDetail(); showSide('art'); }
  });
  $('totBtn').addEventListener('click', () => {
    if (!sim || busy) return;
    if (!$('totals').hidden && !isSheet()) { showSide('art'); return; }
    showSide('tot');
    openSheet();
  });
  $('detail').addEventListener('click', (e) => {
    const id = (e.target as Element).id;
    if (id === 'upOne') void upgrade(false);
    else if (id === 'upAll') void upgrade(true);
  });
  $('sheetX').addEventListener('click', closeSheet);
  $('scrim').addEventListener('click', closeSheet);
  matchMedia('(max-width:900px),(max-height:640px)').addEventListener('change', (e) => { if (!e.matches) closeSheet(); });

  renderSim(false);
}

// Evita que el árbol de módulos elimine constantes usadas solo en tipos.
void MAX_ROLL; void ROLL_TIERS;
