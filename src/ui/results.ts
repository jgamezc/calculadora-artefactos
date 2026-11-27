import { activeSlots, chancesFor, solveOptions } from '../core/config';
import { solve, type SolveResult } from '../core/markov';
import { cfg } from './store';
import { $, fmtDays, fmtInt, qs, reducedMotion, replay } from './dom';
import { burstAt } from './fx';

export const TARGETS = [0.5, 0.75, 0.8, 0.9, 0.95, 0.99] as const;

let result: SolveResult | null = null;
let shown: number | null = null;
let raf = 0;
let last: number | null = null;
let ready = false;

function tweenBig(to: number) {
  const el = $('bigN');
  cancelAnimationFrame(raf);
  if (!Number.isFinite(to) || shown === null || !Number.isFinite(shown) || reducedMotion()) { el.textContent = fmtInt(to); shown = to; return; }
  const from = shown, t0 = performance.now(), d = 450;
  shown = to;
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / d), e = 1 - (1 - k) ** 3;
    el.textContent = fmtInt(from + (to - from) * e);
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

/** Recalcula y pinta el resultado exacto. */
export function updateResults(): void {
  if (!activeSlots(cfg).length) {
    result = null;
    tweenBig(NaN);
    $('meanTxt').textContent = 'Marca al menos una pieza.';
    $('tbl').innerHTML = '';
    drawChart();
    return;
  }
  result = solve(chancesFor(cfg), solveOptions(cfg), TARGETS);
  const p = result.percentiles;
  const days = (n: number) => (n * cfg.resinPerRun) / cfg.resinPerDay;
  tweenBig(p[0]!);
  $('tbl').innerHTML = TARGETS.map((t, i) => {
    const n = p[i]!;
    return `<tr${i === 0 ? ' class="hi"' : ''}><td>${t * 100}%</td><td>${fmtInt(n)}</td><td>${fmtInt(n * cfg.resinPerRun)}</td><td>${fmtInt(Math.ceil(n / 2))}</td><td>${fmtDays(days(n))}</td></tr>`;
  }).join('');
  $('meanTxt').textContent = Number.isFinite(p[0]!) ? '' : 'Imposible con estos criterios.';
  replay($('tbl'), 'anim');
  if (ready && Number.isFinite(p[0]!) && p[0] !== last && !qs('.app')!.classList.contains('simmode')) burstAt($('bigN'), { n: 18, spread: 90 });
  last = p[0]!;
  drawChart(true);
}

export function markResultsReady() { ready = true; }

const star = (x: number, y: number, r: number) =>
  `<path d="M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="#e8b04a" stroke="#fff6dd" stroke-width="1"/>`;

/** Curva de probabilidad acumulada (SVG dibujado al tamaño real). */
export function drawChart(animate = false): void {
  const svg = $('chart') as unknown as SVGSVGElement;
  const W = svg.clientWidth, H = svg.clientHeight;
  const curve = result?.curve ?? [];
  if (!W || !curve.length || !result) { svg.innerHTML = ''; return; }
  const p = result.percentiles;
  const L = W < 380 ? 8 : 40, R = 12, T = 12, B = 24, xm = curve[curve.length - 1]![0] || 1;
  const X = (x: number) => L + ((W - L - R) * x) / xm, Y = (y: number) => T + (H - T - B) * (1 - y);
  const path = curve.map((pt, i) => `${i ? 'L' : 'M'}${X(pt[0]).toFixed(1)},${Y(pt[1]).toFixed(1)}`).join('');
  const grid = [0.5, 0.9, 0.99].map((g) => `<line x1="${L}" x2="${W - R}" y1="${Y(g)}" y2="${Y(g)}" stroke="#cdbfa6" stroke-dasharray="3 4"/>${W < 380 ? '' : `<text x="${L - 8}" y="${Y(g) + 4}" text-anchor="end" font-size="12" fill="#8b8478">${g * 100}%</text>`}`).join('');
  const dots = TARGETS.map((t, i) => {
    const n = p[i]!;
    if (!Number.isFinite(n) || n > xm) return '';
    return i === 0 ? star(X(n), Y(t), 11) : `<circle cx="${X(n)}" cy="${Y(t)}" r="3.5" fill="#c4843f"/>`;
  }).join('');
  svg.innerHTML = `<defs><linearGradient id="cf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c4843f" stop-opacity=".32"/><stop offset="1" stop-color="#c4843f" stop-opacity="0"/></linearGradient></defs>${grid}
  <path class="area" d="${path}L${X(xm)},${Y(0)}L${L},${Y(0)}Z" fill="url(#cf)"/><path class="ln" d="${path}" fill="none" stroke="#b5762f" stroke-width="2.5" stroke-linejoin="round"/><g class="dots">${dots}</g>
  <line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="#b8ad9a"/><text x="${L}" y="${H - 6}" font-size="12" fill="#8b8478">0</text><text x="${W - R}" y="${H - 6}" font-size="12" fill="#8b8478" text-anchor="end">${fmtInt(xm)} vueltas</text>`;
  if (animate && !reducedMotion()) {
    const ln = svg.querySelector<SVGPathElement>('.ln')!, len = ln.getTotalLength();
    ln.animate([{ strokeDasharray: `${len}`, strokeDashoffset: `${len}` }, { strokeDasharray: `${len}`, strokeDashoffset: '0' }], { duration: 800, easing: 'cubic-bezier(.2,.8,.2,1)' });
    svg.querySelector('.area')!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' });
    svg.querySelector('.dots')!.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 450, fill: 'backwards', easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
}

export function initResults(): void {
  new ResizeObserver(() => drawChart()).observe($('chart'));
}
