// En una pantalla estrecha, como la de un móvil, el panel no tapa a la pastilla: se despliega desde abajo con un botón
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './navegador.mjs';

let pagina;
before(async () => { pagina = await abrirPagina({ ventana: '390,844' }); });
after(() => pagina?.cerrar());

// Dónde quedan, en la pantalla, el panel, el botón y la pastilla (de la cabeza a los pies)
const medir = `const caja = e => { const r = document.getElementById(e).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, alto: r.height, visible: getComputedStyle(document.getElementById(e)).visibility !== 'hidden' && r.width > 0 }; };
  const { camara, escena } = medi, piezas = [];
  escena.updateMatrixWorld(true); camara.updateMatrixWorld();
  escena.traverse(o => { if (['Cuerpo', 'Esmalte_cuerpo', 'Pierna_L', 'Pierna_R'].includes(o.name) && o.visible && o.geometry) piezas.push(o); });
  const b = piezas[0].geometry.boundingBox?.clone() ?? (piezas[0].geometry.computeBoundingBox(), piezas[0].geometry.boundingBox.clone());
  b.makeEmpty(); for (const o of piezas) b.expandByObject(o);
  const V = camara.position.constructor, y = v => (1 - (v.project(camara).y * .5 + .5)) * innerHeight;
  const botones = [...document.querySelectorAll('#panel button, #panel input')].map(e => e.getBoundingClientRect()).filter(r => r.width);
  return { panel: caja('panel'), boton: caja('opciones'), ayuda: caja('ayuda'), texto: document.getElementById('opciones').textContent, ancho: innerWidth, alto: innerHeight,
    cabeza: y(new V(0, b.max.y, 0)), pies: y(new V(0, b.min.y, 0)), saliente: Math.max(0, ...botones.map(r => r.right - innerWidth), ...botones.map(r => -r.left)) };`;
const esperar = (cumple, ms = 8000) => pagina.evaluar(`const fin = Date.now() + ${ms}; let m;
  do { m = (() => { ${medir} })(); if ((${cumple})(m)) return m; await new Promise(ok => setTimeout(ok, 150)); } while (Date.now() < fin); return m;`);

test('al abrirla, el panel está recogido y la pastilla se ve entera', async () => {
  const m = await esperar('m => m.panel.top >= m.alto - 1 || !m.panel.visible');
  assert.ok(m.panel.top >= m.alto - 1 || !m.panel.visible, `el panel se ve: ${JSON.stringify(m.panel)}`);
  assert.ok(m.boton.visible && m.boton.left >= 0 && m.boton.right <= m.ancho && m.boton.top >= 0, `el botón no se ve entero: ${JSON.stringify(m.boton)}`);
  assert.equal(m.texto, 'Opciones');
  assert.ok(m.cabeza > 0 && m.pies < m.alto, `la pastilla se sale: ${m.cabeza}–${m.pies}`);
});

test('con el botón, el panel sube desde abajo a lo ancho, sin que nada se salga, y la pastilla se aparta hacia arriba', async () => {
  await pagina.evaluar(`document.getElementById('opciones').click()`);
  const m = await esperar('m => Math.abs(m.panel.bottom - m.alto) < 1 && m.pies <= m.panel.top');
  assert.ok(Math.abs(m.panel.bottom - m.alto) < 1 && m.panel.left >= 0 && m.panel.right <= m.ancho, `el panel no está abajo: ${JSON.stringify(m.panel)}`);
  assert.ok(m.panel.alto <= m.alto * .55, `el panel ocupa demasiado: ${m.panel.alto} de ${m.alto}`);
  assert.equal(m.saliente, 0, 'hay botones que se salen por los lados');
  assert.ok(m.cabeza > 0 && m.pies <= m.panel.top, `el panel tapa a la pastilla: pies en ${m.pies}, panel desde ${m.panel.top}`);
  assert.equal(m.texto, 'Cerrar');
  assert.ok(!m.ayuda.visible || m.ayuda.bottom <= m.panel.top, 'el texto de ayuda queda encima de los botones');
  assert.ok(m.boton.bottom <= m.panel.top || m.boton.top >= 0 && m.boton.bottom < m.panel.top, 'el botón queda debajo del panel');
});

test('al cerrarlo, el panel se recoge y la pastilla vuelve a su sitio', async () => {
  await pagina.evaluar(`document.getElementById('opciones').click()`);
  const m = await esperar('m => (m.panel.top >= m.alto - 1 || !m.panel.visible) && m.pies > m.alto * .6');
  assert.ok(m.panel.top >= m.alto - 1 || !m.panel.visible, 'el panel sigue a la vista');
  assert.ok(m.pies > m.alto * .6, `la pastilla no ha bajado: pies en ${m.pies}`);
  assert.equal(m.texto, 'Opciones');
});

test('en el ordenador no hay botón, el panel sigue a la derecha y la pastilla no se aparta (como al girar el móvil con el panel abierto)', async () => {
  const p = await abrirPagina();
  try {
    const m = await p.evaluar(`const r = document.getElementById('panel').getBoundingClientRect(), b = document.getElementById('opciones');
      b?.click(); await new Promise(ok => setTimeout(ok, 1500));
      return { top: r.top, right: r.right, ancho: innerWidth, boton: b ? getComputedStyle(b).display : 'none', subida: medi.camara.view?.offsetY ?? 0 };`);
    assert.equal(m.boton, 'none');
    assert.ok(m.top < 20 && m.ancho - m.right < 20, `el panel se ha movido: ${JSON.stringify(m)}`);
    assert.equal(m.subida, 0, 'la pastilla se ha apartado hacia arriba');
  } finally { await p.cerrar(); }
});
