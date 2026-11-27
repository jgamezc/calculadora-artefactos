# Calculadora de artefactos

Calcula cuántas vueltas de dominio hacen falta para conseguir los artefactos que buscas en Genshin Impact, y simula el farmeo pieza a pieza. Herramienta de fans, no oficial; no está afiliada a HoYoverse.

- **Probabilidades exactas** (cadena de Markov): percentiles, media y curva acumulada, con o sin Relicario.
- **Simulador** con inventario, mejor equipamiento, mejora a +20 animada y totales.
- **App instalable (PWA)**: funciona sin conexión y se actualiza sola.

## Requisitos

[Node.js](https://nodejs.org) 20 o superior.

## Uso

```bash
npm install        # una vez
npm run dev        # servidor de desarrollo con recarga en caliente
npm test           # pruebas del núcleo (probabilidades, simulador, configuración)
npm run build      # compila a dist/ (incluye comprobación de tipos)
npm run preview    # sirve dist/ para probar la versión final
```

## Instalar como app

La carpeta `dist/` es un sitio estático. Publícala en cualquier hosting con HTTPS (GitHub Pages, Netlify, Cloudflare Pages…) y, al abrirla:

- **Escritorio (Chrome/Edge):** icono de instalar en la barra de direcciones.
- **Android (Chrome):** menú ⋮ → *Instalar aplicación*.
- **iPhone (Safari):** Compartir → *Añadir a pantalla de inicio*.

Para probarlo en local, `npm run preview` sirve en `http://localhost:4173` (localhost cuenta como seguro, así que también se puede instalar).

## Estructura

```
src/
  core/            lógica pura, sin DOM (probada en tests/)
    data.ts          estadísticas, pesos, valores de estadística principal
    requirements.ts  requisitos de subestadísticas y probabilidad exacta
    markov.ts        cadena de Markov: percentiles, media, curva
    artifact.ts      generación y mejora de artefactos
    simulator.ts     simulación de farmeo (dominio, Relicario, días extra)
    config.ts        configuración, validación y migración de versiones antiguas
    rng.ts           aleatoriedad con semilla para pruebas reproducibles
  ui/              interfaz (un módulo por zona)
  styles/main.css
  main.ts          punto de entrada
public/            iconos de la app
tests/             pruebas con Vitest
```

La configuración se guarda en el navegador (`localStorage`, clave `artcalc.config.v1`); la de la versión de un solo archivo se migra automáticamente.
