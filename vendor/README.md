# Motor de daño

`@smogon/calc` 0.12.0 (licencia MIT, https://github.com/smogon/damage-calc).

- `calc-data.js` = `dist/data/production.min.js`
- `calc.js` = `dist/production.min.js` con **un cambio**: `OF16` y `OF32` ya no
  recortan los números (el juego los desborda a partir de 65535). Sin ese cambio,
  las stats o niveles muy altos darían resultados absurdos.

Para actualizar: copiar los dos archivos de la versión nueva y repetir el cambio.
