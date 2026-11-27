import '@fontsource/cinzel/latin-500.css';
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './styles/main.css';

import { registerSW } from 'virtual:pwa-register';
import { SLOTS } from './core/data';
import { ICON_PATHS } from './ui/icon-paths';
import { $, isMobile, qs, qsa } from './ui/dom';
import { initDropdowns, closeDropdown, enhanceSelects } from './ui/dropdown';
import { initRipples, initSky, moveIndicator } from './ui/fx';
import { initPieces } from './ui/pieces';
import { drawChart, initResults, markResultsReady, updateResults } from './ui/results';
import { closeSheet, initSimView } from './ui/simview';
import { initSettings } from './ui/settings';

const VIEWS = ['piezas', 'sim', 'ajustes'] as const;
type View = (typeof VIEWS)[number];

function buildSprite() {
  $('sprite').innerHTML = SLOTS.map((s) => `<symbol id="g-${s.id}" viewBox="0 0 100 100"><path d="${ICON_PATHS[s.id]}" fill="#fff" fill-rule="evenodd"/></symbol>`).join('');
}

function allIndicators() {
  for (const b of [qs('.tabs'), $('kSeg'), $('invTabs')]) moveIndicator(b);
}

function initTabs() {
  const tabs = qs('.tabs')!, app = qs('.app')!;
  tabs.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-view]');
    if (!b || b.getAttribute('aria-selected') === 'true') return;
    closeDropdown();
    closeSheet();
    if (isMobile()) scrollTo({ top: 0 });
    const view = b.dataset.view as View, to = VIEWS.indexOf(view), fromSim = app.classList.contains('simmode');
    for (const x of qsa('[data-view]', tabs)) x.setAttribute('aria-selected', String(x === b));
    VIEWS.forEach((v, i) => {
      const el = $(`view-${v}`);
      el.style.setProperty('--off', `${i < to ? -34 : 34}px`);
      el.hidden = v !== view;
    });
    app.classList.toggle('simmode', view === 'sim');
    moveIndicator(tabs);
    requestAnimationFrame(() => {
      moveIndicator($('invTabs'));
      moveIndicator($('kSeg'));
      if (view !== 'sim' && fromSim) drawChart(true);
    });
  });
}

function start() {
  buildSprite();
  initSky();
  initRipples();
  initDropdowns();
  initResults();
  initSimView();
  initPieces(updateResults);
  initSettings(updateResults);
  enhanceSelects(document);
  initTabs();

  document.body.classList.add('intro');
  setTimeout(() => document.body.classList.remove('intro'), 1900);
  updateResults();
  markResultsReady();

  allIndicators();
  addEventListener('resize', allIndicators);
  for (const q of ['(max-width:760px)', '(max-width:900px),(max-height:640px)']) matchMedia(q).addEventListener('change', allIndicators);
  void document.fonts?.ready.then(allIndicators);
  setTimeout(allIndicators, 400);

  // PWA: funciona sin conexión y se actualiza sola en segundo plano.
  registerSW({ immediate: true });
}

start();
