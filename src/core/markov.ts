/**
 * Cálculo exacto (cadena de Markov) del número de vueltas al dominio necesarias.
 *
 * Estado = (subconjunto de piezas ya conseguidas, artefactos esperando en el relicario 0..2).
 * Cada vuelta da 1 artefacto 5★, o 2 con probabilidad `pTwo`.
 */

type Vec = Float64Array<ArrayBufferLike>;
type Matrix = Vec[];

export interface Chances {
  /** Probabilidad, por artefacto del dominio, de que cumpla cada pieza activa. */
  domain: readonly number[];
  /** Igual, para un artefacto fabricado en el relicario (siempre del set buscado). */
  strongbox: readonly number[];
}

export interface SolveOptions {
  /** Cuántas piezas distintas deben cumplirse (1..n). */
  needed: number;
  /** Probabilidad de que una vuelta dé un segundo 5★ (≈ 0,065). */
  pTwo: number;
  /** Usar el relicario (3 descartes → 1 artefacto del set). */
  strongbox: boolean;
}

export interface SolveResult {
  /** Vueltas necesarias para cada probabilidad objetivo (Infinity si no se alcanza). */
  percentiles: number[];
  /** Vueltas esperadas. */
  mean: number;
  /** Curva [vueltas, probabilidad acumulada]. */
  curve: Array<[number, number]>;
}

const popcount = (x: number) => { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };

function mul(A: Matrix, B: Matrix): Matrix {
  const n = A.length, C: Matrix = [];
  for (let i = 0; i < n; i++) {
    const r = new Float64Array(n), a = A[i]!;
    for (let k = 0; k < n; k++) { const v = a[k]!; if (!v) continue; const b = B[k]!; for (let j = 0; j < n; j++) r[j]! += v * b[j]!; }
    C.push(r);
  }
  return C;
}

function vecMul(v: Vec, M: Matrix): Vec {
  const n = v.length, r = new Float64Array(n);
  for (let k = 0; k < n; k++) { const x = v[k]!; if (!x) continue; const b = M[k]!; for (let j = 0; j < n; j++) r[j]! += x * b[j]!; }
  return r;
}

function matPow(M: Matrix, n: number): Matrix | null {
  let R: Matrix | null = null, B = M;
  while (n > 0) { if (n & 1) R = R ? mul(R, B) : B; n = Math.floor(n / 2); if (n) B = mul(B, B); }
  return R;
}

/** Matriz de transición de UNA vuelta. */
export function transitionMatrix(ch: Chances, opt: Pick<SolveOptions, 'pTwo' | 'strongbox'>): Matrix {
  const a = ch.domain, b = ch.strongbox, m = a.length, S = 1 << m, C = opt.strongbox ? 3 : 1, N = S * C;
  const sa = a.reduce((x, y) => x + y, 0), sb = b.reduce((x, y) => x + y, 0);
  const T: Matrix = [];
  for (let s = 0; s < S; s++) for (let c = 0; c < C; c++) {
    const r = new Float64Array(N), idx = s * C + c;
    let keep = 0;
    for (let i = 0; i < m; i++) { if ((s >> i) & 1) keep += a[i]!; else r[(s | (1 << i)) * C + c]! += a[i]!; }
    r[idx]! += keep;
    const fail = Math.max(0, 1 - sa);
    if (!opt.strongbox) r[idx]! += fail;
    else if (c < 2) r[s * C + c + 1]! += fail;
    else {
      let kb = 0;
      for (let i = 0; i < m; i++) { if ((s >> i) & 1) kb += b[i]!; else r[(s | (1 << i)) * C]! += fail * b[i]!; }
      r[s * C]! += fail * kb;
      r[s * C + 1]! += fail * Math.max(0, 1 - sb);
    }
    T.push(r);
  }
  const T2 = mul(T, T);
  return T.map((row, i) => row.map((v, j) => (1 - opt.pTwo) * v + opt.pTwo * T2[i]![j]!));
}

const doneMass = (v: Vec, C: number, needed: number) => {
  let p = 0;
  for (let s = 0; s < v.length; s++) if (popcount(Math.floor(s / C)) >= needed) p += v[s]!;
  return p;
};

export function solve(ch: Chances, opt: SolveOptions, targets: readonly number[]): SolveResult {
  const C = opt.strongbox ? 3 : 1, M = transitionMatrix(ch, opt), S = M.length;
  const v0 = new Float64Array(S); v0[0] = 1;
  const pw: Matrix[] = [M];
  for (let j = 1; j <= 34; j++) pw.push(mul(pw[j - 1]!, pw[j - 1]!));

  const percentiles = targets.map((t) => {
    if (doneMass(vecMul(v0, pw[34]!), C, opt.needed) < t) return Infinity;
    let v: Vec = v0, n = 0;
    for (let j = 34; j >= 0; j--) { const w = vecMul(v, pw[j]!); if (doneMass(w, C, opt.needed) < t) { v = w; n += 2 ** j; } }
    return n + 1;
  });

  // Media: sistema lineal E = 1 + Q·E sobre estados transitorios (eliminación de Gauss).
  const tr: number[] = [];
  for (let s = 0; s < S; s++) if (popcount(Math.floor(s / C)) < opt.needed) tr.push(s);
  const n = tr.length;
  const A = tr.map((s, i) => { const r = new Float64Array(n + 1); r[i] = 1; tr.forEach((t, j) => { r[j]! -= M[s]![t]!; }); r[n] = 1; return r; });
  let mean = Infinity;
  solveLinear: {
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[p]![c]!)) p = r;
      [A[c], A[p]] = [A[p]!, A[c]!];
      const d = A[c]![c]!;
      if (Math.abs(d) < 1e-300) break solveLinear;
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r]![c]! / d; if (f) for (let k = c; k <= n; k++) A[r]![k]! -= f * A[c]![k]!; }
    }
    const i0 = tr.indexOf(0);
    mean = i0 < 0 ? 0 : A[i0]![n]! / A[i0]![i0]!;
  }

  const curve: Array<[number, number]> = [];
  const last = percentiles[percentiles.length - 1]!;
  if (Number.isFinite(last)) {
    const end = Math.ceil(last * 1.15), step = Math.max(1, Math.ceil(end / 100));
    const Ms = matPow(M, step)!;
    let v: Vec = v0; curve.push([0, 0]);
    for (let i = 1; i * step <= end + step; i++) { v = vecMul(v, Ms); curve.push([i * step, doneMass(v, C, opt.needed)]); }
  }
  return { percentiles, mean, curve };
}

/** Probabilidad de haber cumplido el criterio tras `runs` vueltas. */
export function cdfAt(ch: Chances, opt: SolveOptions, runs: number): number {
  const C = opt.strongbox ? 3 : 1, R = matPow(transitionMatrix(ch, opt), runs);
  if (!R) return 0;
  return doneMass(R[0]!, C, opt.needed);
}
