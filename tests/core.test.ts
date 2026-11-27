import { describe, expect, it } from 'vitest';
import { subProbability, feasible, matches, sanitize, type Req } from '../src/core/requirements';
import { solve, cdfAt } from '../src/core/markov';
import { DEFAULT_CONFIG, cloneConfig, normalizeConfig, chancesFor, solveOptions } from '../src/core/config';
import { simulate, qualifies } from '../src/core/simulator';
import { randomArtifact, upgradeToMax, critValue } from '../src/core/artifact';
import { seeded } from '../src/core/rng';
import type { SubId } from '../src/core/data';

const GOOD: SubId[] = ['ATKp', 'ER', 'EM', 'CR', 'CD'];
const TARGETS = [0.5, 0.75, 0.8, 0.9, 0.95, 0.99];

describe('subestadísticas', () => {
  it('reproduce las probabilidades conocidas', () => {
    // Valores calculados en la versión original de la calculadora.
    expect(subProbability('ATKp', ['GOOD', 'GOOD', 'GOOD', ''], GOOD)).toBeCloseTo(0.0838, 3);
    expect(subProbability('HP', [], GOOD)).toBe(1);
  });
  it('las probabilidades de todas las combinaciones suman 1', () => {
    let p = 0;
    for (const n of [0, 1, 2, 3, 4]) {
      const exactly = subProbability('ATKp', Array<Req>(n).fill('GOOD'), GOOD) - subProbability('ATKp', Array<Req>(n + 1).fill('GOOD'), GOOD);
      p += n === 4 ? subProbability('ATKp', Array<Req>(4).fill('GOOD'), GOOD) : exactly;
    }
    expect(p).toBeCloseTo(1, 10);
  });
  it('detecta combinaciones imposibles', () => {
    expect(feasible('CD', ['CRIT', 'CRIT'], GOOD)).toBe(false);
    expect(feasible('ATKp', ['CRIT', 'CRIT'], GOOD)).toBe(true);
    expect(feasible('HP', ['CR', 'CR'], GOOD)).toBe(false);
    expect(feasible('ATKp', ['GOOD', 'GOOD', 'GOOD', 'GOOD', ''], GOOD)).toBe(true);
    expect(feasible('ATKp', ['GOOD', 'GOOD', 'GOOD', 'GOOD', 'GOOD'], GOOD)).toBe(false);
  });
  it('asigna requisitos con emparejamiento', () => {
    expect(matches(['GOOD', 'CRIT'], ['CR', 'ER', 'HP', 'DEF'], GOOD)).toBe(true);
    expect(matches(['GOOD', 'CRIT'], ['CR', 'HP', 'DEF', 'ATK'], GOOD)).toBe(false);
  });
  it('sanitize vacía desde el final', () => {
    expect(sanitize('ATKp', ['GOOD', 'GOOD', 'GOOD', ''], ['CR', 'CD'])).toEqual(['GOOD', 'GOOD', '', '']);
  });
});

describe('cadena de Markov', () => {
  const c = cloneConfig(DEFAULT_CONFIG);
  c.slots.flor.on = false; c.slots.pluma.on = false;

  it('caso de referencia: cualquiera de reloj/cáliz/tiara con 3 buenas, sin relicario', () => {
    c.strongbox = false; c.needed = 1;
    const r = solve(chancesFor(c), solveOptions(c), TARGETS);
    expect(r.percentiles[0]).toBe(135);
    expect(Math.round(r.mean)).toBe(195);
  });
  it('el relicario reduce las vueltas (las 3 piezas)', () => {
    c.needed = 3;
    c.strongbox = false; const no = solve(chancesFor(c), solveOptions(c), [0.5]).percentiles[0]!;
    c.strongbox = true; const yes = solve(chancesFor(c), solveOptions(c), [0.5]).percentiles[0]!;
    expect(yes).toBeLessThan(no);
  });
  it('percentiles monótonos y coherentes con la CDF', () => {
    c.needed = 2; c.strongbox = true;
    const r = solve(chancesFor(c), solveOptions(c), TARGETS);
    for (let i = 1; i < r.percentiles.length; i++) expect(r.percentiles[i]!).toBeGreaterThanOrEqual(r.percentiles[i - 1]!);
    const n = r.percentiles[0]!;
    expect(cdfAt(chancesFor(c), solveOptions(c), n)).toBeGreaterThanOrEqual(0.5);
    expect(cdfAt(chancesFor(c), solveOptions(c), n - 1)).toBeLessThan(0.5);
  });
  it('coincide con Monte Carlo (simulador real)', () => {
    c.needed = 1; c.strongbox = true; c.extraDays = 0;
    const exact = solve(chancesFor(c), solveOptions(c), [0.5]).mean;
    const rng = seeded(42); let sum = 0; const N = 600;
    for (let i = 0; i < N; i++) sum += simulate(c, rng)!.runs;
    expect(sum / N).toBeGreaterThan(exact * 0.9);
    expect(sum / N).toBeLessThan(exact * 1.1);
  }, 60_000);
});

describe('configuración', () => {
  it('repara entradas inválidas sin lanzar', () => {
    expect(normalizeConfig(null)).toEqual(DEFAULT_CONFIG);
    const c = normalizeConfig({ version: 1, needed: 99, perRun: 'x', slots: { tiara: { on: true, main: 'CD', subs: ['CRIT', 'CRIT', 'nope', ''] } } });
    expect(c.needed).toBe(5);
    expect(c.perRun).toBe(DEFAULT_CONFIG.perRun);
    expect(c.slots.tiara.subs).toEqual(['CRIT', '', '', '']);
  });
  it('migra el formato de la versión de un solo archivo', () => {
    const c = normalizeConfig({ k: 3, src: '1', per: 1.1, rpr: 40, rpd: 200, box: false, xdays: 5, all: true, cvp: true, auto: true, cur: 'tiara', good: ['CR'], slots: {} });
    expect([c.needed, c.setShare, c.perRun, c.resinPerRun, c.resinPerDay, c.strongbox, c.extraDays, c.upgradeAll, c.prioritizeCV, c.autoUpgradeEquipped, c.currentSlot])
      .toEqual([3, 1, 1.1, 40, 200, false, 5, true, true, true, 'tiara']);
  });
});

describe('simulador', () => {
  it('es reproducible con semilla', () => {
    const a = simulate(DEFAULT_CONFIG, seeded(7))!, b = simulate(DEFAULT_CONFIG, seeded(7))!;
    expect(a.runs).toBe(b.runs);
    expect(a.artifacts.length).toBe(b.artifacts.length);
  });
  it('cumple el criterio y completa las piezas faltantes', () => {
    const c = cloneConfig(DEFAULT_CONFIG); c.needed = 3;
    const s = simulate(c, seeded(3))!;
    expect(s.completed).toBe(true);
    const slots = new Set(s.artifacts.filter((a) => a.qualifies && !a.consumed).map((a) => a.slot));
    expect(slots.size).toBeGreaterThanOrEqual(3);
    for (const a of s.artifacts.filter((x) => x.qualifies)) expect(qualifies(a, c)).toBe(true);
  });
  it('el relicario consume artefactos de 3 en 3', () => {
    const c = cloneConfig(DEFAULT_CONFIG); c.needed = 5;
    const s = simulate(c, seeded(11))!;
    const consumed = s.artifacts.filter((a) => a.consumed).length;
    expect(consumed % 3).toBe(0);
    expect(consumed / 3).toBeGreaterThanOrEqual(s.crafted);
  });
  it('subir a +20 da 5 mejoras (4 líneas) o 4 mejoras + activación (3 líneas)', () => {
    const rng = seeded(5);
    for (let i = 0; i < 200; i++) {
      const a = randomArtifact(rng, 1, 'domain'); upgradeToMax(a, rng);
      const rolls = a.subs.reduce((t, s) => t + s.rolls, 0);
      expect(rolls).toBe(a.fourLines ? 5 : 4);
      expect(a.subs.every((s) => !s.inactive)).toBe(true);
      expect(critValue(a)).toBeGreaterThanOrEqual(0);
    }
  });
});
