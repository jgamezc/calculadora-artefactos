import { SLOTS, SLOT_IDS, type SlotId } from './data';
import {
  buildArtifact, critValue, goodCount, goodRolls, randomArtifact, rollSubIds, upgradeToMax, type Artifact,
} from './artifact';
import { feasible, matches } from './requirements';
import { activeSlots, chancesFor, solveOptions, type Config } from './config';
import { cdfAt } from './markov';
import { defaultRng, type Rng } from './rng';

export const RUN_CAP = 100_000;

export interface SimResult {
  /** Inventario, del más reciente al más antiguo (incluye los consumidos por el relicario). */
  artifacts: Artifact[];
  /** Vueltas hasta cumplir el criterio (sin contar días extra). */
  runs: number;
  extraRuns: number;
  domainDrops: number;
  crafted: number;
  extraItems: number;
  completed: boolean;
  /** Fracción de jugadores que habrían necesitado más vueltas (null si no se completó). */
  luck: number | null;
  /** Piezas generadas para completar el equipamiento cuando no salió ninguna que cumpla. */
  generated: Partial<Record<SlotId, Artifact | null>>;
}

export function qualifies(a: Artifact, c: Config): boolean {
  const sc = c.slots[a.slot];
  return sc.on && a.main === sc.main && (c.setShare === 1 || a.targetSet) && matches(sc.subs, a.subs.map((s) => s.id), c.good);
}

/** Puntuación para elegir la mejor pieza de cada hueco. */
export function rankScore(a: Artifact, c: Config): number {
  const base = c.upgradeAll ? goodRolls(a, c.good) : goodCount(a, c.good) * 100 + (a.fourLines ? 10 : 0) + goodRolls(a, c.good);
  return (c.prioritizeCV ? critValue(a) * 1e4 : 0) + base;
}

export function bestFor(sim: SimResult, slot: SlotId, c: Config): Artifact | null {
  let best: Artifact | null = null, score = -1;
  for (const a of sim.artifacts) {
    if (!a.qualifies || a.consumed || a.slot !== slot) continue;
    const s = rankScore(a, c);
    if (s > score) { score = s; best = a; }
  }
  return best ?? sim.generated[slot] ?? null;
}

/** Genera una pieza que cumple el criterio de su hueco (para completar el equipamiento). */
export function generateQualifying(c: Config, slot: SlotId, rng: Rng): Artifact | null {
  const def = SLOTS.find((s) => s.id === slot)!, sc = c.slots[slot];
  const main = (def.mains.find((m) => m.id === sc.main) ?? def.mains[0]!).id;
  if (!feasible(main, sc.subs, c.good)) return null;
  for (let tries = 0; tries < 200_000; tries++) {
    const ids = rollSubIds(main, rng);
    if (!matches(sc.subs, ids, c.good)) continue;
    const a = buildArtifact(slot, main, ids, rng, { origin: 'generated', targetSet: true, run: 0 });
    a.qualifies = true;
    return a;
  }
  return null;
}

/** Simula vueltas al dominio hasta cumplir el criterio (y los días extra configurados). */
export function simulate(c: Config, rng: Rng = defaultRng): SimResult | null {
  const act = activeSlots(c);
  if (!act.length) return null;
  const got = new Set<SlotId>(), arts: Artifact[] = [], fodder: Artifact[] = [];
  let run = 0, crafted = 0;
  const pTwo = Math.max(0, c.perRun - 1);

  const add = (a: Artifact) => {
    a.qualifies = qualifies(a, c);
    arts.push(a);
    if (a.qualifies) got.add(a.slot);
    else if (c.strongbox) fodder.push(a);
  };
  const step = (extra: boolean) => {
    run++;
    const drops = rng() < pTwo ? 2 : 1;
    for (let i = 0; i < drops; i++) {
      const a = randomArtifact(rng, run, 'domain'); a.extra = extra; add(a);
      while (fodder.length >= 3) {
        for (const f of fodder.splice(0, 3)) f.consumed = true;
        const s = randomArtifact(rng, run, 'strongbox'); s.extra = extra;
        if (!extra) crafted++;
        add(s);
      }
    }
  };

  while (got.size < c.needed && run < RUN_CAP) step(false);
  const runs = run, completed = got.size >= c.needed;
  const extraRuns = completed ? Math.round((c.extraDays * c.resinPerDay) / c.resinPerRun) : 0;
  for (let i = 0; i < extraRuns; i++) step(true);

  const sim: SimResult = {
    artifacts: arts.reverse(),
    runs, extraRuns, crafted, completed,
    domainDrops: arts.filter((a) => a.origin === 'domain' && !a.extra).length,
    extraItems: arts.filter((a) => a.extra).length,
    luck: completed ? 1 - cdfAt(chancesFor(c), solveOptions(c), runs - 1) : null,
    generated: {},
  };

  if (c.upgradeAll) for (const a of sim.artifacts) if (!a.consumed) upgradeToMax(a, rng);
  for (const id of SLOT_IDS) if (!bestFor(sim, id, c)) {
    const g = generateQualifying(c, id, rng);
    if (g && c.upgradeAll) upgradeToMax(g, rng);
    sim.generated[id] = g;
  }
  if (c.autoUpgradeEquipped) for (const id of SLOT_IDS) { const b = bestFor(sim, id, c); if (b) upgradeToMax(b, rng); }
  return sim;
}
