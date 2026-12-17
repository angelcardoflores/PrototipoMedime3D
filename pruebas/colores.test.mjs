// La pastilla en sus colores de siempre o en los pensados para temas oscuros
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './navegador.mjs';

let pagina;
before(async () => { pagina = await abrirPagina(); });
after(() => pagina?.cerrar());

const lineal = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const luz = ([r, g, b]) => .2126 * lineal(r) + .7152 * lineal(g) + .0722 * lineal(b);
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
// Colores que se ven en la pantalla, sobre el fondo oscuro
const mirar = n => pagina.evaluar(`await medi.listo; document.querySelector('#fondos [data-clave=oscuro]').click(); document.querySelector('#colores [data-clave=${n}]').click();
  const { camara, controles, renderer, escena } = medi; medi.hacer('guino'); await new Promise(ok => setTimeout(ok, 4000)); controles.target.set(0, .95, 0); camara.position.set(0, 1.15, 4.6); controles.update(); camara.updateMatrixWorld(); escena.updateMatrixWorld(true); renderer.render(escena, camara);
  const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
  const uno = n => { let r; escena.traverse(o => { if (o.name === n && o.visible) r = o; }); return r; }, cuerpo = uno('Esmalte_cuerpo'), m = uno('Emblema_M');
  const en = v => { v.project(camara); const k = (Math.round((v.y * .5 + .5) * H) * W + Math.round((v.x * .5 + .5) * W)) * 4; return [...d.slice(k, k + 3)]; };
  const piel = (x, y) => en(cuerpo.localToWorld(camara.position.clone().set(x, y, .97 * Math.sqrt(.53 ** 2 - x * x))));
  return { cabeza: piel(0, .43), barriga: piel(0, -.14), fondo: en(camara.position.clone().set(.9, .9, 0)), m: m.material.color.toArray(), activo: [...document.querySelectorAll('#colores .activo')].map(b => b.dataset.clave) };`);

test('se abre con la pastilla clara y se puede elegir la oscura', async () => {
  const r = await pagina.evaluar(`const b = [...document.querySelectorAll('#colores button')]; return [b.map(x => x.textContent), b.filter(x => x.classList.contains('activo')).map(x => x.textContent)];`);
  assert.deepEqual(r, [['Clara', 'Oscura'], ['Clara']]);
});

test('la oscura es la clara invertida: cabeza crema, barriga azul y la M en crema, y se sigue leyendo', async () => {
  const clara = await mirar('clara'), oscura = await mirar('oscura');
  assert.deepEqual(oscura.activo, ['oscura']);
  assert.ok(luz(oscura.cabeza) > .7 && oscura.cabeza[0] >= oscura.cabeza[2], `la cabeza, crema: ${oscura.cabeza}`); assert.ok(clara.cabeza[2] > clara.cabeza[0] * 1.3, 'y en la clara, azul');
  assert.ok(luz(oscura.barriga) < luz(clara.barriga) * .35, `barriga ${clara.barriga} y ${oscura.barriga}`); assert.ok(oscura.barriga[2] > oscura.barriga[0] * 1.5, 'azulada');
  assert.ok(oscura.m.every(v => v > .85), `la M, crema: ${oscura.m}`);
  assert.ok(contraste([255, 255, 255], oscura.barriga) > 3, 'la M sobre la barriga'); assert.ok(contraste(oscura.barriga, oscura.fondo) > 1.4, `la barriga sobre el fondo: ${oscura.barriga} y ${oscura.fondo}`);
  assert.ok(contraste([35, 27, 43], oscura.cabeza) > 5, 'la cara sobre la cabeza');
  const vuelta = await mirar('clara');
  for (const k of ['cabeza', 'barriga']) vuelta[k].forEach((v, i) => assert.ok(Math.abs(v - clara[k][i]) < 6, `al volver, ${k}: ${vuelta[k]} y era ${clara[k]}`));
  vuelta.m.forEach((v, i) => assert.ok(Math.abs(v - clara.m[i]) < 1e-6));
});
