// El personaje de piel: el GLB que sale de blender/piel.py y cómo lo usa la página
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { leerGlb } from './glb.mjs';
import { abrirPagina } from './navegador.mjs';

const PIEZAS = ['Cuerpo', 'Brazo_L', 'Brazo_R', 'Pierna_L', 'Pierna_R'];
let archivo, glb, pagina;
before(async () => {
  archivo = await readFile(new URL('../medime-piel.glb', import.meta.url));
  glb = leerGlb(archivo);
  pagina = await abrirPagina();
});
after(() => pagina?.cerrar());
const primitiva = n => glb.json.meshes[glb.nodo(n).mesh].primitives[0];
const puntos = n => glb.datos(primitiva(n).attributes.POSITION);

test('es ligero y no exige extensiones', () => {
  const t = glb.json.nodes.filter(n => n.mesh !== undefined).flatMap(n => glb.json.meshes[n.mesh].primitives).reduce((s, p) => s + glb.json.accessors[p.indices].count / 3, 0);
  assert.ok(archivo.length < 3e6, `${archivo.length} bytes`);
  assert.ok(t < 70_000, `${t} triángulos`);
  assert.deepEqual(glb.json.extensionsRequired ?? [], []);
});

test('la piel lleva color, poro y brillo desigual en texturas', () => {
  for (const n of PIEZAS) {
    const m = glb.json.materials[primitiva(n).material];
    assert.ok(m.pbrMetallicRoughness.baseColorTexture && m.normalTexture && m.pbrMetallicRoughness.metallicRoughnessTexture, n);
    assert.equal(m.pbrMetallicRoughness.metallicFactor ?? 1, 0, n + ': no es metal');
  }
});

test('en vez del aro hay un pliegue, con los labios redondeados', () => {
  assert.equal(glb.nodo('Costura'), undefined);
  const radio = (a, b) => { const r = puntos('Cuerpo').filter(([, y]) => Math.abs(y) >= a && Math.abs(y) < b).map(([x, , z]) => Math.hypot(x, z / .9)); return r.reduce((s, v) => s + v, 0) / r.length; };
  assert.ok(radio(0, .003) < .608, 'fondo del pliegue: ' + radio(0, .003));
  assert.ok(radio(.035, .06) > .62, 'labios: ' + radio(.035, .06));
});

test('la página usa su piel con las texturas de Blender y las sombras de contacto al día', async () => {
  const r = await pagina.evaluar(`
    await medi.aplicarModo('cutis'); medi.hacer('saludar');
    let brazo = 0; for (let i = 0; i < 300 && brazo <= .8; i++) { await new Promise(ok => setTimeout(ok, 100)); brazo = medi.contacto.uBrazoB.value[1].y; }
    let materiales = 0, aro = false;
    medi.escena.traverse(o => { if (o.isMesh && o.material.name?.startsWith('Piel')) { let v = true; for (let p = o; p; p = p.parent) v &&= p.visible;
      if (v && o.material.map && o.material.normalMap && o.material.roughnessMap && o.material.customProgramCacheKey().startsWith('piel')) materiales++; } });
    const originales = medi.bases.some(b => b.visible);
    await medi.aplicarModo('piel'); return { materiales, originales, brazoArriba: brazo > .8, vuelve: medi.bases[0].visible };`);
  assert.deepEqual(r, { materiales: 5, originales: false, brazoArriba: true, vuelve: true });
});
