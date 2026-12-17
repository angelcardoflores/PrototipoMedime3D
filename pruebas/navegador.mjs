// Abre pastilla.html en un Chrome sin ventana y deja ejecutar código dentro. Sin dependencias: habla con Chrome por su protocolo de depuración.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8' };

async function servir(sin) {
  const servidor = createServer(async (pet, res) => {
    const nombre = basename(new URL(pet.url, 'http://x').pathname);
    try {
      if (sin.includes(nombre)) throw new Error('no está');
      const datos = await readFile(join(RAIZ, nombre));
      res.writeHead(200, { 'content-type': TIPOS[nombre.split('.').pop()] ?? 'application/octet-stream' }).end(datos);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
  return servidor;
}

function direccionDeDepuracion(chrome) {
  return new Promise((ok, mal) => {
    let salida = '';
    chrome.on('error', mal);
    chrome.on('exit', () => mal(new Error('Chrome se ha cerrado:\n' + salida)));
    chrome.stderr.on('data', d => {
      salida += d;
      const m = salida.match(/DevTools listening on (ws:\S+)/);
      if (m) ok(m[1]);
    });
  });
}

const POR_SOFTWARE = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

// sin: archivos que el servidor hará como que no existen. grafica: dibujar con la tarjeta gráfica de verdad, y no por software.
// ventana: ancho y alto, por ejemplo '390,844' para verla como en un móvil
export async function abrirPagina({ sin = [], grafica = false, ventana = '1200,900' } = {}) {
  const servidor = await servir(sin), perfil = await mkdtemp(join(tmpdir(), 'medime-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + perfil, '--no-first-run',
    ...(grafica ? [] : POR_SOFTWARE), '--window-size=' + ventana, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = new WebSocket(await direccionDeDepuracion(chrome));
  await new Promise(ok => ws.addEventListener('open', ok, { once: true }));

  let n = 0;
  const pendientes = new Map(), errores = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data), p = pendientes.get(m.id);
    if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (!p) return;
    pendientes.delete(m.id);
    m.error ? p.mal(new Error(m.error.message)) : p.ok(m.result);
  });
  // Si Chrome se cae, lo que estaba esperando falla en vez de quedarse colgado
  ws.addEventListener('close', () => {
    for (const p of pendientes.values()) p.mal(new Error('Se ha perdido la conexión con Chrome'));
    pendientes.clear();
  });
  const orden = (method, params = {}, sessionId) => new Promise((ok, mal) => {
    if (ws.readyState !== WebSocket.OPEN) return mal(new Error('Chrome ya no está abierto'));
    pendientes.set(++n, { ok, mal });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });

  const { targetId } = await orden('Target.createTarget', { url: `http://127.0.0.1:${servidor.address().port}/pastilla.html` });
  const { sessionId } = await orden('Target.attachToTarget', { targetId, flatten: true });
  await orden('Runtime.enable', {}, sessionId);
  const evaluar = async expression => {
    const r = await orden('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const cerrar = async () => {
    // Se espera a 'exit' y no a 'close': un proceso auxiliar de Chrome puede dejar abierta la salida de errores
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const cerrado = new Promise(ok => chrome.once('exit', ok));
      chrome.kill(); await cerrado;
    }
    chrome.stderr.destroy();
    ws.close(); servidor.closeAllConnections(); servidor.close();
    await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  const cargar = async () => {
    const limite = Date.now() + 60_000;
    while (!await evaluar('return !!window.medi').catch(() => false)) {
      if (errores.length || Date.now() > limite) throw new Error('La página no ha terminado de cargar: ' + (errores.join('\n') || '¿hay conexión para three.js?'));
      await new Promise(ok => setTimeout(ok, 200));
    }
    await evaluar('await medi.listo');
  };
  try { await cargar(); } catch (e) { await cerrar(); throw e; }
  const captura = async () => Buffer.from((await orden('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64');
  return { evaluar, cerrar, captura };
}
