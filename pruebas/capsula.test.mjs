// El personaje como cápsula de medicamento: el GLB que sale de blender/capsula.py y cómo lo usa la página
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { leerGlb } from './glb.mjs';
import { abrirPagina } from './navegador.mjs';

let archivo, glb, pagina;
before(async () => {
  archivo = await readFile(new URL('../medime-capsula.glb', import.meta.url));
  glb = leerGlb(archivo);
  pagina = await abrirPagina();
});
after(() => pagina?.cerrar());
const primitiva = n => glb.json.meshes[glb.nodo(n).mesh].primitives[0];
const materialDe = n => glb.json.materials[primitiva(n).material];
const radios = (n, a, b) => glb.datos(primitiva(n).attributes.POSITION).filter(([, y]) => y >= a && y <= b).map(([x, , z]) => Math.hypot(x, z / .9));

test('es ligero y no exige extensiones', () => {
  const t = glb.json.nodes.filter(n => n.mesh !== undefined).flatMap(n => glb.json.meshes[n.mesh].primitives).reduce((s, p) => s + glb.json.accessors[p.indices].count / 3, 0);
  assert.ok(archivo.length < 3e6, `${archivo.length} bytes`);
  assert.ok(t < 70_000, `${t} triángulos`);
  assert.deepEqual(glb.json.extensionsRequired ?? [], []);
});

test('la tapa encaja por fuera del cuerpo, con un borde y un surco de cierre', () => {
  const borde = Math.max(...radios('Cuerpo', -.04, 0)), cuerpo = Math.max(...radios('Capsula_cuerpo', -.2, -.06));
  assert.ok(borde - cuerpo > .015, `escalón de ${borde - cuerpo}`);
  assert.ok(Math.min(...glb.datos(primitiva('Cuerpo').attributes.POSITION).map(p => p[1])) > -.08, 'la tapa es solo la mitad de arriba');
  assert.ok(Math.max(...radios('Cuerpo', .03, .05)) < Math.max(...radios('Cuerpo', .08, .2)) - .003, 'surco');
  assert.equal(glb.nodo('Costura'), undefined);
});

test('es gelatina brillante y opaca en las dos mitades', () => {
  for (const n of ['Cuerpo', 'Capsula_cuerpo', 'Brazo_L', 'Pierna_L']) {
    const m = materialDe(n);
    assert.equal(m.alphaMode ?? 'OPAQUE', 'OPAQUE', n);
    assert.equal(m.extensions?.KHR_materials_transmission, undefined, n);
    assert.ok(m.extensions?.KHR_materials_clearcoat?.clearcoatFactor > .5, n + ': barniz');
    assert.ok(m.pbrMetallicRoughness.roughnessFactor < .45, n + ': brillo');
  }
});

test('la M está impresa: casi no sobresale del cuerpo', () => {
  const fuera = ([x, y, z]) => { const dy = y - Math.max(-.28, Math.min(.28, y)); return Math.hypot(x, z / .9, dy); };
  const m = glb.datos(primitiva('Emblema_M').attributes.POSITION).map(fuera);
  const cuerpo = Math.max(...radios('Capsula_cuerpo', -.2, -.1));
  assert.ok(Math.max(...m) > cuerpo, 'se ve'); assert.ok(Math.max(...m) < cuerpo + .008, `sobresale ${Math.max(...m) - cuerpo}`);
});

test('la página muestra la cápsula y vuelve', async () => {
  const r = await pagina.evaluar(`
    const ver = n => { let v = 0; medi.escena.traverse(o => { if (o.name === n) { let x = true; for (let p = o; p; p = p.parent) x &&= p.visible; if (x) v++; } }); return v; };
    await medi.aplicarModo('capsula'); const con = [ver('Cuerpo'), ver('Capsula_cuerpo'), ver('Emblema_M'), ver('Brazo_L'), medi.bases[0].visible];
    await medi.aplicarModo('suave'); return [con, [ver('Cuerpo'), ver('Capsula_cuerpo'), medi.bases[0].visible]];`);
  assert.deepEqual(r, [[1, 1, 1, 1, false], [0, 0, true]]);
});
