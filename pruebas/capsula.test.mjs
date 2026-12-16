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

test('los brazos son una gota lisa y corta que sale de dentro del cuerpo', () => {
  for (const lado of ['L', 'R']) {
    const p = glb.datos(primitiva('Brazo_' + lado).attributes.POSITION);
    const ancho = y => { const x = p.filter(q => Math.abs(q[1] - y) < .012).map(q => q[0]); return Math.max(...x) - Math.min(...x); };
    const anchos = [-.02, -.07, -.12, -.17, -.22].map(ancho);
    for (let i = 1; i < anchos.length; i++) assert.ok(anchos[i] > anchos[i - 1], `${lado}: se estrecha (${anchos.map(a => a.toFixed(3))})`);
    assert.ok(Math.min(...p.map(q => q[1])) > -.38, lado + ': corto');
    // El origen está a .59 del centro del cuerpo: la parte de dentro del hombro queda bajo la superficie
    const dentro = Math.min(...p.filter(q => Math.abs(q[1]) < .02).map(q => (lado === 'L' ? 1 : -1) * q[0]));
    assert.ok(dentro < -.05, `${lado}: hombro a ${dentro}`);
  }
});

test('de la barriga a las patas el tono cambia poco, y la sombra cae sobre la pata', async () => {
  const r = await pagina.evaluar(`
    await medi.aplicarModo('capsula'); medi.hacer('guino'); await new Promise(ok => setTimeout(ok, 3000));
    const { camara, controles, renderer, escena } = medi; controles.minDistance = .5;
    controles.target.set(0, .3, 0); camara.position.set(.3, .35, 2.2); controles.update(); camara.updateMatrixWorld(); renderer.render(escena, camara);
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    const punto = (x, y, z) => { const v = camara.position.clone().set(x, y, z).project(camara); return [Math.round((v.x * .5 + .5) * W), Math.round((v.y * .5 + .5) * H)]; };
    const luz = (x, y) => { const i = (y * W + x) * 4; return .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; };
    // Mediana a lo ancho de la pata: en una sola columna puede caer un reflejo
    const mediana = a => a.sort((p, q) => p - q)[a.length >> 1], paso = Math.round(H * .006);
    const columna = (x, arriba, abajo) => { let m = { salto: -1 };
      for (let y = arriba; y > abajo + paso; y--) { const salto = Math.abs(luz(x, y - paso) - luz(x, y + paso)); if (salto > m.salto) m = { salto, y }; }
      return { salto: m.salto, altoPata: luz(x, m.y - paso), medioPata: luz(x, Math.round((m.y + abajo) / 2)) }; };
    return [-1, 1].map(lado => { const c = [];
      for (let dx = -.09; dx <= .09; dx += .01) { const [x, arriba] = punto(lado * .2 + dx, .34, .3), [, abajo] = punto(lado * .2 + dx, .06, .2); c.push(columna(x, arriba, abajo)); }
      return Object.fromEntries(Object.keys(c[0]).map(k => [k, mediana(c.map(m => m[k]))])); });`);
  for (const p of r) {
    assert.ok(p.salto < 26, `salto de ${p.salto}`);
    assert.ok(p.altoPata < p.medioPata - 3, `pata: ${p.altoPata} arriba y ${p.medioPata} en medio`);
  }
});
