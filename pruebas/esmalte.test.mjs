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

// Sin capa de barniz: en el borde de la silueta, three.js la oscurece y a densidad normal se ve un contorno que parpadea
test('es plástico opaco y pulido, sin capa de barniz', () => {
  for (const n of ['Cuerpo', 'Esmalte_cuerpo', 'Brazo_L', 'Pierna_L']) {
    const m = glb.json.materials[primitiva(n).material];
    assert.equal(m.alphaMode ?? 'OPAQUE', 'OPAQUE'); assert.ok(!(m.extensions?.KHR_materials_clearcoat?.clearcoatFactor > 0), n);
    assert.ok(m.pbrMetallicRoughness.roughnessFactor < .3, n);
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

// Deja los brazos a una altura aunque haya un gesto en marcha
const manos = `const uno = n => { let r; medi.escena.traverse(o => { if (o.name === n) { let v = true; for (let p = o; p; p = p.parent) v &&= p.visible; if (v) r = o; } }); return r; };
  const espera = ms => new Promise(ok => setTimeout(ok, ms)), claves = ['brazoDe', 'brazoIz', 'brazoDeX', 'brazoIzX'];
  const fijar = async v => { for (const b of claves) Object.defineProperty(medi.E, b, { configurable: true, enumerable: true, get: () => v[b] ?? 0, set() {} }); await espera(1500); medi.escena.updateMatrixWorld(true); };
  const soltar = () => { for (const b of claves) Object.defineProperty(medi.E, b, { configurable: true, enumerable: true, writable: true, value: 0 }); };
  const seVen = () => ['Brazo_L', 'Brazo_R'].map(n => !!uno(n));`;

test('en vez de brazos tiene manoplas con pulgar, una reflejo de la otra', () => {
  const p = puntos('Brazo_L'), q = puntos('Brazo_R'), lado = i => maximo(p.map(v => v[i])) - minimo(p.map(v => v[i]));
  for (const i of [0, 1, 2]) assert.ok(lado(i) > .1 && lado(i) < .34, `eje ${i}: ${lado(i)}`);
  assert.ok(minimo(p.map(v => Math.hypot(...v))) > .1, 'separada del hombro');
  assert.ok(Math.abs(maximo(p.map(v => v[0])) + minimo(q.map(v => v[0]))) < 1e-3, 'reflejo');
  // El pulgar: la silueta tiene un entrante, así que ocupa bastante menos que su contorno tensado
  const s = p.map(([x, y]) => [x, y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), giro = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const media = l => { const h = []; for (const c of l) { while (h.length > 1 && giro(h.at(-2), h.at(-1), c) <= 0) h.pop(); h.push(c); } return h; };
  const borde = [...media(s).slice(0, -1), ...media([...s].reverse()).slice(0, -1)];
  const hueco = maximo(borde.map((a, i) => { const b = borde[(i + 1) % borde.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }));
  assert.ok(hueco > .05, `sin pulgar: ${hueco}`);
});

test('las manos solo salen cuando el gesto las levanta', async () => {
  const r = await pagina.evaluar(`${manos} await medi.aplicarModo('esmalte');
    await fijar({}); const reposo = seVen(); await fijar({ brazoDeX: .55, brazoIzX: -.55 }); const andando = seVen(); await fijar({ brazoDe: .3, brazoIz: .3 }); const encogida = seVen();
    await fijar({ brazoDe: 2.1 }); const saludo = seVen(); await fijar({ brazoDe: 1.6, brazoIz: 1.6 }); const salto = seVen();
    await fijar({}); await medi.aplicarModo('capsula'); await espera(800); const capsula = seVen(); soltar(); return { reposo, andando, encogida, saludo, salto, capsula };`);
  assert.deepEqual(r, { reposo: [false, false], andando: [false, false], encogida: [false, false], saludo: [true, false], salto: [true, true], capsula: [true, true] });
});

test('la mano levantada queda fuera del cuerpo, cerca de él', async () => {
  const r = await pagina.evaluar(`${manos} await medi.aplicarModo('esmalte'); const r = [];
    for (const alto of [1.5, 1.85, 2.3]) { await fijar({ brazoDe: alto }); const b = uno('Brazo_L'), cuerpo = uno('Esmalte_cuerpo'), p = b.geometry.attributes.position, v = b.position.clone(); let d = 9;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); b.localToWorld(v); cuerpo.worldToLocal(v); d = Math.min(d, Math.hypot(v.x, v.z / ${PZ}, Math.max(0, Math.abs(v.y) - ${MED})) - ${RAD}); } r.push(d); }
    soltar(); return r;`);
  for (const d of r) assert.ok(d > .01 && d < .16, `a ${r}`);
});

test('al saludar la mano sale y se vuelve a esconder', async () => {
  const r = await pagina.evaluar(`${manos} await medi.aplicarModo('esmalte'); medi.hacer('guino'); await espera(4000); const antes = seVen()[0]; medi.hacer('saludar');
    const hasta = async v => { for (let i = 0; i < 300 && seVen()[0] !== v; i++) await espera(100); return seVen()[0]; }; return [antes, await hasta(true), await hasta(false)];`);
  assert.deepEqual(r, [false, true, false]);
});

test('la luz es difusa: da volumen, pero en la cabeza no se reflejan formas con borde', async () => {
  const r = await pagina.evaluar(`await medi.aplicarModo('esmalte'); medi.hacer('guino'); await new Promise(ok => setTimeout(ok, 4000)); medi.escena.updateMatrixWorld(true);
    const { camara, controles, renderer, escena } = medi; controles.target.set(0, .95, 0); camara.position.set(0, 1.15, 4.6); controles.update(); camara.updateMatrixWorld(); renderer.render(escena, camara);
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    // Una fila a lo ancho del cuerpo, sin llegar a los bordes
    let cuerpo; escena.traverse(o => { if (o.name === 'Esmalte_cuerpo' && o.visible) cuerpo = o; });
    const fila = y => Array.from({ length: 61 }, (_, i) => { const x = (i / 30 - 1) * .4, v = cuerpo.localToWorld(camara.position.clone().set(x, y, ${PZ} * Math.sqrt(${RAD} ** 2 - x * x))).project(camara);
      const k = (Math.round((v.y * .5 + .5) * H) * W + Math.round((v.x * .5 + .5) * W)) * 4; return [...d.slice(k, k + 3)]; });
    return { cabeza: fila(.43), barriga: fila(-.14) };`);
  const luz = ([a, b, c]) => .3 * a + .59 * b + .11 * c, c = r.cabeza.map(luz);
  const salto = maximo(c.slice(2).map((v, i) => Math.abs(v - c[i])));
  assert.ok(salto < 8, `se ve el borde de un reflejo: salto de ${salto}`); assert.ok(maximo(c) - minimo(c) > 15, `sin volumen: ${maximo(c) - minimo(c)}`);
  const [a, , b] = r.barriga[30]; assert.ok(a - b > 6 && a - b < 40 && a > 215, `el crema: ${r.barriga[30]}`);
});

test('a densidad normal, como en Windows, la silueta no tiene un contorno oscuro que parpadee', async () => {
  const r = await pagina.evaluar(`await medi.aplicarModo('esmalte'); medi.hacer('guino'); await new Promise(ok => setTimeout(ok, 4000));
    const { camara, controles, renderer, escena } = medi; renderer.setPixelRatio(1); controles.target.set(0, .95, 0); camara.position.set(0, 1.15, 4.6); controles.update(); camara.updateMatrixWorld(); escena.updateMatrixWorld(true); renderer.render(escena, camara);
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    const luz = (x, y) => { const k = (y * W + x) * 4; return .3 * d[k] + .59 * d[k + 1] + .11 * d[k + 2]; };
    let cuerpo; escena.traverse(o => { if (o.name === 'Esmalte_cuerpo' && o.visible) cuerpo = o; });
    // Por cada altura, de dentro afuera a lo largo de la fila que cruza el borde: cuánto baja la luz por debajo del cuerpo y del fondo
    // Sin contar la línea de la unión, que sí tiene que verse
    return Array.from({ length: 81 }, (_, i) => (i - 40) / 100).filter(y => Math.abs(y - ${UNION}) > .02).flatMap(y => [-1, 1].map(lado => { const v = cuerpo.localToWorld(camara.position.clone().set(lado * ${RAD}, y, 0)).project(camara);
      const x = Math.round((v.x * .5 + .5) * W), f = Math.round((v.y * .5 + .5) * H), fila = Array.from({ length: 17 }, (_, i) => luz(x + lado * (i - 8), f));
      return Math.min(fila[0], fila[16]) - Math.min(...fila); }));`);
  const peores = r.filter(h => h >= 10);
  assert.ok(peores.length === 0, `contorno oscuro en ${peores.length} de ${r.length} filas: ${peores.map(Math.round)}`);
});

test('la línea de la unión se ve, pero no tiembla al moverse menos de un píxel', async () => {
  const r = await pagina.evaluar(`await medi.aplicarModo('esmalte'); medi.hacer('guino'); await new Promise(ok => setTimeout(ok, 4000));
    const { camara, controles, renderer, escena } = medi; renderer.setPixelRatio(1); controles.target.set(0, .95, 0); camara.position.set(0, 1.15, 4.6); controles.update(); escena.updateMatrixWorld(true);
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4);
    let cuerpo; escena.traverse(o => { if (o.name === 'Esmalte_cuerpo' && o.visible) cuerpo = o; });
    const paso = 2 * camara.position.distanceTo(controles.target) * Math.tan(camara.fov * Math.PI / 360) / H / 5, base = camara.position.y;
    // Cinco tomas, subiendo la cámara un quinto de píxel cada vez. En cada columna, cuánto más oscura es la línea que lo que tiene encima y debajo
    return Array.from({ length: 5 }, (_, k) => {
      camara.position.y = base + k * paso; camara.updateMatrixWorld(); renderer.render(escena, camara); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
      const luz = (x, y) => { const i = (y * W + x) * 4; return .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; };
      return Array.from({ length: 21 }, (_, c) => { const x0 = (c - 10) * .02, v = cuerpo.localToWorld(camara.position.clone().set(x0, ${UNION}, .97 * Math.sqrt(.53 ** 2 - x0 * x0))).project(camara);
        const x = Math.round((v.x * .5 + .5) * W), y = Math.round((v.y * .5 + .5) * H), cerca = [];
        for (let j = -4; j <= 4; j++) cerca.push(luz(x, y + j));
        return Math.min(luz(x, y - 8), luz(x, y + 8)) - Math.min(...cerca); });
    });`);
  const columnas = r[0].map((_, c) => r.map(t => t[c])), media = a => a.reduce((s, v) => s + v, 0) / a.length;
  // La peor columna: con la media, unos trocitos grises sueltos pasaban desapercibidos. 6 de 255 ya no se aprecia
  const cambios = columnas.map(c => Math.max(...c) - Math.min(...c)), tiembla = Math.max(...cambios), marca = media(r.flat());
  assert.ok(marca > 4, `no se ve la línea: ${marca}`); assert.ok(marca < 35, `la línea, demasiado marcada: ${marca}`);
  assert.ok(tiembla < 6, `la línea cambia hasta ${tiembla.toFixed(1)} de una toma a otra (se ve ${marca.toFixed(1)}): ${cambios.map(Math.round)}`);
});
