// El personaje de plástico brillante, más alto y esbelto: el GLB que sale de blender/esmalte.py y cómo lo usa la página
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { leerGlb } from './glb.mjs';
import { abrirPagina } from './navegador.mjs';

const RAD = .53, MED = .44, PZ = .97, UNION = -.06;
let archivo, glb, pagina;
before(async () => {
  archivo = await readFile(new URL('../medime-esmalte.glb', import.meta.url));
  glb = leerGlb(archivo);
  pagina = await abrirPagina();
});
after(() => pagina?.cerrar());
const primitiva = n => glb.json.meshes[glb.nodo(n).mesh].primitives[0];
const puntos = n => glb.datos(primitiva(n).attributes.POSITION);
const radio = ([x, , z]) => Math.hypot(x, z / PZ);
const maximo = a => a.reduce((m, v) => Math.max(m, v), -Infinity), minimo = a => a.reduce((m, v) => Math.min(m, v), Infinity);

test('es ligero y no exige extensiones', () => {
  const t = glb.json.nodes.filter(n => n.mesh !== undefined).flatMap(n => glb.json.meshes[n.mesh].primitives).reduce((s, p) => s + glb.json.accessors[p.indices].count / 3, 0);
  assert.ok(archivo.length < 2.5e6, `${archivo.length} bytes`); assert.ok(t < 70_000, `${t} triángulos`);
  assert.deepEqual(glb.json.extensionsRequired ?? [], []);
});

test('es alto y esbelto, y las dos mitades se unen a ras con una línea fina', () => {
  const todo = [...puntos('Cuerpo'), ...puntos('Esmalte_cuerpo')], alto = maximo(todo.map(p => p[1])) - minimo(todo.map(p => p[1]));
  assert.ok(alto / (2 * maximo(todo.map(p => p[0]))) > 1.75, 'proporción');
  const tapa = maximo(puntos('Cuerpo').filter(p => p[1] < .1).map(radio)), fondo = maximo(puntos('Esmalte_cuerpo').filter(p => p[1] > -.3).map(radio));
  assert.ok(Math.abs(tapa - fondo) < .002, `escalón de ${tapa - fondo}`);
  assert.ok(Math.abs(minimo(puntos('Cuerpo').map(p => p[1])) - UNION) < .02);
});

test('es plástico opaco muy pulido', () => {
  for (const n of ['Cuerpo', 'Esmalte_cuerpo', 'Brazo_L', 'Pierna_L']) {
    const m = glb.json.materials[primitiva(n).material];
    assert.equal(m.alphaMode ?? 'OPAQUE', 'OPAQUE'); assert.ok(m.extensions.KHR_materials_clearcoat.clearcoatFactor > .9, n);
    assert.ok((m.extensions.KHR_materials_clearcoat.clearcoatRoughnessFactor ?? 0) < .05 && m.pbrMetallicRoughness.roughnessFactor < .3, n);
  }
});

test('la M sigue la curva del cuerpo nuevo', () => {
  for (const [x, y, z] of puntos('Emblema_M')) {
    const fuera = Math.hypot(x, z / PZ, y - Math.max(-MED, Math.min(MED, y))) - RAD;
    assert.ok(fuera > -.03 && fuera < .012, `${fuera}`);
  }
});

test('en la página la cara, los hombros y el alto se adaptan, y al volver quedan como estaban', async () => {
  const r = await pagina.evaluar(`
    const espera = ms => new Promise(ok => setTimeout(ok, ms)), uno = n => { let r; medi.escena.traverse(o => { if (o.name === n && o.visible) r = o; }); return r; };
    const medir = async n => { await medi.aplicarModo(n); await espera(1200); const torso = medi.bases[0].parent.parent, ojo = torso.children.find(o => o.userData.parte === 'ojo'), hombro = medi.bases[1].parent.parent.parent;
      return { ojo: ojo.position.toArray(), hombro: Math.abs(hombro.position.x), torso: torso.position.y }; };
    const antes = await medir('capsula'), con = await medir('esmalte'); const ve = [!!uno('Esmalte_cuerpo')]; return { antes, con, ve, despues: await medir('capsula') };`);
  const [x, y, z] = r.con.ojo;
  assert.ok(Math.abs(Math.hypot(x, z / PZ) - RAD) < .02 && y > .2 && y < .35, `ojo en ${r.con.ojo}`);
  assert.ok(r.con.hombro < RAD && r.antes.hombro > RAD); assert.ok(Math.abs(r.con.torso - (RAD + MED)) < 1e-6);
  assert.ok(r.ve[0]); assert.equal(r.despues.torso, r.antes.torso); assert.equal(r.despues.hombro, r.antes.hombro);
});

test('exportar a Blender da el mismo personaje base, sea cual sea el aspecto', async () => {
  const exportar = async modo => leerGlb(Buffer.from(await pagina.evaluar(`await medi.aplicarModo('${modo}'); return Array.from(new Uint8Array(await medi.exportarBlender()));`)));
  const [a, b] = [await exportar('suave'), await exportar('esmalte')];
  for (const n of ['Cuerpo', 'Ojo_L', 'Boca', 'Brazo_L', 'Pierna_R', 'Mejilla_L']) assert.deepEqual(b.nodo(n).translation, a.nodo(n).translation, n);
});

test('los pies son los de la cápsula, adaptados: misma forma, algo más estrechos, y salen de dentro del cuerpo', async () => {
  const otra = leerGlb(await readFile(new URL('../medime-capsula.glb', import.meta.url)));
  const suyos = otra.datos(otra.json.meshes[otra.nodo('Pierna_L').mesh].primitives[0].attributes.POSITION), mios = puntos('Pierna_L');
  const lado = (p, i) => maximo(p.map(v => v[i])) - minimo(p.map(v => v[i]));
  for (const i of [0, 2]) { const k = lado(mios, i) / lado(suyos, i); assert.ok(k > .85 && k < .98, `eje ${i}: ${k}`); }
  assert.ok(Math.abs(lado(mios, 1) - lado(suyos, 1)) < .01, 'alto'); assert.ok(Math.abs(minimo(mios.map(p => p[1])) - minimo(suyos.map(p => p[1]))) < .01, 'apoyan en el suelo');
  const r = await pagina.evaluar(`await medi.aplicarModo('esmalte'); await new Promise(ok => setTimeout(ok, 1500)); medi.escena.updateMatrixWorld(true);
    const ver = n => { let r; medi.escena.traverse(o => { if (o.name === n && o.visible) r = o; }); return r; }, cuerpo = ver('Esmalte_cuerpo');
    return ['Pierna_L', 'Pierna_R'].map(n => { const b = ver(n), p = b.geometry.attributes.position, v = b.position.clone(); let alto = -9, fuera, dentroX = 9;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); b.localToWorld(v); dentroX = Math.min(dentroX, Math.abs(v.x)); const y = v.y; cuerpo.worldToLocal(v);
        if (y > alto) { alto = y; fuera = Math.hypot(v.x, v.z / ${PZ}, Math.min(0, v.y + ${MED})) - ${RAD}; } } return { fuera, dentroX }; });`);
  for (const p of r) { assert.ok(p.fuera < -.03, `el remate de arriba asoma: ${p.fuera}`); assert.ok(p.dentroX > .003, `se tocan: ${p.dentroX}`); }
});

test('los pies son crema, del mismo tono que la barriga', async () => {
  const r = await pagina.evaluar(`await medi.aplicarModo('esmalte'); await new Promise(ok => setTimeout(ok, 1500)); medi.escena.updateMatrixWorld(true);
    const { camara, controles, renderer, escena } = medi; controles.minDistance = .5; controles.target.set(0, .3, 0); camara.position.set(0, .4, 2.4); controles.update(); camara.updateMatrixWorld(); renderer.render(escena, camara);
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    const color = (x, y, z) => { const v = camara.position.clone().set(x, y, z).project(camara), cx = Math.round((v.x * .5 + .5) * W), cy = Math.round((v.y * .5 + .5) * H), s = [0, 0, 0]; let n = 0;
      for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++, n++) for (let k = 0; k < 3; k++) s[k] += d[((cy + j) * W + cx + i) * 4 + k]; return s.map(q => q / n); };
    const y = medi.E.y; return { barriga: color(0, .28 + y, .4), izquierdo: color(.2, .07 + y, .2), derecho: color(-.2, .07 + y, .2) };`);
  const luz = ([a, b, c]) => .3 * a + .59 * b + .11 * c;
  for (const n of ['izquierdo', 'derecho']) {
    assert.ok(r[n][0] >= r[n][2] && r[n][0] > 170, `${n}: ${r[n].map(Math.round)}`);
    assert.ok(Math.abs(luz(r[n]) - luz(r.barriga)) < 30, `${n} ${luz(r[n])}, barriga ${luz(r.barriga)}`);
  }
});
