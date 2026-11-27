import { normalizeConfig, type Config } from '../core/config';

const KEY = 'artcalc.config.v1';
const LEGACY_KEYS = ['artcalc3'];

function read(key: string): unknown {
  try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch { return null; }
}

function load(): Config {
  const cur = read(KEY);
  if (cur) return normalizeConfig(cur);
  for (const k of LEGACY_KEYS) { const old = read(k); if (old) return normalizeConfig(old); }
  return normalizeConfig(null);
}

/** Configuración actual (única fuente de verdad de la interfaz). */
export const cfg: Config = load();

let timer = 0;
/** Guarda en el navegador (agrupando escrituras seguidas). */
export function save(): void {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* almacenamiento no disponible */ }
  }, 150);
}
