# Stellar Network — Calculadora de daño

Calculadora de daño Pokémon con el motor de Pokémon Showdown
([`@smogon/calc`](vendor/README.md)). Es una web estática: no hay que compilar nada.

## Abrirla

Abre `index.html`, o publica la carpeta tal cual (por ejemplo en GitHub Pages).
Hacen falta todos los archivos, no solo `index.html`.

Con conexión a internet carga de PokeAPI los sprites, los movimientos que aprende
cada Pokémon, sus habilidades y los nombres en español.

## Estructura

| Archivo | Contenido |
|---|---|
| `js/app.js` | Interfaz |
| `js/engine.js` | Conexión con el motor: formas, campo, stats libres |
| `js/data.js` | PokeAPI y sprites |
| `js/custom.js` | Formas y cambios propios de Minemon |
| `js/i18n.js` | Traducciones |
| `css/app.css` | Diseño (móvil, tablet y escritorio) |
| `css/stellar.css`, `js/stellar.js` | Tema Stellar: menú, cabecera y animaciones |
| `vendor/` | Motor de daño |
| `tests.html` | Pruebas: ábrelo en el navegador |

## Límites

- **Libres:** nivel (el deslizador llega a 200; escribiendo no hay tope), stats base,
  peso y PS actuales.
- **Como en el juego:** IVs hasta 31 y EVs hasta 252 por stat. No se limita el total de EVs.
- Cualquier habilidad, objeto o movimiento en cualquier Pokémon, y potencia, tipo y
  categoría del movimiento editables.

## Cosas que se indican a mano

- Habilidades situacionales (Absorbe Fuego, Acecho, Inicio Lento…): casilla
  **Habilidad activada**.
- Movimientos cuya potencia depende del historial del combate (Puño Furia, Homenaje
  Póstumo…): cambia la potencia en el botón ⚙ del movimiento.

## Integrarla en la web de Stellar

El menú, la cabecera y el pie están en `index.html`; si la web ya tiene los suyos, se
quitan esos bloques. El logo y el mapa se cargan desde `web.stellarmc.pro`.
