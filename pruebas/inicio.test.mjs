// Con qué aspecto se abre la página
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './navegador.mjs';

const ESTADO = `await medi.listo; const cuerpo = medi.escena.getObjectByName('Esmalte_cuerpo');
  return { esmalte: !!cuerpo?.parent.visible, original: medi.bases[0].visible, personaje: medi.bases[0].parent.parent.parent.parent.visible,
    activos: [...document.querySelectorAll('#materiales .activo')].map(b => b.dataset.clave), primero: document.querySelector('#materiales button').dataset.clave };`;

test('se abre con el esmalte, sin ofrecer otros aspectos ni descargarlos', async () => {
  const p = await abrirPagina();
  try {
    assert.deepEqual(await p.evaluar(ESTADO), { esmalte: true, original: false, personaje: true, activos: ['esmalte'], primero: 'esmalte' });
    const r = await p.evaluar(`const ve = e => e.getClientRects().length > 0;
      return { botones: [...document.querySelectorAll('#materiales button')].filter(ve).length, titulos: [...document.querySelectorAll('#panel h2')].filter(ve).map(h => h.textContent),
        m: ve(document.getElementById('emblema')), otros: performance.getEntriesByType('resource').map(e => e.name.split('/').pop()).filter(n => /^(capsula|fieltro|pelito)\\.js/.test(n)) };`);
    assert.deepEqual(r, { botones: 0, titulos: ['Fondo', 'Pastilla', 'Expresiones', 'Gestos y movimientos', 'Hablar'], m: true, otros: [] });
  } finally { await p.cerrar(); }
});

test('si el esmalte no se puede cargar, sale el personaje de siempre', async () => {
  const p = await abrirPagina({ sin: ['esmalte.js'] });
  try { assert.deepEqual(await p.evaluar(ESTADO), { esmalte: false, original: true, personaje: true, activos: ['suave'], primero: 'esmalte' }); } finally { await p.cerrar(); }
});
