// El otro personaje de la visita: la pantalla es la cara de Medimé vista de cerca. Parece papel recortado a mano: color plano, dos ojos crema
// desiguales, pupilas negras y una boca pequeña de otro color. Se dibuja aquí mismo, sin imágenes.
// Un gesto es una lista de números; al cambiar, cada número va solo hasta el nuevo, y la cara se transforma sin saltos.
// Nunca está triste ni enfadada: escucha o comprende, pero no culpa. Las medidas van en un dibujo de 8 × 5,2, con el centro en 0 y la y hacia arriba
(raizGlobal => {
  const ANCHO = 8, ALTO = 5.2, LIMITES = { lado: 3, arriba: 2.2, abajo: 2.1 };   // hasta dónde llega la cara más grande
  const { CREMA, TINTA } = Paleta, NEGRO = '#120c0c', BOCA = '#4a1220', LENGUA = '#f4776b';
  // El gesto de cada pantalla. En estas, el color es el de la toma que toca; en las demás, el de la calma, y al tomarla, el del premio
  const PARA = {
    toca: 'contenta', cuales: 'lee', luego: 'guino', pregunta: 'curiosa', animo: 'anima', conseguido: 'euforica', cual: 'lee', falta: 'anima', apuntado: 'tranquila', duda: 'comprende',
    como: 'curiosa', quepasa: 'escucha', escucha: 'escucha', aprender: 'picara', respuesta: 'contenta', despedida: 'guino', dia: 'contenta',
  };
  const DE_TOMA = ['toca', 'cuales', 'animo', 'falta', 'dia'], SOL = '#ffd252', NARANJA = '#e0520c', AZUL = '#1f5fb5', FRESA = '#c42a5e';
  // La boca y las cejas, de otro color que destaque sobre el suyo
  const de = (momento, letra, boca, ceja) => ({ fondo: Paleta.MOMENTOS[momento].franja, letra, boca, cejas: [ceja, boca] });
  const COLOR = {
    ayunas: de('ayunas', TINTA, '#ffe48f', '#3f4fb8'), desayuno: de('desayuno', TINTA, '#c2410c', AZUL), comida: de('comida', TINTA, NARANJA, '#1b55cc'), cena: de('cena', TINTA, SOL, '#2c3f9e'),
    noche: de('noche', CREMA, SOL, '#ff9db3'), calma: de('calma', TINTA, FRESA, AZUL), oro: de('oro', TINTA, NARANJA, AZUL),
    // Las de «¿Cómo está hoy?», igual de suaves las tres
    sol: { fondo: '#fcce55', letra: TINTA, boca: NARANJA, cejas: [NARANJA, NARANJA] }, cielo: { fondo: '#8cc4f4', letra: TINTA, boca: AZUL, cejas: [AZUL, AZUL] }, malva: { fondo: '#c3aeec', letra: TINTA, boca: FRESA, cejas: ['#5a45b0', '#5a45b0'] },
  };

  // ---------- Los gestos ----------
  // De cada ojo (i, el de la izquierda; d, el de la derecha): centro, medio ancho, medio alto, cuánto de cuadrado (2, redondo) y cuánto lo tapa el párpado, de 0 a 1.
  // cae: inclinación del párpado. cierre: la raya del ojo cerrado, 1 si se ríe y -1 si duerme. x, y: adónde mira. junta: cuánto se acercan las pupilas.
  // dentro y giro: las cejas, de las esquinas de fuera al centro, y hacia dónde se inclinan
  const BASE = {
    ix: -1.3, iy: .22, irx: 1.02, iry: 1.08, icuad: 2.1, itapa: 0, dx: 1.16, dy: .34, drx: 1.24, dry: 1.26, dcuad: 2.15, dtapa: 0, cae: 0, cierre: 1,
    x: 0, y: 0, junta: .3, pupila: .33, oval: 1.28, bx: -.12, by: -1.47, ancho: .5, curva: .3, lado: .05, grueso: .11, abre: 0, cejas: 1, alza: 0, dentro: 0, giro: 35,
  };
  const GESTOS = {
    contenta: { ancho: .72, curva: .4, junta: .45 },
    lee: { y: -.8, itapa: .12, dtapa: .12, ancho: .36, curva: .2, junta: .25, cejas: .8 },
    curiosa: { x: -.6, y: .1, ix: -1.36, irx: .88, iry: .94, dx: 1.06, dy: .36, drx: 1.32, dry: 1.38, junta: 0, ancho: .36, curva: .26, lado: .1, bx: -.3, cejas: .9, alza: -.05 },
    anima: { ancho: .7, curva: .16, abre: .56, by: -1.26, junta: .3, alza: .08, pupila: .36 },
    euforica: { ix: -1.22, iy: .32, irx: 1.12, iry: 1.16, dy: .42, drx: 1.28, junta: .6, y: .1, pupila: .4, oval: 1.15, ancho: .98, curva: .16, by: -1.18, abre: .7, cejas: 1.2 },
    tranquila: { icuad: 3, dcuad: 3.2, irx: .98, iry: .9, dx: 1.1, drx: 1.06, dry: .98, dy: .26, junta: .4, ancho: 1.7, curva: .5, bx: 0, by: -1.4, grueso: .08 },
    guino: { dtapa: 1, x: .35, ancho: .74, curva: .42, lado: .12, by: -1.4 },
    comprende: { dentro: 1, giro: -52, ancho: .4, curva: .24, pupila: .4, junta: .3, y: .05 },
    escucha: { dentro: 1, giro: -58, alza: .05, ancho: .3, curva: .18, pupila: .42, junta: .2, icuad: 2.3, dcuad: 2.3 },
    picara: { x: .5, y: .45, itapa: .14, dtapa: .14, cae: .08, icuad: 2.6, dcuad: 2.6, junta: 0, ancho: .62, curva: .34, lado: .14 },
    // Las tres de «¿Cómo está hoy?»: no son de Medimé, sino del paciente
    bien: { itapa: 1, dtapa: 1, ancho: 1.05, curva: .16, by: -1, abre: .85, cejas: 0 },
    regular: { itapa: .32, dtapa: .32, ancho: .8, curva: 0, lado: 0, junta: .1, pupila: .4, cejas: 0, grueso: .15 },
    mal: { dentro: 1, giro: -58, ancho: .62, curva: -.36, by: -1.55, lado: 0, y: -.35, pupila: .42, junta: .2, grueso: .15 },
  };
  const partes = nombre => nombre.split('-'), pose = nombre => ({ ...BASE, ...GESTOS[partes(nombre)[0]] });
  const momentoDe = (pantalla, luz) => pantalla === 'conseguido' ? 'oro' : DE_TOMA.includes(pantalla) && luz || 'calma', para = (pantalla, luz) => `${PARA[pantalla]}-${momentoDe(pantalla, luz)}`, color = nombre => COLOR[partes(nombre)[1]], fondo = nombre => color(nombre).fondo, letra = nombre => color(nombre).letra;

  const VOCAL = { a: 2, o: 2, e: 1, i: 1, u: 1 };
  // «hola» → abre en la o, afloja en la l, abre en la a y cierra
  function labios(palabra) {
    const letras = palabra.normalize('NFD').toLowerCase().replace(/[^a-z]/g, ''), v = [];
    for (const silaba of letras.match(/[aeiou]/g) ?? []) v.push(VOCAL[silaba], VOCAL[silaba] - 1);
    return [...v.slice(0, -1), 0];
  }

  // ---------- Las formas: de un gesto, los contornos ----------
  const serie = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), entre = (v, a, b) => Math.max(a, Math.min(b, v));
  // Redondo pero cortado a mano: unas ondas suaves, y otra mínima que cambia con el pulso
  const mano = (a, s, pulso) => 1 + .026 * Math.sin(2 * a + s) + .02 * Math.sin(3 * a + s * 2.3) + .005 * Math.sin(5 * a + s + pulso * 2.1);
  function contorno(cx, cy, rx, ry, n, s, pulso) {
    return serie(80, i => {
      const a = i * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), r = mano(a, s, pulso) * (Math.abs(c) ** n + Math.abs(d) ** n) ** (-1 / n);
      return [cx + rx * r * c, cy + ry * r * d];
    });
  }
  // Lo que queda debajo del párpado. bajo: cuánto está un punto por debajo del corte
  function recortar(puntos, bajo) {
    return puntos.flatMap((b, i) => {
      const a = puntos.at(i - 1), da = bajo(a), db = bajo(b), t = da / (da - db), cruza = da * db < 0 ? [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]] : [];
      return db >= 0 ? [...cruza, b] : cruza;
    });
  }
  function ojo(p, l, s, parpado, pulso) {
    const [x, y, rx, ry, n, suyo] = ['x', 'y', 'rx', 'ry', 'cuad', 'tapa'].map(k => p[l + k]), tapa = entre(Math.max(suyo, parpado), 0, 1);
    if (tapa > .88) return { cerrado: { color: NEGRO, puntos: serie(30, i => { const t = i * 2 - 1; return [x + t * rx * .72, y - .2 + p.cierre * .42 * (.6 - t * t), .1 - .025 * t * t]; }) } };
    const corte = y + ry * (1.12 - 2.05 * tapa), miraX = entre(p.x - s * p.junta, -1, 1), lejos = Math.max(1, Math.hypot(miraX, p.y)), pr = p.pupila, po = pr * p.oval;
    const pupila = contorno(x + miraX / lejos * (rx - pr) * .72, y + p.y / lejos * (ry - po) * .72, pr, po, 2, s * 2 + 4, pulso);
    return { x, y, rx, ry, pupila, contorno: recortar(contorno(x, y, rx, ry, n, s * 1.7 + 2, pulso), ([a, b]) => corte + p.cae * (a - x) - b) };
  }
  // Dos trazos junto a cada ojo; si se van al centro, queda uno
  function cejas(p, l, s, colores) {
    const g = p.giro * Math.PI / 180, sx = Math.sin(g) * s, cy = Math.cos(g), x = p[l + 'x'] + s * p[l + 'rx'] * (.72 - .95 * p.dentro), y = p[l + 'y'] + p[l + 'ry'] * (.98 + .12 * p.dentro) + p.alza - p[l + 'tapa'] * p[l + 'ry'] * .55;
    const gota = (dx, dy, largo, gordo, tinte) => ({ color: tinte, puntos: serie(12, i => [x + dx + sx * largo * i, y + dy + cy * largo * i, Math.max(0, p.cejas) * gordo * (.7 + .3 * i)]) });
    return [gota(0, 0, .3, .085, colores[0]), gota(s * .27, -.13, .1, .075 * entre(1 - p.dentro, 0, 1), colores[1])];
  }
  function boca(p, habla, pulso) {
    const abre = Math.max(0, p.abre) + habla * (p.abre > .3 ? .04 : .15), arriba = t => p.by + p.curva * (t * t - .4) + p.lado * t, gordo = p.grueso * (1 - .55 * Math.min(1, abre * 1.6));
    const labio = serie(40, i => { const t = i * 2 - 1; return [p.bx + p.ancho * t, arriba(t), gordo * (.86 + .14 * t + .05 * Math.sin(4 * t + pulso * 2))]; });
    if (abre < .03) return { labio, dentro: [], lengua: null };
    const bajo = serie(40, i => { const t = 1 - i * 2; return [p.bx + p.ancho * t, arriba(t) - abre * Math.max(0, 1 - Math.abs(t) ** 2.4) ** .6, gordo * .85]; });
    const hondo = arriba(0) - abre;
    return { labio: [...labio, ...bajo], dentro: [...labio, ...bajo].map(([x, y]) => [x, y]), lengua: contorno(p.bx + .08 * p.ancho, hondo + abre * .06, p.ancho * .56, abre * .42, 2, 1, pulso) };
  }
  // habla: 0, 1 o 2. parpado: de 0 a 1. pulso: 0, 1 o 2, para que el trazo respire
  const QUIETA = { habla: 0, parpado: 0, pulso: 0, tintes: COLOR.calma };
  function figura(p, ahora) {
    const { habla, parpado, pulso, tintes } = { ...QUIETA, ...ahora }, ojos = [ojo(p, 'i', -1, parpado, pulso), ojo(p, 'd', 1, parpado, pulso)], b = boca(p, habla, pulso);
    const trazos = [...ojos.filter(o => o.cerrado).map(o => o.cerrado), { color: tintes.boca, puntos: b.labio }, ...cejas(p, 'i', -1, tintes.cejas), ...cejas(p, 'd', 1, tintes.cejas)];
    return { ojos: ojos.filter(o => !o.cerrado), trazos, dentro: b.dentro, lengua: b.lengua };
  }

  // ---------- Pintar ----------
  function rellenar(x, puntos, tinte) { x.fillStyle = tinte; x.beginPath(); puntos.forEach(([a, b]) => x.lineTo(a, b)); x.closePath(); x.fill(); }
  // Un trazo de grosor desigual: cada tramo con el suyo
  function trazar(x, { puntos, color: tinte }) {
    x.strokeStyle = tinte; x.lineCap = 'round';
    for (let i = 1; i < puntos.length; i++) { const [a, b, r] = puntos[i], [c, d] = puntos[i - 1]; if (r < .005) continue; x.lineWidth = r * 2; x.beginPath(); x.moveTo(c, d); x.lineTo(a, b); x.stroke(); }
  }
  function componer(x, f, u) {
    const { width: w, height: h } = x.canvas;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); x.setTransform(u, 0, 0, -u, w / 2, h / 2);
    for (const o of f.ojos) {
      rellenar(x, o.contorno, CREMA); x.strokeStyle = CREMA; x.lineWidth = .08; x.lineJoin = 'round'; x.stroke();   // el borde redondea las esquinas del párpado
      x.globalCompositeOperation = 'source-atop'; rellenar(x, o.pupila, NEGRO); x.globalCompositeOperation = 'source-over';
    }
    if (f.lengua) { x.save(); rellenar(x, f.dentro, BOCA); x.clip(); rellenar(x, f.lengua, LENGUA); x.restore(); }
    f.trazos.forEach(t => trazar(x, t));
  }
  // Una cara quieta en un cuadrado, para la pegatina y las de «¿Cómo está hoy?»
  function retrato(lienzo, nombre) {
    const x = lienzo.getContext('2d'); componer(x, figura(pose(nombre), { tintes: color(nombre) }), lienzo.width / 6.5);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-over'; x.fillStyle = fondo(nombre); x.fillRect(0, 0, lienzo.width, lienzo.height); x.globalCompositeOperation = 'source-over';
    return lienzo;
  }

  // ---------- Viva ----------
  const CIERRA = 80, ABRE = 130;   // el parpadeo, en milisegundos
  const parpadeo = ms => ms < 0 ? 0 : ms < CIERRA ? ms / CIERRA : Math.max(0, 1 - (ms - CIERRA - 40) / ABRE);
  // Un muelle: llega, se pasa un poco y vuelve. A pasos cortos, para que en un móvil lento no se dispare
  function muelle(p, v, meta, ms) {
    for (let queda = Math.min(ms, 300); queda > 0; queda -= 8) for (const k in meta) { v[k] = (v[k] ?? 0) * .85 + (meta[k] - p[k]) * .018; p[k] += v[k]; }
  }
  // alCambiar(nombre): para cambiar a la vez el fondo
  function crear(lienzo, alCambiar) {
    const x = lienzo.getContext('2d'), quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let puesta = null, meta = null, p = null, v = {}, viva = false, ultimo = 0, mirada = { x: 0, y: 0 }, dedo = null, ojeada = { x: 0, y: 0 }, fuera = false, proxima = 2000, cierra = -1e9, proximo = 1500, silabas = [], hablo = 0, salta = -1e9, antes = '';

    // A veces, dos seguidos: a compás parecería una máquina
    const hastaElOtro = () => Math.random() < .2 ? 300 : 2400 + Math.random() * 2800;
    function parpadear(t) {
      if (quieto) return 0;
      if (t > proximo) { cierra = t; proximo = t + hastaElOtro(); }
      return entre(parpadeo(t - cierra), 0, 1);
    }
    function silaba(t) {
      while (silabas.length > 1 && t - hablo > 95) { silabas.shift(); hablo += 95; }
      return silabas[0] ?? 0;
    }
    // Si no hay dedo que seguir, echa ojeadas y vuelve: en esta cara la vida está en las pupilas
    const alAzar = (de, a) => de + Math.random() * (a - de);
    function curiosear(t) {
      if (quieto || t < proxima) return;
      fuera = !fuera; ojeada = fuera ? { x: alAzar(-.6, .6), y: alAzar(-.3, .3) } : { x: 0, y: 0 };
      proxima = t + (fuera ? alAzar(500, 1000) : alAzar(1800, 4400));
    }
    function mirar(t, ms) {
      curiosear(t); if (dedo && t - dedo.t > 3000) dedo = null;
      const a = dedo ?? { x: entre(meta.x + ojeada.x, -1, 1), y: entre(meta.y + ojeada.y, -1, 1) }, paso = quieto ? 1 : 1 - Math.exp(-ms / 55);
      mirada = { x: mirada.x + (a.x - mirada.x) * paso, y: mirada.y + (a.y - mirada.y) * paso };
    }
    function pintar(t, parpado, habla) {
      const pulso = quieto ? 0 : Math.floor(t / 320) % 3, como = [...Object.values({ ...p, ...mirada }).map(n => n.toFixed(3)), parpado, habla, pulso, puesta, lienzo.width].join();
      if (como === antes) return;   // nada se ha movido: no se gasta batería
      antes = como; componer(x, figura({ ...p, ...mirada }, { habla, parpado, pulso, tintes: color(puesta) }), lienzo.width / ANCHO);
    }
    function respirar(t) {
      if (quieto) return;
      const salto = Math.max(0, 1 - (t - salta) / 1500) * Math.abs(Math.sin((t - salta) / 150));
      lienzo.style.transform = `translateY(${(Math.sin(t / 1100) * .5 - salto * 4).toFixed(2)}%)`;
    }
    function paso(t) {
      if (!viva) return;
      const ms = entre(t - ultimo, 0, 300); ultimo = t;
      if (puesta) { muelle(p, v, meta, ms); mirar(t, ms); pintar(t, parpadear(t), silaba(t)); respirar(t); }
      requestAnimationFrame(paso);
    }
    return {
      gesto(nombre) {
        if (nombre.startsWith('euforica') && nombre !== puesta) salta = performance.now() + 100;
        puesta = nombre; meta = pose(nombre); dedo = null;
        if (!p || quieto) { p = { ...meta }; v = {}; }
        alCambiar(nombre);
      },
      mirar(px, py) { dedo = { x: px, y: py, t: performance.now() }; },
      boca(palabra) { silabas = labios(palabra); hablo = performance.now(); },
      vivir(si) { const empieza = si && !viva; viva = si; antes = ''; if (empieza) requestAnimationFrame(paso); },
      estado: () => ({ puesta, mirada }),
    };
  }

  raizGlobal.Cara = { para, pose, fondo, letra, labios, figura, crear, retrato, ANCHO, ALTO, LIMITES };
})(globalThis);
