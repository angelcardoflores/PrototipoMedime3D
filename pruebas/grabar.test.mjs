// El vídeo de la entrada tiene que salir con los mismos colores que se ven en la página
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './navegador.mjs';

// Con la gráfica de verdad: por software, Chrome codifica de otra manera y el fallo no aparece
test('el vídeo conserva los colores: ni el fondo ni el crema se queman', async () => {
  const p = await abrirPagina({ grafica: true });
  try {
    const r = await p.evaluar(`await medi.listo; const espera = ms => new Promise(ok => setTimeout(ok, ms));
      medi.renderer.setPixelRatio(2);   // como en una pantalla Retina
      const enlace = new Promise(ok => { HTMLAnchorElement.prototype.click = function () { ok({ href: this.href, nombre: this.download }); }; });
      document.getElementById('grabar').click(); const { href, nombre } = await enlace;
      const v = document.createElement('video'); v.muted = true; v.src = href; await new Promise((ok, mal) => { v.onloadeddata = ok; v.onerror = () => mal(new Error('no se puede reproducir')); });
      v.currentTime = 1e6; await new Promise(ok => { v.onseeked = ok; }); await espera(500);
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d'); x.drawImage(v, 0, 0);
      const en = (a, b) => [...x.getImageData(c.width * a, c.height * b, 1, 1).data].slice(0, 3);
      const libre = !document.getElementById('grabar').disabled;
      return { nombre, ancho: c.width, lienzo: medi.renderer.domElement.width, fondo: en(.04, .05), esquina: en(.96, .05), libre };`);
    assert.match(r.nombre, /^medime-entrada\.(mp4|webm)$/); assert.ok(r.libre, 'el botón vuelve a estar disponible');
    assert.ok(Math.abs(r.ancho - r.lienzo) <= 2, `${r.ancho} de ${r.lienzo}`);
    for (const k of ['fondo', 'esquina']) r[k].forEach((v, i) => assert.ok(Math.abs(v - [243, 244, 247][i]) < 4, `${k}: ${r[k]}`));
  } finally { await p.cerrar(); }
});
