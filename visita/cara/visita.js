// La página de la visita: pinta lo que dice guion-visita.js y le dice a Medimé, que va en un marco, cómo estar.
// Nada depende del 3D: si no carga, los textos y los botones siguen funcionando
(() => {
  const uno = s => document.querySelector(s);
  const crear = (tipo, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tipo), props); e.append(...hijos); return e; };
  const PAUSA = 600;   // al cambiar de pantalla los botones esperan: así dos toques seguidos no contestan dos cosas
  const app = uno('#app');
  let estado;

  // ---------- Los casos de la prueba: a qué hora la abre y qué había tomado ----------
  const con = (paciente, ...tomadas) => () => tomadas.reduce((d, id) => Dia.responder(d, id, 'tomado'), Dia.nuevo(paciente));
  const CASOS = {
    ayunas: ['7:55', 'en ayunas', con(PACIENTE_VISITA)],
    desayuno: ['8:35', 'le toca el desayuno', con(PACIENTE_VISITA, 'ayunas')],
    toca: ['14:05', 'le toca la comida', con(PACIENTE_VISITA, 'ayunas', 'desayuno')],
    muchas: ['14:05', 'le tocan 12 medicinas', con(muchasMedicinas(), 'ayunas', 'desayuno')],
    rato: ['15:40', 'aún está a tiempo', con(PACIENTE_VISITA, 'ayunas', 'desayuno')],
    tarde: ['18:30', 'ya es muy tarde', con(PACIENTE_VISITA, 'ayunas', 'desayuno')],
    varias: ['22:30', 'todo sin marcar', con(PACIENTE_VISITA)],
    aldia: ['19:30', 'todo al día', con(PACIENTE_VISITA, 'ayunas', 'desayuno', 'comida')],
    cena: ['21:05', 'le toca la cena', con(PACIENTE_VISITA, 'ayunas', 'desayuno', 'comida')],
    noche: ['23:05', 'le toca la de la noche', con(PACIENTE_VISITA, 'ayunas', 'desayuno', 'comida', 'cena')],
  };
  const enMinutos = hora => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
  function caso(cual) {
    const [hora, , dia] = CASOS[cual];
    document.querySelectorAll('#casos button').forEach(b => { b.ariaPressed = String(b.dataset.caso === cual); });
    ir(GuionVisita.abrir(dia(), enMinutos(hora)));
  }
  // Publicada, sin el menú de los casos: la hora del móvil. O un caso, con su nombre en la dirección: #tarde
  function deVerdad() {
    const h = new Date(), ahora = h.getHours() * 60 + h.getMinutes();
    ir(GuionVisita.abrir(con(PACIENTE_VISITA, ...tomadasAntes(PACIENTE_VISITA, ahora))(), ahora));
  }
  const segunDireccion = () => CASOS[location.hash.slice(1)] ? caso(location.hash.slice(1)) : deVerdad();
  uno('#casos').append(...Object.entries(CASOS).map(([cual, [hora, que]]) => {
    const b = crear('button', { type: 'button', onclick: () => caso(cual) }, crear('b', {}, hora), `, ${que}`);
    b.dataset.caso = cual; return b;
  }));

  // ---------- Medimé ----------
  const marco = uno('#escena'), cara = Cara.crear(uno('#cara'), pintarPared), esCara = () => app.dataset.personaje === 'cara';
  const mandar = (orden, valor = '') => marco.contentWindow?.postMessage({ orden, valor: String(valor) }, '*');
  // Medimé, del color de la hora; sin toma, el de la calma, y al tomarla, el del premio
  const momento = () => app.dataset.luz || (app.dataset.animo === 'oro' ? 'oro' : 'calma');
  function mandarAnimo() {
    const { cabeza, m, cuerpo } = Paleta.MOMENTOS[momento()];
    mandar('animo', app.dataset.animo + ':' + [cabeza, m, cuerpo].filter(Boolean).join());
  }
  const hablar = palabra => { mandar('boca', palabra); cara.boca(palabra); };
  const callar = () => Locutor.callar(hablar);
  let llego;
  const listo3D = new Promise(ok => { llego = ok; });
  // No se mira quién envía el aviso: Safari a veces no dice que es el marco. Da igual, porque solo sirve para volver a colocar a Medimé
  addEventListener('message', e => {
    if (e.data?.medime !== 'listo') return;
    encuadrar(); mandarAnimo(); llego();
  });
  const CURVA = 20;   // lo que baja el borde de la tarjeta del centro a los lados, como en visita.css
  const RAYA = 3;   // lo que se separa cada tramo del siguiente
  const AIRE = 12;   // entre la sombra de Medimé y la franja
  const CUERPO = 1 - .11 / 2.06;   // lo que mide su cuerpo sin los pies, respecto a todo él
  function encuadrar() {
    const caja = app.getBoundingClientRect(), hueco = uno('#hueco').getBoundingClientRect();
    ENCUADRES[app.dataset.personaje](caja, hueco, curvarFranja(hueco.height, caja.width));
  }
  // El centro del cuerpo, en medio de lo que queda por encima de la tarjeta, sin pisar la cabecera ni pegarse al texto.
  function encuadrarPastilla(caja, hueco, franja) {
    const techo = hueco.top - caja.top, tarjeta = hueco.bottom - caja.top;
    // Debajo de los pies, la sombra, un poco de aire y la franja del día, que va sobre la tarjeta
    const alto = Math.min((hueco.height - franja - AIRE) / 1.075, hueco.width * .72), reserva = franja + AIRE + alto * .045;
    const medio = Math.max(Math.min(tarjeta / 2, tarjeta - reserva - alto * (1 - CUERPO / 2)), techo + alto * CUERPO / 2);
    mandar('encuadre', JSON.stringify({ pies: medio + alto * (1 - CUERPO / 2), alto }));
    app.style.setProperty('--cielo', tarjeta + 'px');
  }
  // De cerca, solo la cabeza: de lado a lado, y con la junta del cuerpo escondida detrás de la tarjeta. Si no hay sitio para la cara, más pequeña
  const JUNTA = .496, CARA = .385, CABEZA = .497, HOLGURA = .03, ANCHA = .515, ALZA = .097, MIDE = 2.06;   // lo que hay de los pies a la junta y, de ella para arriba, a lo alto de los ojos y de la cabeza, y lo que se esconde de más, por si se balancea; lo que mide de ancho; y cuánto se le alza la cara. Respecto a todo él, que mide MIDE en la escena
  function encuadrarCerca(caja, hueco) {
    const tarjeta = hueco.bottom - caja.top, alto = Math.min(caja.width * 2.08, (tarjeta + CURVA - 30) / (CARA - HOLGURA));
    // La junta, por debajo de la curva allí donde acaba la cabeza: si es más estrecha que la pantalla, la curva aún ha bajado poco
    const llega = Math.min(1, alto * ANCHA / caja.width), junta = tarjeta + CURVA * (1 - Math.sqrt(1 - llega ** 2)) + alto * HOLGURA + 10;
    // Si aún sobra sitio, sube hasta la cabecera. La cara, alzada para que la boca no quede tapada, vuelve mientras a su sitio de siempre; a partir de ahí, solo la mitad, para no dejar mucho color debajo de la boca
    const cabeza = junta - alto * CABEZA, sobra = Math.max(0, cabeza - (hueco.top - caja.top) - 8), sube = Math.min(sobra, (sobra + alto * ALZA) / 2);
    mandar('encuadre', JSON.stringify({ pies: junta - sube + alto * JUNTA, alto, cerca: true, alza: Math.max(0, ALZA - sube / alto) * MIDE, estira: sube / alto }));
    app.style.setProperty('--cielo', cabeza - sube + 69 + 'px');   // las estrellas, en las esquinas que deja libres
  }
  // El día, en una sola franja pegada a la tarjeta y con su misma curva, que es media elipse, partida en un tramo por toma. Devuelve lo que ocupa; en su día no sale: ya está en la lista
  function curvarFranja(hueco, ancho) {
    if (app.dataset.pantalla === 'dia') return 0;
    const sitio = uno('#pegatinas'), todos = [...sitio.children], gruesa = Math.max(28, Math.min(36, hueco * .1)), medio = ancho / 2, paso = ancho / todos.length;
    const baja = x => CURVA * (1 - Math.sqrt(Math.max(0, 1 - ((x - medio) / medio) ** 2))), cae = x => CURVA * (x - medio) / (medio * Math.sqrt(medio ** 2 - (x - medio) ** 2));
    // Los cortes, inclinados como la curva; en las orillas, rectos
    const corte = (n, lado) => { if (n % todos.length === 0) return [n * paso, n * paso]; const x = n * paso + lado * RAYA / 2; return [x, x + cae(x) * gruesa]; };
    const punto = (x, sube) => `${x} ${baja(x) + gruesa - sube}`, arco = giro => `A ${medio} ${CURVA} 0 0 ${giro}`;
    Object.assign(sitio.style, { top: -gruesa + 'px', height: gruesa + CURVA + 'px' });
    todos.forEach((t, n) => {
      const [a, A] = corte(n, 1), [b, B] = corte(n + 1, -1), x = (n + .5) * paso;
      t.style.clipPath = `path("M ${punto(a, 0)} ${arco(1)} ${punto(b, 0)} L ${punto(B, gruesa)} ${arco(0)} ${punto(A, gruesa)} Z")`;
      for (const [k, v] of Object.entries({ '--de': n * paso - 6, '--largo': paso + 12, '--d': gruesa * .62, '--x': x + cae(x) * gruesa / 2, '--y': baja(x) + gruesa / 2 })) t.style.setProperty(k, v + 'px');
      t.style.setProperty('--giro', Math.atan(cae(x)) + 'rad');
    });
    return gruesa;
  }
  // La cara, centrada en lo que dejan libre el texto y la franja. Si es poco, se asoma por encima de ella: mejor unos ojos grandes que una cara diminuta
  function encuadrarCara(caja, hueco, franja) {
    const lienzo = uno('#cara'), alto = hueco.height - franja - 14, { arriba, abajo, lado } = Cara.LIMITES, asoma = alto < 120, u = Math.min(alto / (asoma ? arriba + 1.05 : arriba + abajo), caja.width / (2 * lado + .5));
    // Si sobra sitio, más frente que barbilla, como los bebés
    const medio = hueco.top - caja.top + (asoma ? alto - 1.05 * u : (alto - (arriba + abajo) * u) * .6 + arriba * u), ancho = Cara.ANCHO * u, largo = Cara.ALTO * u, fino = Math.min(devicePixelRatio, 2);
    Object.assign(lienzo.style, { left: (caja.width - ancho) / 2 + 'px', top: medio - largo / 2 + 'px', width: ancho + 'px', height: largo + 'px' });
    if (lienzo.width !== Math.round(ancho * fino)) { lienzo.width = Math.round(ancho * fino); lienzo.height = Math.round(largo * fino); }
    lienzo.dataset.asoma = asoma;
  }
  const ENCUADRES = { pastilla: encuadrarPastilla, cerca: encuadrarCerca, cara: encuadrarCara };
  function pintarPared(nombre) { app.style.setProperty('--pared', Cara.fondo(nombre)); app.style.setProperty('--letra', Cara.letra(nombre)); }
  new ResizeObserver(encuadrar).observe(uno('#hueco')); addEventListener('resize', encuadrar);

  // Miran adonde va el dedo: la cara, y la pastilla de cerca
  app.addEventListener('pointermove', e => {
    const c = uno(esCara() ? '#cara' : '#hueco').getBoundingClientRect(), entre = v => Math.max(-1, Math.min(1, v));
    const x = entre((e.clientX - c.left - c.width / 2) / 170), y = -entre((e.clientY - c.top - c.height * .4) / 200);
    cara.mirar(x, y); if (app.dataset.personaje === 'cerca') mandar('mirar', [x, y]);
  });

  // ---------- Los personajes: la pastilla en 3D, que solo se carga si se usa, entera o de cerca, o la cara a pantalla completa ----------
  // «cerca» es la pastilla ampliada: se pasa de una a otra al tocarla
  const PERSONAJES = { pastilla: 'La pastilla', cara: 'La cara' }, OTRA = { pastilla: 'cerca', cerca: 'pastilla' };
  function personaje(cual) {
    app.dataset.personaje = cual; cara.vivir(cual === 'cara');
    if (cual !== 'cara' && !marco.getAttribute('src')) marco.src = marco.dataset.src;
    document.querySelectorAll('#personajes button').forEach(b => { b.ariaPressed = String((b.dataset.personaje === 'cara') === esCara()); });
    uno('#acercar').ariaLabel = cual === 'cerca' ? 'Ver a Medimé entero' : 'Ver a Medimé de cerca';
    encuadrar();
  }
  uno('#personajes').append(...Object.entries(PERSONAJES).map(([cual, nombre]) => {
    const b = crear('button', { type: 'button', onclick: () => personaje(cual) }, nombre);
    b.dataset.personaje = cual; return b;
  }));

  // ---------- El estilo: de color, o de cristal (cristal.css). Solo cambia el acabado: las formas son las mismas ----------
  const ESTILOS = { color: 'Color', cristal: 'Cristal' };
  function estilo(cual) {
    app.dataset.estilo = cual;
    document.querySelectorAll('#estilos button').forEach(b => { b.ariaPressed = String(b.dataset.estilo === cual); });
  }
  uno('#estilos').append(...Object.entries(ESTILOS).map(([cual, nombre]) => {
    const b = crear('button', { type: 'button', onclick: () => estilo(cual) }, nombre);
    b.dataset.estilo = cual; return b;
  }));

  // ---------- Dibujos ----------
  const FORMA = {
    capsula: '<g transform="rotate(-40 22 22)"><rect x="3" y="13" width="38" height="18" rx="9" fill="#fff"/><path d="M22 13H12a9 9 0 0 0 0 18h10z" fill="#ffb35c"/><rect x="3" y="13" width="38" height="18" rx="9" fill="none" stroke="#23284a" stroke-width="2.500"/></g>',
    comprimido: '<circle cx="22" cy="22" r="15" fill="#fff" stroke="#23284a" stroke-width="2.500"/><path d="M12 22h20" stroke="#23284a" stroke-width="2.500"/>',
  };
  const pastilla = forma => `<svg viewBox="0 0 44 44" aria-hidden="true">${FORMA[forma]}</svg>`;
  const CARAS = { Bien: 'bien-sol', Regular: 'regular-cielo', Mal: 'mal-malva' };
  const dibujoVoz = si => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="${si ? 'M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11' : 'M16 9.500l5 5M21 9.500l-5 5'}"/></svg>`;

  // ---------- Pintar ----------
  function poner(id, texto) { const e = uno(id); e.textContent = texto ?? ''; e.hidden = !texto; }
  function medicina(m, elegir) {
    const dentro = [crear('span', {}, crear('b', {}, m.nombre), ...m.detalle ? [crear('small', {}, m.detalle)] : [])];
    const sitio = elegir ? crear('button', { type: 'button', ariaPressed: String(m.marcada), onclick: () => tocar('marcar:' + m.clave) }) : crear('li', { className: m.detalle ? '' : 'corta' });
    sitio.innerHTML = pastilla(m.forma); sitio.append(...dentro);
    return elegir ? crear('li', {}, sitio) : sitio;
  }
  function pintarLista(r) {
    const sitio = uno('#lista'), antes = sitio.scrollTop;
    sitio.hidden = !r.lista; sitio.replaceChildren(...(r.lista ?? []).map(m => medicina(m, r.elegir)));
    if (r.elegir) sitio.scrollTop = antes;
  }
  function pintarCaras(si) {
    uno('#caras').hidden = !si;
    uno('#caras').replaceChildren(...si ? Object.entries(CARAS).map(([como, dibujo]) => crear('button', { type: 'button', onclick: () => tocar(como.toLowerCase()) }, Cara.retrato(crear('canvas', { width: 168, height: 168 }), dibujo), como)) : []);
  }
  // ---------- El progreso del día ----------
  const TOMA = {
    ayunas: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>', desayuno: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.500a2.500 2.500 0 0 1 0 5H16"/>',
    comida: '<path d="M8 4v16M5.500 4v4a2.500 2.500 0 0 0 5 0V4M17 20v-6h-2.500c0-5 1-9 2.500-10z"/>', cena: '<path d="M5 10h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM3 11h2M19 11h2M4.500 7h15M12 7V5"/>',
    noche: '<path d="M19 14.500A8 8 0 0 1 9.500 5a8 8 0 1 0 9.500 9.500z"/>',
  };
  const dibujoToma = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${TOMA[id]}</svg>`;
  // El mismo dibujo y el mismo color en la franja y en su día
  function conToma(e, id) { e.dataset.toma = id; e.innerHTML = dibujoToma(id); return e; }
  function filaDelDia(t) {
    const li = conToma(crear('li', { className: t.hecha ? 'hecha' : t.ahora ? 'ahora' : '' }), t.id);
    li.append(crear('b', {}, t.nombre), ' ', crear('span', {}, t.dice));
    return li;
  }
  // No se rehacen, para que solo se vea pintarse el nuevo
  function pintarFranja(lista) {
    const sitio = uno('#pegatinas'); if (sitio.children.length !== lista.length) sitio.replaceChildren(...lista.map(t => conToma(crear('i'), t.id)));
    lista.forEach((t, n) => sitio.children[n].classList.toggle('hecha', t.hecha));
  }
  function pintarProgreso({ progreso: { lleva, de, pegatinas }, tomas }) {
    pintarFranja(pegatinas);
    uno('#progreso').ariaLabel = `Ver su día. Lleva ${lleva} de ${de} tomas`;
    uno('#tomas').hidden = !tomas; uno('#tomas').replaceChildren(...(tomas ?? []).map(filaDelDia));
  }
  const claseDe = (b, i) => [b.grave ? 'grave' : b.igual ? 'igual' : i ? '' : 'principal', b.apagado ? 'apagado' : ''].join(' ').trim();
  const pintarBotones = lista => uno('#botones').replaceChildren(...lista.map((b, i) => crear('button', { type: 'button', className: claseDe(b, i), disabled: !!b.apagado, onclick: () => tocar(b.hacer) }, b.texto)));
  const leer = r => Locutor.decir(r.audios, hablar);
  // Para el panel de la prueba que enseña y cambia lo que se dice (editor-frases.js)
  const avisar = r => document.dispatchEvent(new CustomEvent('visita:pinta', { detail: { pantalla: estado.pantalla, frases: r.frases } }));

  let ocupado = 0;
  function esperar() {
    const suyos = [...document.querySelectorAll('#tarjeta button:not(.apagado)')];
    suyos.forEach(b => { b.disabled = true; }); clearTimeout(ocupado);
    ocupado = setTimeout(() => suyos.forEach(b => { b.disabled = false; }), PAUSA);
  }
  function pintar() {
    const r = GuionVisita.pantalla(estado);
    Object.assign(app.dataset, { pantalla: estado.pantalla, animo: r.animo, luz: r.luz ?? '' }); app.classList.toggle('pegatina', !!r.pegatina);
    uno('#cabecera').textContent = r.cabecera;
    for (const id of ['titulo', 'texto']) poner('#' + id, r[id]);
    pintarLista(r); pintarProgreso(r); pintarCaras(r.caras); pintarBotones(r.botones);
    uno('#deshacer').hidden = !r.deshacer; uno('#nota').hidden = true;
    cara.gesto(Cara.para(estado.pantalla, app.dataset.luz)); if (r.pegatina) Cara.retrato(uno('#premio canvas'), 'contenta-' + estado.ids.at(-1));
    encuadrar(); mandarAnimo(); avisar(r);
    return r;
  }
  function ir(nuevo) {
    estado = nuevo;
    const r = pintar(), t = uno('#tarjeta');
    t.classList.remove('entra'); void t.offsetWidth; t.classList.add('entra');
    uno('#lista').scrollTop = 0; esperar(); leer(r);
  }

  // ---------- Lo que toca el paciente ----------
  function tocar(accion) {
    if (accion.startsWith('llamar:')) return poner('#nota', 'En esta prueba no se llama de verdad.');
    const nuevo = GuionVisita.tocar(estado, accion);
    if (nuevo.pantalla === estado.pantalla && accion.startsWith('marcar:')) { estado = nuevo; pintar(); return; }
    navigator.vibrate?.(30); ir(nuevo);
  }
  uno('#deshacer').onclick = () => tocar('deshacer'); uno('#progreso').onclick = () => tocar('dia');
  uno('#acercar').onclick = () => { navigator.vibrate?.(30); personaje(OTRA[app.dataset.personaje]); };

  // ---------- Voz ----------
  const pintarVoz = () => { uno('#voz').innerHTML = dibujoVoz(!Voz.callada()); uno('#voz').ariaChecked = String(!Voz.callada()); };
  // Con la voz apagada, encenderla ya lo lee
  const escuchar = () => { if (Voz.callada()) uno('#voz').click(); else leer(GuionVisita.pantalla(estado)); };
  uno('#voz').onclick = () => { Voz.activar(Voz.callada()); pintarVoz(); if (Voz.callada()) callar(); else leer(GuionVisita.pantalla(estado)); };

  pintarVoz();
  const solo = document.body.dataset.solo, pide = new URLSearchParams(location.search);
  const estiloPedido = () => pide.has('cristal') ? 'cristal' : app.dataset.estilo;   // visita.html?cristal abre así
  personaje(solo ?? (['cara', 'cerca'].find(cual => pide.has(cual)) ?? 'pastilla'));
  estilo(estiloPedido()); if (solo) segunDireccion(); else caso('toca');
  // Si el 3D no llega, se sigue sin él
  window.Visita = { caso, personaje, estilo, escuchar, cara: cara.estado, pantalla: () => estado.pantalla, listo: esCara() ? Promise.resolve() : Promise.race([listo3D, new Promise(ok => setTimeout(ok, 15_000))]) };
})();
