import { SLOTS, SLOT_IDS, SUBS, type MainId, type SlotId, type SubId } from './data';
import { sanitize, subProbability, type Req } from './requirements';
import type { Chances, SolveOptions } from './markov';

export interface SlotConfig { on: boolean; main: MainId; subs: [Req, Req, Req, Req] }

export interface Config {
  version: 1;
  slots: Record<SlotId, SlotConfig>;
  good: SubId[];
  /** Artefactos requeridos (1..5). */
  needed: number;
  /** 0,5 = solo el set buscado; 1 = cualquiera de los dos sets. */
  setShare: 0.5 | 1;
  perRun: number;
  resinPerRun: number;
  resinPerDay: number;
  strongbox: boolean;
  extraDays: number;
  upgradeAll: boolean;
  prioritizeCV: boolean;
  autoUpgradeEquipped: boolean;
  /** Pieza visible en la vista móvil. */
  currentSlot: SlotId;
}

export const DEFAULT_CONFIG: Config = {
  version: 1,
  slots: {
    flor: { on: true, main: 'HP', subs: ['GOOD', 'GOOD', '', ''] },
    pluma: { on: true, main: 'ATK', subs: ['GOOD', 'GOOD', '', ''] },
    reloj: { on: true, main: 'ATKp', subs: ['GOOD', 'GOOD', 'GOOD', ''] },
    caliz: { on: true, main: 'ATKp', subs: ['GOOD', 'GOOD', 'GOOD', ''] },
    tiara: { on: true, main: 'CD', subs: ['GOOD', 'GOOD', 'GOOD', ''] },
  },
  good: ['ATKp', 'ER', 'EM', 'CR', 'CD'],
  needed: 1,
  setShare: 0.5,
  perRun: 1.065,
  resinPerRun: 20,
  resinPerDay: 180,
  strongbox: true,
  extraDays: 0,
  upgradeAll: false,
  prioritizeCV: false,
  autoUpgradeEquipped: false,
  currentSlot: 'flor',
};

export const cloneConfig = (c: Config): Config => JSON.parse(JSON.stringify(c)) as Config;

const SUB_IDS = new Set<string>(SUBS.map((s) => s.id));
const isReq = (x: unknown): x is Req => x === '' || x === 'GOOD' || x === 'CRIT' || (typeof x === 'string' && SUB_IDS.has(x));
const num = (x: unknown, def: number, min: number, max = Infinity) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def;
const bool = (x: unknown, def: boolean) => (typeof x === 'boolean' ? x : def);

/** Valida y repara una configuración desconocida (p. ej. de localStorage). Nunca lanza. */
export function normalizeConfig(raw: unknown): Config {
  const c = cloneConfig(DEFAULT_CONFIG);
  if (!raw || typeof raw !== 'object') return c;
  const r = raw as Record<string, any>;
  // Formato antiguo (v0 de la página de un solo archivo): k, src, per, rpr, rpd, box, xdays, all, cvp, auto, cur
  const legacy = r.version === undefined;
  const g = Array.isArray(r.good) ? r.good.filter((x: unknown) => typeof x === 'string' && SUB_IDS.has(x)) : null;
  if (g) c.good = g as SubId[];
  for (const s of SLOTS) {
    const src = r.slots?.[s.id];
    if (!src || typeof src !== 'object') continue;
    const main = s.mains.some((m) => m.id === src.main) ? (src.main as MainId) : c.slots[s.id].main;
    const subs = Array.isArray(src.subs) ? [0, 1, 2, 3].map((i) => (isReq(src.subs[i]) ? src.subs[i] : '')) : c.slots[s.id].subs;
    c.slots[s.id] = { on: bool(src.on, true), main, subs: subs.map((x) => (x === main ? '' : x)) as SlotConfig['subs'] };
  }
  c.needed = Math.round(num(legacy ? r.k : r.needed, 1, 1, 5));
  const share = legacy ? Number(r.src) : r.setShare;
  c.setShare = share === 1 ? 1 : 0.5;
  c.perRun = num(legacy ? r.per : r.perRun, c.perRun, 1, 2);
  c.resinPerRun = num(legacy ? r.rpr : r.resinPerRun, c.resinPerRun, 1);
  c.resinPerDay = num(legacy ? r.rpd : r.resinPerDay, c.resinPerDay, 1);
  c.strongbox = bool(legacy ? r.box : r.strongbox, true);
  c.extraDays = Math.round(num(legacy ? r.xdays : r.extraDays, 0, 0));
  c.upgradeAll = bool(legacy ? r.all : r.upgradeAll, false);
  c.prioritizeCV = bool(legacy ? r.cvp : r.prioritizeCV, false);
  c.autoUpgradeEquipped = bool(legacy ? r.auto : r.autoUpgradeEquipped, false);
  const cur = legacy ? r.cur : r.currentSlot;
  c.currentSlot = SLOT_IDS.includes(cur) ? cur : 'flor';
  for (const s of SLOT_IDS) c.slots[s].subs = sanitize(c.slots[s].main, c.slots[s].subs, c.good) as SlotConfig['subs'];
  c.needed = Math.min(c.needed, Math.max(1, activeSlots(c).length));
  return c;
}

export const activeSlots = (c: Config): SlotId[] => SLOT_IDS.filter((id) => c.slots[id].on);

/** Probabilidad (por artefacto del set) de obtener esta pieza cumpliendo sus requisitos. */
export function slotChance(c: Config, id: SlotId): number {
  const def = SLOTS.find((s) => s.id === id)!, sc = c.slots[id];
  const main = def.mains.find((m) => m.id === sc.main) ?? def.mains[0]!;
  return 0.2 * main.prob * subProbability(main.id, sc.subs, c.good);
}

export function chancesFor(c: Config): Chances {
  const base = activeSlots(c).map((id) => slotChance(c, id));
  return { domain: base.map((x) => x * c.setShare), strongbox: base };
}

export const solveOptions = (c: Config): SolveOptions => ({
  needed: c.needed, pTwo: Math.max(0, c.perRun - 1), strongbox: c.strongbox,
});
