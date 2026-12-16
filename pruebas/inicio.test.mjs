// Con qué aspecto se abre la página
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './navegador.mjs';

const ESTADO = `await medi.listo; const tapa = medi.escena.getObjectByName('Capsula_cuerpo');
  return { capsula: !!tapa?.parent.visible, original: medi.bases[0].visible, personaje: medi.bases[0].parent.parent.parent.parent.visible,
    activos: [...document.querySelectorAll('#materiales .activo')].map(b => b.dataset.clave), primero: document.querySelector('#materiales button').dataset.clave };`;

test('se abre con la cápsula, con su botón marcado y el primero', async () => {
  const p = await abrirPagina();
  try { assert.deepEqual(await p.evaluar(ESTADO), { capsula: true, original: false, personaje: true, activos: ['capsula'], primero: 'capsula' }); } finally { await p.cerrar(); }
});

test('si la cápsula no se puede cargar, sale el personaje de siempre', async () => {
  const p = await abrirPagina({ sin: ['capsula.js'] });
  try { assert.deepEqual(await p.evaluar(ESTADO), { capsula: false, original: true, personaje: true, activos: ['suave'], primero: 'capsula' }); } finally { await p.cerrar(); }
});
