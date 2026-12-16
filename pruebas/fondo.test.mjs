// El fondo claro u oscuro, y que todo se siga viendo en los dos
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './navegador.mjs';

let pagina;
before(async () => { pagina = await abrirPagina(); });
after(() => pagina?.cerrar());

const lineal = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const luz = ([r, g, b]) => .2126 * lineal(r) + .7152 * lineal(g) + .0722 * lineal(b);
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const mirar = n => pagina.evaluar(`await medi.listo; document.querySelector('#fondos [data-clave=${n}]').click();
  const { camara, controles, renderer, escena } = medi; medi.hacer('guino'); await new Promise(ok => setTimeout(ok, 4000)); controles.target.set(0, 1.4, 0); camara.position.set(0, 1.6, 6.5); controles.update(); camara.updateMatrixWorld(); renderer.render(escena, camara);
  const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
  const en = (x, y, z) => { const v = camara.position.clone().set(x, y, z).project(camara), k = (Math.round((v.y * .5 + .5) * H) * W + Math.round((v.x * .5 + .5) * W)) * 4; return [...d.slice(k, k + 3)]; };
  let logo; escena.traverse(o => { if (o.isMesh && o.material.clippingPlanes?.length) logo = o; });
  const css = (e, p) => getComputedStyle(e)[p].match(/[\\d.]+/g).slice(0, 3).map(Number);
  const pantalla = (x, y) => { const s = [0, 0, 0]; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const k = ((Math.round(y * H) + j) * W + Math.round(x * W) + i) * 4; for (let c = 0; c < 3; c++) s[c] += d[k + c] / 81; } return s; };
  let cuerpo; escena.traverse(o => { if (o.name === 'Esmalte_cuerpo' && o.visible) cuerpo = o; });
  const piel = x => { const v = cuerpo.localToWorld(camara.position.clone().set(x, -.14, ${.97} * Math.sqrt(.53 ** 2 - x * x))); return en(v.x, v.y, v.z); };
  return { esquina: pantalla(.97, .97), izquierda: en(-1.3, 1.5, 0), derecha: en(1.3, 1.5, 0), sueloIzq: en(-.85, 0, .3), sueloDer: en(.85, 0, .3), luzDelCuerpo: piel(-.3), sombraDelCuerpo: piel(.44), fondo: en(-2, 2, 0), suelo: en(0, 0, .45), logo: [1, 3, 5].map(i => parseInt(logo.material.color.getHexString().slice(i - 1, i + 1), 16)), ayuda: css(document.getElementById('ayuda'), 'color'), pagina: css(document.body, 'backgroundColor'),
    activo: [...document.querySelectorAll('#fondos .activo')].map(b => b.dataset.clave) };`);

test('se abre en claro y se puede elegir oscuro', async () => {
  const r = await pagina.evaluar(`const b = [...document.querySelectorAll('#fondos button')]; return [b.map(x => x.textContent), b.filter(x => x.classList.contains('activo')).map(x => x.textContent)];`);
  assert.deepEqual(r, [['Claro', 'Oscuro'], ['Claro']]);
});

test('en los dos fondos se leen el logo y la ayuda, y la sombra oscurece el suelo', async () => {
  const claro = await mirar('claro'), oscuro = await mirar('oscuro');
  assert.ok(luz(claro.fondo) > .8 && luz(oscuro.fondo) < .08, `${claro.fondo} / ${oscuro.fondo}`);
  for (const [n, r] of Object.entries({ claro, oscuro })) {
    assert.deepEqual(r.activo, [n]); r.esquina.forEach((v, i) => assert.ok(Math.abs(v - r.pagina[i]) < 14, `${n}: la página y la esquina de la escena, ${r.pagina} y ${r.esquina}`));
    assert.ok(contraste(r.logo, r.fondo) > 3, `${n}, logo`); assert.ok(contraste(r.ayuda, r.fondo) > 4.5, `${n}, ayuda`);
    assert.ok(luz(r.suelo) < luz(r.sueloIzq) * .85, `${n}, sombra ${r.suelo} en el suelo ${r.sueloIzq}`);
  }
  const { activo, ...vuelta } = await mirar('claro'); assert.deepEqual(activo, ['claro']);
  for (const [k, v] of Object.entries(vuelta)) v.forEach((q, i) => assert.ok(Math.abs(q - claro[k][i]) < 5, `al volver, ${k}: ${v} y era ${claro[k]}`));   // la respiración mueve un poco el cuerpo
});

test('en el oscuro, la luz del personaje también llega al fondo y al suelo', async () => {
  const r = await mirar('oscuro');
  assert.ok(luz(r.izquierda) > luz(r.esquina) * 1.8, `halo ${r.izquierda}, esquina ${r.esquina}`);
  assert.ok(luz(r.izquierda) > luz(r.derecha) * 1.1, `más luz por la izquierda: ${r.izquierda} y ${r.derecha}`);
  assert.ok(Math.abs(luz(r.sueloIzq) / luz(r.sueloDer) - 1) < .15, `la sombra, centrada bajo los pies: ${r.sueloIzq} y ${r.sueloDer}`);
  assert.ok(luz(r.sueloIzq) > luz(r.esquina) * 1.8, `suelo iluminado: ${r.sueloIzq}`);
  const azul = ([a, , b]) => b / a;
  assert.ok(azul(r.sombraDelCuerpo) > azul(r.luzDelCuerpo) + .04, `la sombra coge el azul del ambiente: ${r.luzDelCuerpo} y ${r.sombraDelCuerpo}`);
});
