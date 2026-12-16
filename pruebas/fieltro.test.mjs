// El personaje con cúpula de cristal y cuerpo de fieltro: el GLB que sale de blender/fieltro.py y cómo lo usa la página
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { leerGlb } from './glb.mjs';
import { abrirPagina } from './navegador.mjs';

let archivo, glb, pagina;
before(async () => {
  archivo = await readFile(new URL('../medime-fieltro.glb', import.meta.url));
  glb = leerGlb(archivo);
  pagina = await abrirPagina();
});
after(() => pagina?.cerrar());
const primitivas = n => glb.json.meshes[glb.nodo(n).mesh].primitives;
const puntos = n => primitivas(n).flatMap(p => glb.datos(p.attributes.POSITION));
const materialDe = n => glb.json.materials[primitivas(n)[0].material];
const maximo = a => a.reduce((m, v) => Math.max(m, v), -Infinity), minimo = a => a.reduce((m, v) => Math.min(m, v), Infinity);

test('pesa menos de 5 MB, tiene menos de 140.000 triángulos y no exige extensiones', () => {
  const t = glb.json.nodes.filter(n => n.mesh !== undefined).flatMap(n => glb.json.meshes[n.mesh].primitives).reduce((s, p) => s + glb.json.accessors[p.indices].count / 3, 0);
  assert.ok(archivo.length < 5e6, `${archivo.length} bytes`);
  assert.ok(t < 140_000, `${t} triángulos`);
  assert.deepEqual(glb.json.extensionsRequired ?? [], []);
});

test('la cúpula es de cristal y el cuerpo, de fieltro opaco', () => {
  const cristal = materialDe('Cupula'), fieltro = materialDe('Cuerpo');
  assert.equal(cristal.alphaMode, 'BLEND'); assert.ok(cristal.pbrMetallicRoughness.roughnessFactor < .15);
  assert.equal(fieltro.alphaMode ?? 'OPAQUE', 'OPAQUE'); assert.ok(fieltro.normalTexture && fieltro.pbrMetallicRoughness.baseColorTexture);
  assert.ok((fieltro.pbrMetallicRoughness.roughnessFactor ?? 1) > .8);
  assert.ok(minimo(puntos('Cupula').map(p => p[1])) > -.1 && maximo(puntos('Cuerpo').map(p => p[1])) < .06, 'cada uno en su mitad');
});

test('las chispas brillan y están todas dentro de la cúpula, también al girar', () => {
  const p = puntos('Chispas');
  for (const { material } of primitivas('Chispas')) assert.ok(maximo(glb.json.materials[material].emissiveFactor) > .7);
  for (const [x, y, z] of p) assert.ok(y > .03 && Math.hypot(x, z, Math.max(0, y - .28)) < .598 * .9, `${[x, y, z]}`);
});

test('tiene orejas a los lados, costura, cejas y la M por fuera del fieltro', () => {
  for (const n of ['Puntadas', 'Ceja_L', 'Ceja_R', 'Emblema_M', 'Pelillos_Cuerpo']) assert.ok(glb.nodo(n), n);
  assert.ok(glb.nodo('Oreja_L').translation[0] > .6 && glb.nodo('Oreja_R').translation[0] < -.6);
  const fuera = ([x, y, z]) => Math.hypot(x, z / .9, y - Math.max(-.28, Math.min(.28, y)));
  assert.ok(maximo(puntos('Emblema_M').map(fuera)) > maximo(puntos('Cuerpo').filter(p => p[1] < -.1).map(fuera)));
});

test('las orejas van encajadas en el cristal, sin asomar por dentro de la cúpula', () => {
  for (const n of ['Oreja_L', 'Oreja_R']) {
    const [tx, ty, tz] = glb.nodo(n).translation;
    assert.ok(Math.abs(tx) < .68, `${n} a ${tx}`);
    for (const pieza of [n, 'Pelusa_' + n, 'Pelillos_' + n]) {
      const r = minimo(puntos(pieza).map(([x, y, z]) => Math.hypot(x + tx, (z + tz) / .9, Math.max(0, y + ty - .28))));
      assert.ok(r > .598, `${pieza} llega a ${r}`);
    }
  }
});

test('el fieltro es crema, y la M y la costura, azules', () => {
  const puntas = glb.datos(primitivas('Pelusa_Cuerpo')[0].attributes.COLOR_0).slice(-500);
  for (const [r, g, b] of puntas) assert.ok(r >= g && g >= b && b > .45, `${[r, g, b]}`);
  for (const n of ['Emblema_M', 'Puntadas']) { const [r, , b] = materialDe(n).pbrMetallicRoughness.baseColorFactor; assert.ok(b > r * 2, n); }
});

test('la página lo muestra, y al volver la cápsula de siempre sigue igual', async () => {
  const r = await pagina.evaluar(`
    const ver = n => { let v = 0; medi.escena.traverse(o => { if (o.name === n) { let x = true; for (let p = o; p; p = p.parent) x &&= p.visible; if (x) v++; } }); return v; };
    const foto = () => ['Cuerpo', 'Cupula', 'Chispas', 'Oreja_L', 'Ceja_R', 'Capsula_cuerpo'].map(ver);
    await medi.aplicarModo('fieltro'); const con = foto(); await medi.aplicarModo('capsula'); return [con, foto()];`);
  assert.deepEqual(r, [[1, 1, 1, 1, 1, 0], [1, 0, 0, 0, 0, 1]]);
});

test('las cejas acompañan a la expresión y las chispas flotan', async () => {
  const r = await pagina.evaluar(`await medi.aplicarModo('fieltro'); const espera = ms => new Promise(ok => setTimeout(ok, ms)); medi.hacer('guino'); await espera(3000);   // que no la pise la entrada
    const uno = n => medi.escena.getObjectByName(n);
    // Cuánto más alto está el extremo de dentro que el de fuera
    const dentro = () => { const c = uno('Ceja_L'); c.updateWorldMatrix(true, false); const p = x => c.localToWorld(c.position.clone().set(x, 0, 0)).y; return p(-.05) - p(.05); };
    // Cuántas bolas de ojo se ven
    const bolas = () => { let n = 0; medi.escena.traverse(o => { if (o.isMesh && o.material.clearcoat === 1 && o.material.color.getHexString() === '1b1420') { let v = true; for (let p = o; p; p = p.parent) v &&= p.visible; n += v; } }); return n; };
    const giro = uno('Chispas').rotation.y;
    // Pide la expresión y espera a que se vea. Un gesto que termina puede devolver la cara a su sitio: por eso insiste
    const llega = async (n, medida, vale) => { let m; for (let i = 0; i < 200; i++) { if (i % 40 === 0) medi.expresion(n); await espera(100); m = medida(); if (vale(m)) break; } return m; };
    const triste = await llega('triste', dentro, m => m > .01), abiertos = bolas();
    const cerrados = await llega('risa', bolas, m => m === 0), picara = await llega('picara', dentro, m => m < -.01);
    return { triste, picara, gira: uno('Chispas').rotation.y !== giro, abiertos, cerrados };`);
  assert.ok(r.triste > .01, `triste ${r.triste}`); assert.ok(r.picara < -.01, `pícara ${r.picara}`); assert.ok(r.gira);
  assert.equal(r.abiertos, 2); assert.equal(r.cerrados, 0, 'con los ojos cerrados de risa no asoma la bola');
});

// Deja los brazos a una altura aunque haya un gesto en marcha, y espera a que se dibuje
const fijar = `const fijar = async alto => { for (const b of ['brazoDe', 'brazoIz']) Object.defineProperty(medi.E, b, { configurable: true, enumerable: true, get: () => alto, set() {} }); await new Promise(ok => setTimeout(ok, 1500)); };
  const soltar = () => { for (const b of ['brazoDe', 'brazoIz']) Object.defineProperty(medi.E, b, { configurable: true, enumerable: true, writable: true, value: 0 }); };`;

test('al levantar el brazo, la mano no se mete en el cristal', async () => {
  const dentro = await pagina.evaluar(`${fijar} await medi.aplicarModo('fieltro');
    const peor = []; for (const alto of [1.85, 2.3]) { await fijar(alto);
      medi.escena.updateMatrixWorld(true); const cupula = medi.escena.getObjectByName('Cupula');
      for (const n of ['Brazo_L', 'Brazo_R']) { let b; medi.escena.traverse(o => { if (o.name === n && o.visible) b = o; }); const p = b.geometry.attributes.position, v = b.position.clone(); let d = 0;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); b.localToWorld(v); cupula.worldToLocal(v); if (v.y > .03) d = Math.max(d, .62 - Math.hypot(v.x, v.z / .9, Math.max(0, v.y - .28))); } peor.push(d); } }
    soltar(); return Math.max(...peor);`);
  assert.ok(dentro < .03, `se mete ${dentro}`);
});

test('al saludar, la mano queda por encima del hombro', async () => {
  const alto = await pagina.evaluar(`${fijar} await medi.aplicarModo('fieltro'); await fijar(2.3); let b; medi.escena.traverse(o => { if (o.name === 'Brazo_L' && o.visible) b = o; }); b.updateWorldMatrix(true, false);
    const y = h => b.localToWorld(b.position.clone().set(.05, h, .05)).y, d = y(-.3) - y(0); soltar(); return d;`);
  assert.ok(alto > .13, `la mano sube ${alto}`);
});

test('el crema se ve crema, no color carne, y de la barriga a las patas no hay salto', async () => {
  const r = await pagina.evaluar(`${fijar} await medi.aplicarModo('fieltro'); medi.hacer('guino'); await new Promise(ok => setTimeout(ok, 6000));
    const { camara, controles, renderer, escena } = medi; controles.minDistance = .5;
    controles.target.set(0, .3, 0); camara.position.set(.3, .35, 2.2); controles.update(); camara.updateMatrixWorld(); renderer.render(escena, camara);
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    // Color medio de un cuadro alrededor de un punto del mundo
    const color = (x, y, z) => { const v = camara.position.clone().set(x, y, z).project(camara), cx = Math.round((v.x * .5 + .5) * W), cy = Math.round((v.y * .5 + .5) * H), s = [0, 0, 0]; let n = 0;
      for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++, n++) for (let k = 0; k < 3; k++) s[k] += d[((cy + j) * W + cx + i) * 4 + k]; return s.map(q => q / n); };
    const y = medi.E.y; return { barriga: color(0, .26 + y, .42), pata: color(.2, .07 + y, .2), centro: color(.3, .5 + y, .45) };`);
  for (const [n, [a, , b]] of Object.entries(r)) assert.ok(a > 120 && (a - b) / a < .17, `${n}: ${r[n].map(Math.round)}`);
  const luz = ([a, b, c]) => .3 * a + .59 * b + .11 * c;
  assert.ok(Math.abs(luz(r.pata) - luz(r.barriga)) < 22, `barriga ${luz(r.barriga)}, pata ${luz(r.pata)}`);
});
