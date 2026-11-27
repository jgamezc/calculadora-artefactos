/**
 * Datos del juego: subestadísticas, piezas, probabilidades de estadística principal y valores.
 * Fuente: datos extraídos por la comunidad (pesos de subestadísticas y probabilidades de principal).
 */

export type SubId = 'HP' | 'ATK' | 'DEF' | 'HPp' | 'ATKp' | 'DEFp' | 'ER' | 'EM' | 'CR' | 'CD';
export type Element = 'Pyro' | 'Hydro' | 'Electro' | 'Cryo' | 'Anemo' | 'Geo' | 'Dendro' | 'Físico';
export type MainId = SubId | 'HEAL' | `D_${Element}`;
export type SlotId = 'flor' | 'pluma' | 'reloj' | 'caliz' | 'tiara';

export interface SubDef { id: SubId; name: string; weight: number }
export interface MainDef { id: MainId; name: string; prob: number }
export interface SlotDef { id: SlotId; name: string; mains: MainDef[] }

export const SUBS: readonly SubDef[] = [
  { id: 'HP', name: 'VIDA', weight: 6 },
  { id: 'ATK', name: 'ATQ', weight: 6 },
  { id: 'DEF', name: 'DEF', weight: 6 },
  { id: 'HPp', name: 'VIDA%', weight: 4 },
  { id: 'ATKp', name: 'ATQ%', weight: 4 },
  { id: 'DEFp', name: 'DEF%', weight: 4 },
  { id: 'ER', name: 'Recarga de Energía', weight: 4 },
  { id: 'EM', name: 'Maestría Elemental', weight: 4 },
  { id: 'CR', name: 'Prob. CRIT', weight: 3 },
  { id: 'CD', name: 'Daño CRIT', weight: 3 },
];

const ELEMENTS: readonly Element[] = ['Pyro', 'Hydro', 'Electro', 'Cryo', 'Anemo', 'Geo', 'Dendro', 'Físico'];

export const SLOTS: readonly SlotDef[] = [
  { id: 'flor', name: 'Flor', mains: [{ id: 'HP', name: 'VIDA', prob: 1 }] },
  { id: 'pluma', name: 'Pluma', mains: [{ id: 'ATK', name: 'ATQ', prob: 1 }] },
  {
    id: 'reloj', name: 'Reloj', mains: [
      { id: 'ATKp', name: 'ATQ%', prob: 0.2666 },
      { id: 'HPp', name: 'VIDA%', prob: 0.2668 },
      { id: 'DEFp', name: 'DEF%', prob: 0.2666 },
      { id: 'ER', name: 'Recarga de Energía', prob: 0.1 },
      { id: 'EM', name: 'Maestría Elemental', prob: 0.1 },
    ],
  },
  {
    id: 'caliz', name: 'Cáliz', mains: [
      { id: 'ATKp', name: 'ATQ%', prob: 0.1925 },
      { id: 'HPp', name: 'VIDA%', prob: 0.1925 },
      { id: 'DEFp', name: 'DEF%', prob: 0.19 },
      { id: 'EM', name: 'Maestría Elemental', prob: 0.025 },
      ...ELEMENTS.map((e): MainDef => ({ id: `D_${e}`, name: `Daño ${e}`, prob: 0.05 })),
    ],
  },
  {
    id: 'tiara', name: 'Tiara', mains: [
      { id: 'CD', name: 'Daño CRIT', prob: 0.1 },
      { id: 'CR', name: 'Prob. CRIT', prob: 0.1 },
      { id: 'ATKp', name: 'ATQ%', prob: 0.22 },
      { id: 'HPp', name: 'VIDA%', prob: 0.22 },
      { id: 'DEFp', name: 'DEF%', prob: 0.22 },
      { id: 'HEAL', name: 'Bono de Curación', prob: 0.1 },
      { id: 'EM', name: 'Maestría Elemental', prob: 0.04 },
    ],
  },
];

export const SLOT_IDS = SLOTS.map((s) => s.id) as readonly SlotId[];
export const slotById = (id: SlotId): SlotDef => SLOTS.find((s) => s.id === id)!;

/** Valor máximo de una tirada de subestadística en un artefacto 5★. Cada tirada vale 70/80/90/100 %. */
export const MAX_ROLL: Record<SubId, number> = {
  HP: 298.75, ATK: 19.45, DEF: 23.15, HPp: 5.83, ATKp: 5.83, DEFp: 7.29, ER: 6.48, EM: 23.31, CR: 3.89, CD: 7.77,
};
export const ROLL_TIERS = [0.7, 0.8, 0.9, 1] as const;

const MAIN_0: Partial<Record<MainId, number>> = { HP: 717, ATK: 47, ATKp: 7.0, HPp: 7.0, DEFp: 8.7, ER: 7.8, EM: 28, CR: 4.7, CD: 9.3, HEAL: 5.4 };
const MAIN_20: Partial<Record<MainId, number>> = { HP: 4780, ATK: 311, ATKp: 46.6, HPp: 46.6, DEFp: 58.3, ER: 51.8, EM: 186.5, CR: 31.1, CD: 62.2, HEAL: 35.9 };

/** Valor de la estadística principal de un 5★ al nivel dado (interpolación lineal entre +0 y +20). */
export function mainValue(id: MainId, level = 0): number {
  const elem = id.startsWith('D_');
  const phys = id === 'D_Físico';
  const lo = elem ? (phys ? 8.7 : 7.0) : MAIN_0[id]!;
  const hi = elem ? (phys ? 58.3 : 46.6) : MAIN_20[id]!;
  return lo + ((hi - lo) * level) / 20;
}

const PCT = new Set<string>(['HPp', 'ATKp', 'DEFp', 'ER', 'CR', 'CD', 'HEAL']);
export const isPercent = (id: MainId): boolean => PCT.has(id) || id.startsWith('D_');

/** EXP acumulada para subir un 5★ a cada tramo. */
export const EXP_TO: Record<number, number> = { 0: 0, 4: 16300, 8: 44725, 12: 87150, 16: 153300, 20: 270475 };

/** Probabilidad de que un artefacto 5★ del dominio/relicario salga con 4 subestadísticas. */
export const P_FOUR_DOMAIN = 0.2;
export const P_FOUR_STRONGBOX = 0.34;

export const NAME_OF: Record<string, string> = Object.fromEntries([
  ...SUBS.map((s) => [s.id, s.name]),
  ...SLOTS.flatMap((s) => s.mains.map((m) => [m.id, m.name])),
]);

/** Orden de presentación de atributos, como en el juego. */
export const STAT_ORDER: readonly string[] = ['HP', 'ATK', 'DEF', 'HPp', 'ATKp', 'DEFp', 'EM', 'ER', 'CR', 'CD', 'HEAL'];
