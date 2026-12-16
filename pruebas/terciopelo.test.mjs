// El personaje de terciopelo hecho en Blender: el GLB que sale de blender/terciopelo.py y cómo lo usa la página
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { leerGlb } from './glb.mjs';
import { abrirPagina } from './navegador.mjs';

const PIEZAS = ['Cuerpo', 'Costura', 'Emblema_M', 'Brazo_L', 'Brazo_R', 'Pierna_L', 'Pierna_R'];
const CON_PELUSA = ['Cuerpo', 'Brazo_L', 'Brazo_R', 'Pierna_L', 'Pierna_R'];
let archivo, glb, pagina;
before(async () => {
  archivo = await readFile(new URL('../medime-terciopelo.glb', import.meta.url));
  glb = leerGlb(archivo);
  pagina = await abrirPagina();
});
after(() => pagina?.cerrar());

const materialesDe = n => glb.json.meshes[glb.nodo(n).mesh].primitives.map(p => glb.json.materials[p.material]);

test('es ligero para la web: menos de 4 MB y de 100.000 triángulos', () => {
  const triangulos = glb.json.nodes.filter(n => n.mesh !== undefined)
    .flatMap(n => glb.json.meshes[n.mesh].primitives).reduce((s, p) => s + glb.json.accessors[p.indices].count / 3, 0);
  assert.ok(archivo.length < 4e6, `${archivo.length} bytes`);
  assert.ok(triangulos < 100_000, `${triangulos} triángulos`);
});

test('se abre en cualquier visor: no exige extensiones', () => assert.deepEqual(glb.json.extensionsRequired ?? [], []));

test('la tela lleva color, relieve de fibra y brillo de pelusa', () => {
  for (const n of CON_PELUSA) for (const m of materialesDe(n)) {
    assert.ok(m.pbrMetallicRoughness.baseColorTexture, n + ': color');
    assert.ok(m.normalTexture, n + ': relieve');
    assert.ok(m.extensions?.KHR_materials_sheen?.sheenColorFactor.some(v => v > .1), n + ': brillo de pelusa');
    assert.ok(m.pbrMetallicRoughness.roughnessFactor === undefined || m.pbrMetallicRoughness.roughnessFactor > .7, n + ': mate');
  }
  for (const n of ['Costura', 'Emblema_M']) assert.ok(materialesDe(n)[0].normalTexture, n + ': hilo');
});

test('la pelusa son capas cada vez más transparentes', () => {
  for (const n of CON_PELUSA) {
    const pelusa = glb.nodo('Pelusa_' + n), p = glb.json.meshes[pelusa.mesh].primitives[0];
    assert.equal(glb.json.materials[p.material].alphaMode, 'BLEND');
    assert.ok(new Set(glb.datos(p.attributes.COLOR_0).map(c => c[3].toFixed(2))).size >= 4, n + ': capas');
  }
});

const ver = `const ver = () => { const r = {}; medi.escena.traverse(o => { if (o.name) { let v = true; for (let p = o; p; p = p.parent) v &&= p.visible; r[o.name] = v; } }); return r; };`;

test('la página cambia al terciopelo de Blender y vuelve', async () => {
  const { antes, con, despues } = await pagina.evaluar(`${ver}
    const originales = () => medi.bases.every(b => b.visible); await medi.aplicarModo('suave'); const antes = originales();
    await medi.aplicarModo('afelpado'); const con = { originales: medi.bases.some(b => b.visible), piezas: ver() };
    await medi.aplicarModo('suave'); return { antes, con, despues: { originales: originales(), piezas: ver() } };`);
  assert.ok(antes && !con.originales && despues.originales);
  for (const n of [...PIEZAS, ...CON_PELUSA.map(x => 'Pelusa_' + x)]) {
    assert.equal(con.piezas[n], true, n);
    assert.equal(despues.piezas[n], false, n);
  }
});

test('si se elige otro aspecto mientras carga, gana el último', async () => {
  const r = await pagina.evaluar(`${ver} const p = medi.aplicarModo('afelpado'); medi.aplicarModo('piel'); await p; return { v: ver().Cuerpo, b: medi.bases[0].visible };`);
  assert.deepEqual(r, { v: false, b: true });
});

test('las piezas de terciopelo están donde las originales y se mueven con ellas', async () => {
  const d = await pagina.evaluar(`
    await medi.aplicarModo('afelpado'); medi.hacer('saludar'); await new Promise(ok => setTimeout(ok, 900));
    medi.escena.updateMatrixWorld(true);
    const centro = (o, pelusa) => { const p = []; o.traverse(m => { if (m.isMesh && !m.name.startsWith('Pelusa')) { const b = m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
      const { x, y, z } = m.matrixWorld.constructor && b.min.clone().add(b.max).multiplyScalar(.5).applyMatrix4(m.matrixWorld); p.push([x, y, z]); } });
      return [0, 1, 2].map(i => p.reduce((s, q) => s + q[i], 0) / p.length); };
    const nombres = ['Cuerpo', 'Brazo_R', 'Brazo_L', 'Pierna_R', 'Pierna_L'];
    return nombres.map((n, i) => { const a = centro(medi.escena.getObjectByName(n)), b = centro(medi.bases[i]); return [n, Math.hypot(...a.map((v, k) => v - b[k]))]; });`);
  for (const [n, distancia] of d) assert.ok(distancia < .03, `${n} se ha ido ${distancia}`);
});

test('la casilla de la M y la exportación a Blender funcionan también en este modo', async () => {
  const r = await pagina.evaluar(`${ver} await medi.aplicarModo('afelpado');
    const c = document.getElementById('emblema'); c.click(); const sin = ver().Emblema_M; c.click(); const con = ver().Emblema_M;
    const buf = new Uint8Array(await medi.exportarBlender()); return { sin, con, glb: String.fromCharCode(...buf.slice(0, 4)) };`);
  assert.deepEqual(r, { sin: false, con: true, glb: 'glTF' });
});
