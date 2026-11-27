import {
  MAX_ROLL, P_FOUR_DOMAIN, P_FOUR_STRONGBOX, ROLL_TIERS, SLOTS, SUBS,
  type MainId, type SlotId, type SubId,
} from './data';
import { pickWeighted, type Rng } from './rng';

export interface SubStat {
  id: SubId;
  value: number;
  /** Mejoras recibidas tras la creación. */
  rolls: number;
  /** Cuarta línea aún inactiva (se activa en +4). */
  inactive: boolean;
}

export type Origin = 'domain' | 'strongbox' | 'generated';

export interface Artifact {
  slot: SlotId;
  main: MainId;
  subs: SubStat[];
  level: number;
  /** Salió con 4 líneas activas. */
  fourLines: boolean;
  /** Pertenece al set buscado. */
  targetSet: boolean;
  origin: Origin;
  /** Vuelta en la que se obtuvo (0 para generadas). */
  run: number;
  /** Obtenido durante los días de esfuerzo extra. */
  extra: boolean;
  /** Cumple el criterio de su pieza. */
  qualifies: boolean;
  /** Consumido por el relicario. */
  consumed: boolean;
}

const rollValue = (id: SubId, rng: Rng) => MAX_ROLL[id] * ROLL_TIERS[Math.floor(rng() * ROLL_TIERS.length)]!;

/** Sortea 4 subestadísticas distintas (sin reemplazo, por peso), excluyendo la principal. */
export function rollSubIds(main: MainId, rng: Rng): SubId[] {
  const pool = SUBS.filter((s) => s.id !== main);
  const out: SubId[] = [];
  for (let i = 0; i < 4; i++) {
    const s = pickWeighted(pool, (x) => x.weight, rng);
    pool.splice(pool.indexOf(s), 1);
    out.push(s.id);
  }
  return out;
}

export function buildArtifact(
  slot: SlotId, main: MainId, ids: SubId[], rng: Rng,
  opts: { origin: Origin; targetSet: boolean; run: number; extra?: boolean; pFour?: number },
): Artifact {
  const fourLines = rng() < (opts.pFour ?? (opts.origin === 'strongbox' ? P_FOUR_STRONGBOX : P_FOUR_DOMAIN));
  return {
    slot, main, level: 0, fourLines, targetSet: opts.targetSet, origin: opts.origin, run: opts.run,
    extra: opts.extra ?? false, qualifies: false, consumed: false,
    subs: ids.map((id, i) => ({ id, value: rollValue(id, rng), rolls: 0, inactive: !fourLines && i === 3 })),
  };
}

/** Artefacto 5★ aleatorio: del dominio (50 % del set buscado) o fabricado en el relicario (100 %). */
export function randomArtifact(rng: Rng, run: number, origin: 'domain' | 'strongbox'): Artifact {
  const slot = SLOTS[Math.floor(rng() * SLOTS.length)]!;
  const main = pickWeighted(slot.mains, (m) => m.prob, rng).id;
  const targetSet = origin === 'strongbox' || rng() < 0.5;
  return buildArtifact(slot.id, main, rollSubIds(main, rng), rng, { origin, targetSet, run });
}

/**
 * Sube un tramo (+4). Si la pieza tiene 3 líneas y está en +0, la mejora activa la cuarta.
 * Devuelve el índice de la subestadística afectada (o -1 si ya está en +20).
 */
export function upgradeTier(a: Artifact, rng: Rng): number {
  if (a.level >= 20) return -1;
  let k: number;
  if (!a.fourLines && a.level === 0) { k = 3; a.subs[3]!.inactive = false; }
  else {
    k = Math.floor(rng() * 4);
    const s = a.subs[k]!;
    s.value += rollValue(s.id, rng);
    s.rolls++;
  }
  a.level += 4;
  return k;
}

export function upgradeToMax(a: Artifact, rng: Rng): void { while (a.level < 20) upgradeTier(a, rng); }

/** Valor Crítico: 2 × Prob. CRIT + Daño CRIT (solo líneas activas). */
export const critValue = (a: Artifact): number =>
  a.subs.reduce((t, s) => t + (s.inactive ? 0 : s.id === 'CR' ? 2 * s.value : s.id === 'CD' ? s.value : 0), 0);

export const goodCount = (a: Artifact, good: readonly SubId[]): number =>
  a.subs.filter((s) => good.includes(s.id)).length;

/** Mejoras equivalentes en subestadísticas buenas (valor / tirada máxima). */
export const goodRolls = (a: Artifact, good: readonly SubId[]): number =>
  a.subs.reduce((t, s) => t + (good.includes(s.id) && !s.inactive ? s.value / MAX_ROLL[s.id] : 0), 0);
