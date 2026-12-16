// Ejecutar con: node --test --test-concurrency=1 --test-timeout=120000 pruebas/*.test.mjs   (necesita Chrome y conexión)
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { leerGlb } from './glb.mjs';
import { abrirPagina } from './navegador.mjs';

const A_BASE64 = `const b64 = buf => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };`;

let pagina, glb;
const exportar = async () => leerGlb(Buffer.from(await pagina.evaluar(`${A_BASE64} return b64(await medi.exportarBlender());`), 'base64'));
before(async () => { pagina = await abrirPagina(); glb = await exportar(); });
after(() => pagina?.cerrar());

const mallas = () => glb.json.nodes.filter(n => n.mesh !== undefined);
const primitiva = n => glb.json.meshes[n.mesh].primitives[0];

test('lleva las piezas del personaje con su nombre, y nada más', () => {
  const lados = n => [n + '_L', n + '_R'];
  assert.deepEqual(mallas().map(n => n.name).sort(), ['Cuerpo', 'Costura', 'Boca', 'Emblema_M',
    ...['Brazo', 'Pierna', 'Ojo', 'Brillo_grande', 'Brillo_pequeno', 'Mejilla'].flatMap(lados)].sort());
  assert.ok(glb.nodo('Pastilla'));
  assert.equal(glb.json.nodes.length, mallas().length + 1, 'sin grupos vacíos intermedios');
});

test('_L es la izquierda del personaje, que mira hacia +Z: el lado de las X positivas', () => {
  for (const n of ['Brazo', 'Pierna', 'Ojo', 'Mejilla']) {
    assert.ok(glb.nodo(n + '_L').translation[0] > 0, n + '_L');
    assert.ok(glb.nodo(n + '_R').translation[0] < 0, n + '_R');
  }
});

test('los brazos y la cara cuelgan del cuerpo, y los brillos de su ojo', () => {
  const hijos = n => glb.nodo(n).children.map(i => glb.json.nodes[i].name);
  for (const n of ['Brazo_L', 'Brazo_R', 'Ojo_L', 'Ojo_R', 'Boca', 'Emblema_M']) assert.ok(hijos('Cuerpo').includes(n), n);
  assert.deepEqual(hijos('Ojo_L').sort(), ['Brillo_grande_L', 'Brillo_pequeno_L']);
});

test('el origen de brazos y patas está en el hombro y la cadera', () => {
  for (const [n, y] of [['Brazo_L', .05], ['Pierna_L', 0]]) {
    const alturas = glb.datos(primitiva(glb.nodo(n)).attributes.POSITION).map(p => p[1]);
    assert.ok(Math.max(...alturas) < y + .02, `${n}: nada por encima de la articulación (${Math.max(...alturas)})`);
    assert.ok(Math.min(...alturas) < -.3, `${n}: cuelga hacia abajo`);
  }
});

test('todas las mallas tienen UV entre 0 y 1, normales unitarias y la escala aplicada', () => {
  for (const n of mallas()) {
    const { POSITION, NORMAL, TEXCOORD_0 } = primitiva(n).attributes;
    assert.equal(n.scale, undefined, n.name + ': escala');
    assert.equal(n.matrix, undefined, n.name + ': matriz');
    assert.ok(glb.datos(POSITION).flat().every(Number.isFinite), n.name + ': posiciones');
    assert.ok(TEXCOORD_0 !== undefined, n.name + ': sin UV');
    const uv = glb.datos(TEXCOORD_0).flat();
    assert.ok(uv.every(v => v >= -1e-5 && v <= 1 + 1e-5), n.name + ': UV fuera de rango');
    assert.ok(Math.max(...uv) - Math.min(...uv) > .5, n.name + ': UV sin desplegar');
    assert.ok(glb.datos(NORMAL).every(v => Math.abs(Math.hypot(...v) - 1) < 1e-3), n.name + ': normales');
  }
});

test('la costura de las UV de brazos y patas no se nota: las normales de los dos bordes coinciden', () => {
  for (const n of ['Brazo_L', 'Pierna_R']) {
    const { POSITION, NORMAL } = primitiva(glb.nodo(n)).attributes, pos = glb.datos(POSITION), nor = glb.datos(NORMAL), vistas = new Map();
    let repetidos = 0;
    pos.forEach((p, i) => {
      if (Math.hypot(p[0], p[2]) < .001) return;   // en la punta hay puntos distintos casi pegados
      const clave = p.map(v => v.toFixed(5)).join(), otra = vistas.get(clave);
      if (otra) { repetidos++; assert.ok(otra.every((v, k) => Math.abs(v - nor[i][k]) < 1e-2), `${n}: normal distinta en ${clave}`); }
      vistas.set(clave, nor[i]);
    });
    assert.ok(repetidos > 50, n);
  }
});

test('los colores van en materiales con nombre: el cuerpo, azul arriba y crema abajo en una textura', async () => {
  const color = n => glb.json.materials[primitiva(glb.nodo(n)).material];
  assert.deepEqual(new Set(glb.json.materials.map(m => m.name)),
    new Set(['Cuerpo', 'Azul', 'Crema', 'Costura', 'Ojo', 'Brillo', 'Boca', 'Mejilla', 'Emblema']));
  assert.ok(mallas().every(n => primitiva(n).attributes.COLOR_0 === undefined));
  assert.equal(color('Brazo_L').name, 'Azul');
  assert.equal(color('Pierna_L').name, 'Crema');
  assert.equal(color('Mejilla_L').alphaMode, 'BLEND');

  const { POSITION, TEXCOORD_0 } = primitiva(glb.nodo('Cuerpo')).attributes, pos = glb.datos(POSITION), uv = glb.datos(TEXCOORD_0);
  const enAltura = y => uv[pos.findIndex(p => Math.abs(p[1] - y) < .1 && Math.hypot(p[0], p[2]) > .3)];
  const imagen = glb.json.images[glb.json.textures[color('Cuerpo').pbrMetallicRoughness.baseColorTexture.index].source];
  const v = glb.json.bufferViews[imagen.bufferView], png = glb.bin.subarray(v.byteOffset, v.byteOffset + v.byteLength).toString('base64');
  const pixeles = await pagina.evaluar(`
    const b = await createImageBitmap(await (await fetch('data:image/png;base64,${png}')).blob());
    const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d'); g.drawImage(b, 0, 0);
    return ${JSON.stringify([enAltura(.4), enAltura(-.4)])}.map(([x, y]) => [...g.getImageData(Math.min(x * b.width, b.width - 1), Math.min(y * b.height, b.height - 1), 1, 1).data]);`);
  assert.deepEqual(pixeles, [[0x8c, 0xbd, 0xfc, 255], [0xfd, 0xfa, 0xf3, 255]]);
});

test('sale siempre en la misma pose neutra, aunque esté a mitad de un gesto, y no estropea lo que se ve', async () => {
  await pagina.evaluar(`medi.hacer('saltar'); medi.expresion('risa'); medi.aplicarModo('capsula'); await new Promise(ok => setTimeout(ok, 900));`);
  const otro = await exportar();
  const { materiales, piezas, gesto } = await pagina.evaluar(`
    const estado = () => JSON.stringify({ ...medi.C, ...medi.E, _gsap: 0 }), antes = estado();
    const p = medi.exportarBlender();
    const despues = estado();
    await p;
    const m = []; medi.escena.traverse(o => { if (o.isMesh) m.push(o); });
    return { gesto: antes === despues, piezas: m.length, materiales: m.filter(o => !o.material || !o.geometry).length };`);
  assert.deepEqual(otro.json.nodes, glb.json.nodes);
  assert.deepEqual(otro.json.accessors, glb.json.accessors);
  assert.ok(gesto && piezas > 20 && materiales === 0);
});

test('el botón descarga el archivo y vuelve a quedar disponible', async () => {
  const r = await pagina.evaluar(`
    const original = HTMLAnchorElement.prototype.click; let a;
    HTMLAnchorElement.prototype.click = function () { a = this; };
    const b = document.getElementById('blender'); b.click();
    const ocupado = b.disabled;
    for (let i = 0; i < 100 && b.disabled; i++) await new Promise(ok => setTimeout(ok, 50));
    HTMLAnchorElement.prototype.click = original;
    return { nombre: a?.download, ocupado, libre: !b.disabled, texto: b.textContent };`);
  assert.deepEqual(r, { nombre: 'medime-pastilla.glb', ocupado: true, libre: true, texto: 'Exportar a Blender (GLB)' });
});
