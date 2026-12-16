// El personaje de pelito: el GLB que sale de blender/pelito.py y cómo lo usa la página
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { leerGlb } from './glb.mjs';
import { abrirPagina } from './navegador.mjs';

const PIEZAS = ['Cuerpo', 'Brazo_L', 'Brazo_R', 'Pierna_L', 'Pierna_R'];
let archivo, glb, pagina;
before(async () => {
  archivo = await readFile(new URL('../medime-pelito.glb', import.meta.url));
  glb = leerGlb(archivo);
  pagina = await abrirPagina();
});
after(() => pagina?.cerrar());
const pelo = n => glb.json.meshes[glb.nodo('Pelusa_' + n).mesh].primitives[0];
// Lo que sobresale un punto de la cápsula del cuerpo (medidas de pastilla.html)
const fuera = ([x, y, z]) => { const dy = y - Math.max(-.28, Math.min(.28, y)); return Math.hypot(x, z / .9, dy) - .62; };

test('pesa menos de 5 MB, tiene menos de 160.000 triángulos y no exige extensiones', () => {
  const t = glb.json.nodes.filter(n => n.mesh !== undefined).flatMap(n => glb.json.meshes[n.mesh].primitives).reduce((s, p) => s + glb.json.accessors[p.indices].count / 3, 0);
  assert.ok(archivo.length < 5e6, `${archivo.length} bytes`);
  assert.ok(t < 160_000, `${t} triángulos`);
  assert.deepEqual(glb.json.extensionsRequired ?? [], []);
});

test('cada pelo se afina hacia la punta: capas recortadas con un umbral distinto', () => {
  for (const n of PIEZAS) {
    const m = glb.json.materials[pelo(n).material];
    assert.equal(m.alphaMode, 'MASK'); assert.ok(m.alphaCutoff < .1);
    assert.ok(new Set(glb.datos(pelo(n).attributes.COLOR_0).map(c => c[3].toFixed(4))).size >= 12, n);
  }
});

test('el pelo es largo en el cuerpo y está casi rapado en la cara y alrededor de la M', () => {
  const puntos = glb.datos(pelo('Cuerpo').attributes.POSITION);
  const maximo = filtro => Math.max(...puntos.filter(filtro).map(fuera));
  assert.ok(maximo(([, y, z]) => z < 0 && y > .1 && y < .3) > .02, 'espalda');
  assert.ok(maximo(([x, y, z]) => z > 0 && Math.abs(Math.abs(x) - .24) < .05 && Math.abs(y - .275) < .05) < .013, 'ojos');
  assert.ok(maximo(([x, y, z]) => z > 0 && Math.abs(x) < .05 && Math.abs(y - .15) < .04) < .013, 'boca');
  assert.ok(maximo(([x, y, z]) => z > 0 && Math.abs(x) < .06 && Math.abs(y + .4) < .04) < .016, 'M');
});

test('la página alterna entre terciopelo, pelito y los demás sin mezclar piezas', async () => {
  const r = await pagina.evaluar(`
    const visibles = () => { let n = 0; medi.escena.traverse(o => { if (o.name === 'Cuerpo' && o.visible) n++; }); return [n, medi.bases[0].visible]; };
    const r = []; for (const m of ['afelpado', 'pelito', 'suave', 'pelito']) { await medi.aplicarModo(m); r.push(visibles()); } return r;`);
  assert.deepEqual(r, [[1, false], [1, false], [0, true], [1, false]]);
});

test('el pelo sigue a los brazos y la casilla quita la M', async () => {
  const r = await pagina.evaluar(`
    await medi.aplicarModo('pelito'); const c = document.getElementById('emblema'), m = medi.escena.getObjectByName('Emblema_M');
    const visible = () => { let n = 0; medi.escena.traverse(o => { if (o.name === 'Emblema_M' && o.visible) n++; }); return n; };
    const con = visible(); c.click(); const sin = visible(); c.click();
    const pelos = []; medi.escena.traverse(o => { if (o.name === 'Pelusa_Brazo_L') { let v = true; for (let p = o; p; p = p.parent) v &&= p.visible; if (v) pelos.push(o); } });
    return { con, sin, cuelga: pelos.length === 1 && (() => { for (let p = pelos[0]; p; p = p.parent) if (p === medi.bases[2].parent.parent.parent) return true; return false; })() };`);
  assert.deepEqual(r, { con: 1, sin: 0, cuelga: true });
});
