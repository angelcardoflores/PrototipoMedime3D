// Los aspectos que se pueden elegir y cómo conviven las piezas hechas en Blender con las de la página
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './navegador.mjs';

let pagina;
before(async () => { pagina = await abrirPagina(); });
after(() => pagina?.cerrar());
const visibles = `const visibles = n => { let v = 0; medi.escena.traverse(o => { if (o.name === n) { let x = true; for (let p = o; p; p = p.parent) x &&= p.visible; if (x) v++; } }); return v; };`;

test('se puede elegir entre cápsula, esmalte, cristal y fieltro, 3D mate y pelito', async () => {
  const r = await pagina.evaluar(`return [...document.querySelectorAll('#materiales button')].map(b => b.textContent);`);
  assert.deepEqual(r, ['Cápsula', 'Esmalte', 'Cristal y fieltro', '3D mate', 'Pelito']);
});

test('si se elige otro aspecto mientras carga, gana el último', async () => {
  const r = await pagina.evaluar(`${visibles} const p = medi.aplicarModo('pelito'); medi.aplicarModo('suave'); await p; return [visibles('Cuerpo'), medi.bases[0].visible];`);
  assert.deepEqual(r, [0, true]);
});

test('las piezas de Blender están donde las originales y se mueven con ellas', async () => {
  const d = await pagina.evaluar(`
    await medi.aplicarModo('pelito'); medi.hacer('saludar'); await new Promise(ok => setTimeout(ok, 900));
    medi.escena.updateMatrixWorld(true);
    const centro = o => { const p = []; o.traverse(m => { if (m.isMesh && !m.name.startsWith('Pelusa')) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox;
      p.push(b.min.clone().add(b.max).multiplyScalar(.5).applyMatrix4(m.matrixWorld).toArray()); } });
      return [0, 1, 2].map(i => p.reduce((s, q) => s + q[i], 0) / p.length); };
    const visible = n => { let r; medi.escena.traverse(o => { if (o.name === n && o.visible) r = o; }); return r; };
    return ['Cuerpo', 'Brazo_R', 'Brazo_L', 'Pierna_R', 'Pierna_L'].map((n, i) => { const a = centro(visible(n)), b = centro(medi.bases[i]); return [n, Math.hypot(...a.map((v, k) => v - b[k]))]; });`);
  for (const [n, distancia] of d) assert.ok(distancia < .03, `${n} se ha ido ${distancia}`);
});

test('la casilla de la M y la exportación a Blender funcionan también con la cápsula', async () => {
  const r = await pagina.evaluar(`${visibles} await medi.aplicarModo('capsula');
    const c = document.getElementById('emblema'); c.click(); const sin = visibles('Emblema_M'); c.click(); const con = visibles('Emblema_M');
    const buf = new Uint8Array(await medi.exportarBlender()); return { sin, con, glb: String.fromCharCode(...buf.slice(0, 4)) };`);
  assert.deepEqual(r, { sin: 0, con: 1, glb: 'glTF' });
});
