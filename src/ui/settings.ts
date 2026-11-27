import { cfg, save } from './store';
import { $ } from './dom';
import { burstAt } from './fx';
import { onSimSettingChanged } from './simview';

type Toggle = 'strongbox' | 'upgradeAll' | 'prioritizeCV' | 'autoUpgradeEquipped';

/** Ajustes: dominio y resina, interruptores de simulación y relicario. */
export function initSettings(onChange: () => void): void {
  const numField = (id: string, key: 'perRun' | 'resinPerRun' | 'resinPerDay', min: number) => {
    const el = $<HTMLInputElement>(id);
    el.value = String(cfg[key]);
    el.addEventListener('change', () => {
      const v = Number(el.value);
      cfg[key] = Number.isFinite(v) && v >= min ? v : cfg[key];
      el.value = String(cfg[key]);
      save(); onChange();
    });
  };
  numField('per', 'perRun', 1);
  numField('rpr', 'resinPerRun', 1);
  numField('rpd', 'resinPerDay', 1);

  const src = $<HTMLSelectElement>('src');
  src.value = String(cfg.setShare);
  src.addEventListener('change', () => { cfg.setShare = src.value === '1' ? 1 : 0.5; save(); onChange(); });

  const xd = $<HTMLInputElement>('xdays');
  xd.value = String(cfg.extraDays);
  xd.addEventListener('change', () => { cfg.extraDays = Math.max(0, Math.round(Number(xd.value) || 0)); xd.value = String(cfg.extraDays); save(); });

  const toggle = (id: string, key: Toggle, after: () => void) => {
    const el = $(id);
    el.setAttribute('aria-checked', String(cfg[key]));
    el.addEventListener('click', () => {
      cfg[key] = !cfg[key];
      el.setAttribute('aria-checked', String(cfg[key]));
      if (cfg[key]) burstAt(el.querySelector('.sw'), { n: 8, spread: 30, size: 5 });
      save(); after();
    });
  };
  toggle('boxTog', 'strongbox', () => { onSimSettingChanged('strongbox'); onChange(); });
  toggle('allTog', 'upgradeAll', () => onSimSettingChanged('upgradeAll'));
  toggle('cvTog', 'prioritizeCV', () => onSimSettingChanged('prioritizeCV'));
  toggle('autoTog', 'autoUpgradeEquipped', () => onSimSettingChanged('autoUpgrade'));
}
