import { SUBS, type MainId, type SubId } from './data';

/**
 * Requisito de un espacio de subestadística:
 *  ''      → no importa
 *  'GOOD'  → cualquiera de las marcadas como buenas
 *  'CRIT'  → Prob. CRIT o Daño CRIT
 *  SubId   → esa subestadística concreta
 */
export type Req = '' | 'GOOD' | 'CRIT' | SubId;

const CRIT_SET: ReadonlySet<SubId> = new Set<SubId>(['CR', 'CD']);

export function reqSet(r: Req, good: readonly SubId[]): ReadonlySet<SubId> | null {
  if (r === 'GOOD') return new Set(good);
  if (r === 'CRIT') return CRIT_SET;
  if (r) return new Set([r]);
  return null;
}

/**
 * ¿Se pueden asignar subestadísticas distintas de `pool` a cada requisito?
 * Emparejamiento bipartito (caminos aumentantes). Cada requisito necesita una subestadística diferente.
 */
export function canAssign(reqs: ReadonlyArray<ReadonlySet<SubId>>, pool: readonly SubId[]): boolean {
  const owner = new Map<SubId, number>();
  const tryReq = (r: number, seen: Set<SubId>): boolean => {
    for (const s of pool) {
      if (!reqs[r]!.has(s) || seen.has(s)) continue;
      seen.add(s);
      const o = owner.get(s);
      if (o === undefined || tryReq(o, seen)) { owner.set(s, r); return true; }
    }
    return false;
  };
  for (let r = 0; r < reqs.length; r++) if (!tryReq(r, new Set())) return false;
  return true;
}

const toSets = (reqs: readonly Req[], good: readonly SubId[]) =>
  reqs.map((r) => reqSet(r, good)).filter((x): x is ReadonlySet<SubId> => x !== null);

/** ¿Es posible cumplir estos requisitos con la estadística principal dada? */
export function feasible(main: MainId, reqs: readonly Req[], good: readonly SubId[]): boolean {
  const pool = SUBS.map((s) => s.id).filter((id) => id !== main);
  return canAssign(toSets(reqs, good), pool);
}

/** ¿Las subestadísticas `ids` de un artefacto cumplen los requisitos? */
export function matches(reqs: readonly Req[], ids: readonly SubId[], good: readonly SubId[]): boolean {
  return canAssign(toSets(reqs, good), ids);
}

/** Vacía espacios (empezando por el último) hasta que los requisitos sean factibles. Devuelve una copia. */
export function sanitize(main: MainId, reqs: readonly Req[], good: readonly SubId[]): Req[] {
  const out = [...reqs];
  for (let i = out.length - 1; i >= 0 && !feasible(main, out, good); i--) if (out[i]) out[i] = '';
  return out;
}

/**
 * Probabilidad exacta de que las 4 subestadísticas iniciales de un artefacto (sorteadas sin reemplazo
 * según su peso, excluyendo la principal) cumplan los requisitos.
 */
export function subProbability(main: MainId, reqs: readonly Req[], good: readonly SubId[]): number {
  const sets = toSets(reqs, good);
  if (!sets.length) return 1;
  const pool = SUBS.filter((s) => s.id !== main);
  const used = new Array<boolean>(pool.length).fill(false);
  const chosen: SubId[] = [];
  let total = 0;
  const rec = (prob: number) => {
    if (chosen.length === 4) { if (canAssign(sets, chosen)) total += prob; return; }
    let w = 0;
    for (let i = 0; i < pool.length; i++) if (!used[i]) w += pool[i]!.weight;
    for (let i = 0; i < pool.length; i++) {
      if (used[i]) continue;
      used[i] = true; chosen.push(pool[i]!.id);
      rec((prob * pool[i]!.weight) / w);
      chosen.pop(); used[i] = false;
    }
  };
  rec(1);
  return total;
}
