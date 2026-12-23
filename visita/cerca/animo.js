// Medimé vivo, para vivo.html: cambia de color, de gesto y de objeto según el momento. Lo carga pastilla.html con ?incrustada&animo y se maneja con mensajes:
// animo: uno de ANIMOS; si no va del color de siempre, con los suyos detrás: 'agua:#77cfff,#0177a0'. encuadre: { pies, alto, centro }, en píxeles: dónde pisa, cuánto mide en la pantalla y, si no va en medio, su centro; cerca: true, si solo se le va a ver la cabeza. sorbo: brinda con lo que lleva.
// foto: devuelve a la página { medime: 'foto', url, lado }, un recorte cuadrado de cómo está ahora, sin fondo ni sombra
// Es un script normal, y no un módulo, para que funcione también abriendo la página sin servidor
window.crearAnimo = ({ THREE, gsap, escena, camara, controles, renderer, E, REPOSO, GESTOS, ORDENES, expresion, hacer, torso, telas, PARTE, COLORES }) => {
  const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches, tiempo = s => quieto ? 0 : s;
  const ALTO = 2.06;   // lo que mide el personaje de esmalte, en unidades de la escena

  // ---------- Color ----------
  const PIEL = {
    azul: COLORES,
    naranja: { ...COLORES, cabeza: '#ff9433', m: '#d2670f' },
    oro: { cabeza: '#ffbd1a', cuerpo: '#ffdc6b', m: '#c98a00' },
  };
  const deSerie = Object.fromEntries(Object.entries(COLORES).map(([k, v]) => [k, new THREE.Color(v)]));
  const puesto = Object.fromEntries(Object.entries(COLORES).map(([k, v]) => [k, new THREE.Color(v)]));
  // Multiplica el color que trae de Blender, para no perder las sombras horneadas
  function tenir(malla) {
    const parte = PARTE[malla.name]; if (!parte) return;
    const { material } = malla, o = material.userData.color ??= material.color.clone(), a = puesto[parte], de = deSerie[parte];
    material.color.setRGB(o.r * a.r / de.r, o.g * a.g / de.g, o.b * a.b / de.b);
  }
  const pintar = () => { for (const t of telas()) t.traverse(tenir); };
  // Un color de PIEL, o los suyos: '#cabeza,#m' o '#cabeza,#m,#cuerpo'
  function piel(color) {
    const [cabeza, m, cuerpo = COLORES.cuerpo] = color.split(',');
    return PIEL[color] ?? { cabeza, m, cuerpo };
  }
  function ponerColor(color) {
    for (const [parte, valor] of Object.entries(piel(color))) {
      const { r, g, b } = new THREE.Color(valor);
      gsap.to(puesto[parte], { r, g, b, duration: tiempo(.7), ease: 'sine.inOut', overwrite: true, onUpdate: pintar });
    }
  }

  // ---------- Lo que lleva en la mano ----------
  const mate = (color, mas = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...mas });
  const pieza = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const tubo = (g, arriba, abajo, alto, m, y) => pieza(g, new THREE.CylinderGeometry(arriba, abajo, alto, 48), m, 0, y);
  const loza = mate('#fffaf0'), humo = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8 });
  const hilo = x => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x, 0], [x + .05, .1], [x - .04, .2], [x + .03, .32]].map(([a, b]) => new THREE.Vector3(a, b, 0))), 24, .02, 8);
  const HACER = {
    taza(g) {
      tubo(g, .25, .21, .37, loza, 0); tubo(g, .215, .215, .015, mate('#5b3320'), .186);
      pieza(g, new THREE.TorusGeometry(.11, .037, 16, 32), loza, .275);
      const vapor = new THREE.Group(); vapor.position.y = .24; g.add(vapor);
      for (const x of [-.08, .08]) pieza(vapor, hilo(x), humo);
      if (!quieto) gsap.to(vapor.position, { y: .32, duration: 1.3, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    },
    vaso(g) {
      tubo(g, .215, .185, .44, mate('#4aaef5', { roughness: .15 }), -.05);
      tubo(g, .25, .2, .64, new THREE.MeshStandardMaterial({ color: '#e4f5ff', roughness: .1, transparent: true, opacity: .4, depthWrite: false }), 0);
    },
  };
  // mano: la de Blender. Lo coge por donde toca: la taza, por el asa; el vaso, por delante
  const COSAS = { taza: { mano: 'Brazo_R', sitio: new THREE.Vector3(-.28, -.02, -.1) }, vaso: { mano: 'Brazo_L', sitio: new THREE.Vector3(.1, .02, -.3) } };
  for (const [n, c] of Object.entries(COSAS)) { c.g = new THREE.Group(); c.g.visible = false; c.escala = { v: 0 }; HACER[n](c.g); escena.add(c.g); }
  const brindis = { giro: 0 };
  let cosa = null;
  function coger(nombre) {
    if (nombre === cosa) return;
    cosa = nombre;
    for (const [n, c] of Object.entries(COSAS)) gsap.to(c.escala, n === nombre ? { v: 1, duration: tiempo(.5), delay: tiempo(.25), ease: 'back.out(2.2)', overwrite: true } : { v: 0, duration: tiempo(.18), overwrite: true });
  }
  const centro = new THREE.Vector3(), eje = new THREE.Vector3(0, 0, 1);
  function dondeMano(nombre) {
    const m = telas().find(t => t.name === nombre); if (!m) return null;
    const malla = m.isMesh ? m : m.children.find(h => h.isMesh);
    malla.geometry.boundingBox ?? malla.geometry.computeBoundingBox();
    m.updateWorldMatrix(true, false);
    return malla.localToWorld(malla.geometry.boundingBox.getCenter(centro));
  }
  function llevar(c) {
    const mano = c.escala.v > .01 && dondeMano(c.mano);
    c.g.visible = !!mano; if (!mano) return;
    const giro = E.rz + brindis.giro * Math.sign(c.sitio.x);
    c.g.position.copy(c.sitio).applyAxisAngle(eje, giro).add(mano); c.g.rotation.z = giro; c.g.scale.setScalar(c.escala.v); c.g.updateMatrixWorld(true);
  }
  // Se llama justo antes de pintar (más abajo), con el cuerpo ya colocado: si no, el objeto iría un fotograma por detrás de la mano

  // ---------- Gestos ----------
  // Sale desde abajo y saluda, asomado al aviso
  GESTOS.asomarse = tl => {
    tl.set(E, { ...REPOSO, y: -2.4 }).call(() => expresion('contenta', .1))
      .to(E, { y: 0, sy: 1.05, duration: .7, ease: 'back.out(1.5)' }, .5).to(E, { sy: 1, duration: .2 });
    GESTOS.saludar(tl);
  };
  GESTOS.entrada = GESTOS.asomarse;
  // Un saltito con lo que lleva en la mano, sin soltarlo
  GESTOS.botar = tl => {
    tl.call(() => expresion('risa', .2)).to(E, { sy: .9, sx: 1.05, duration: .12 })
      .to(E, { y: .22, sy: 1.06, sx: .97, duration: .2, ease: 'power2.out' }).to(E, { y: 0, sy: .94, sx: 1.03, duration: .18, ease: 'power2.in' }).to(E, { sy: 1, sx: 1, duration: .4, ease: 'elastic.out(1,.4)' });
  };
  // Brinda: levanta el vaso, lo inclina hacia él y asiente
  GESTOS.brindar = tl => {
    tl.call(() => expresion('risa', .15)).to(E, { brazoDe: 1.75, y: .12, rz: -.05, duration: .22, ease: 'back.out(2)' }).to(brindis, { giro: .32, duration: .2 }, '<')
      .to(brindis, { giro: 0, duration: .25 }, '+=.12').to(E, { brazoDe: REPOSO.brazoDe, y: 0, rz: 0, duration: .3, ease: 'power2.out' }, '<');
  };
  GESTOS.fiesta = tl => { GESTOS.celebrar(tl); GESTOS.bailar(tl); };

  // reposo: cómo se queda entre gesto y gesto. rato: lo que hace si el paciente se lo piensa
  const NADA = { brazoIz: 0, brazoDe: 0 };
  const ANIMOS = {
    aviso: { color: 'azul', cosa: null, cara: 'contenta', reposo: NADA, gesto: 'asomarse', rato: 'saludar', cada: 5 },
    cafe: { color: 'naranja', cosa: 'taza', cara: 'contenta', reposo: { brazoIz: 1.25, brazoDe: 0 }, gesto: 'botar', rato: 'botar', cada: 7 },
    agua: { color: 'naranja', cosa: 'vaso', cara: 'contenta', reposo: { brazoIz: 0, brazoDe: 1.25 }, gesto: 'botar', rato: 'brindar', cada: 9 },
    oro: { color: 'oro', cosa: null, cara: 'risa', reposo: { brazoIz: 2.1, brazoDe: 2.1 }, gesto: 'fiesta', rato: 'saltar', cada: 4 },
    senala: { color: 'azul', cosa: null, cara: 'contenta', reposo: { brazoIz: 1.7, brazoDe: 0 }, gesto: 'botar', rato: 'botar', cada: 7 },
    posar: { color: 'azul', cosa: null, cara: 'risa', reposo: { brazoIz: 2, brazoDe: 2, rz: -.12 }, gesto: 'botar', rato: 'botar', cada: 60 },
    calma: { color: 'azul', cosa: null, cara: 'contenta', reposo: NADA, gesto: 'si', rato: 'guino', cada: 8 },
  };
  let actual = null, espera = null, color = null, deCerca = false;
  // De cerca las manos quedan fuera: ni lleva nada ni las levanta para llevarlo. Y la cara, algo más junta y más alta, para que quepa entera
  const CERCA = { junta: .9, alza: .12 }, comoSeVe = a => deCerca && a?.cosa ? { ...a, cosa: null, reposo: NADA } : a;
  const moverse = (gesto, luego) => quieto ? gsap.to(E, { ...REPOSO, duration: 0 }) : hacer(gesto, luego);
  function descansar({ rato, cada }) {
    espera?.kill();
    if (!quieto) espera = gsap.delayedCall(cada, () => moverse(rato, () => descansar(ANIMOS[actual])));
  }
  function cambiarColor(nuevo) {
    if (nuevo === color) return;
    color = nuevo; ponerColor(color);
  }
  function ponerAnimo(valor) {
    const [nombre, suyo] = valor.split(':'), a = comoSeVe(ANIMOS[nombre]); if (!a) return;
    cambiarColor(suyo ?? a.color);
    if (nombre === actual) return;
    actual = nombre; espera?.kill();
    Object.assign(REPOSO, { rz: 0 }, a.reposo); brindis.giro = 0;
    coger(a.cosa); ORDENES.cara(a.cara); moverse(a.gesto, () => descansar(a));
  }
  function brindar() { if (cosa) { espera?.kill(); moverse('brindar', () => descansar(ANIMOS[actual])); } }

  // ---------- Encuadre ----------
  const vista = { pies: innerHeight * .8, alto: innerHeight * .4, lado: 0 }, OJO = 1.1;
  function ajustar() {
    const porUnidad = vista.alto / ALTO, lejos = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * porUnidad);
    renderer.setSize(innerWidth, innerHeight); camara.aspect = innerWidth / innerHeight;
    camara.position.set(0, OJO, lejos); controles.target.set(0, OJO, 0);
    camara.setViewOffset(innerWidth, innerHeight, -vista.lado, innerHeight / 2 + OJO * porUnidad - vista.pies, innerWidth, innerHeight);
  }
  // De cerca, un salto o un balanceo lo sacarían de la pantalla: la cámara va casi con su cabeza y, a medias, se inclina con él. Hacia abajo no, para que pueda agacharse
  const SIGUE = .9, INCLINA = .65, FRENTE = 1.48, frente = new THREE.Vector3();
  function seguir() {
    if (!deCerca) return;
    torso.localToWorld(frente.set(0, .4, 0));
    const x = frente.x * SIGUE, y = OJO + Math.max(0, frente.y - FRENTE) * SIGUE;
    camara.position.set(x, y, camara.position.z); controles.target.set(x, y, 0);
    const [, , , , ladeX, ladeY] = torso.matrixWorld.elements;   // hacia dónde apunta lo alto de su cabeza
    camara.rotateZ(Math.atan2(-ladeX, ladeY) * INCLINA); camara.updateMatrixWorld();
  }
  function acercar(cerca) {
    if (cerca === deCerca) return;
    deCerca = cerca; ajustar(); ORDENES.rasgos(JSON.stringify(cerca ? CERCA : {}));
    if (actual) { const antes = actual; actual = null; ponerAnimo(antes + ':' + color); }
  }
  Object.assign(controles, { minDistance: .1, maxDistance: 200, enableDamping: false });
  let encuadrado = false;
  function encuadrar({ pies, alto, centro = innerWidth / 2, cerca = false }) {
    acercar(cerca);
    gsap.to(vista, { pies, alto, lado: centro - innerWidth / 2, duration: encuadrado ? tiempo(.6) : 0, ease: 'power3.inOut', overwrite: true, onUpdate: ajustar });
    encuadrado = true;
  }

  // ---------- Foto ----------
  // Se recorta al acabar de pintar, que es cuando el dibujo sigue ahí; lo que no es él (la sombra, el confeti) se quita solo para esa imagen
  const LADO = 1.45;   // del recorte, respecto a lo que mide él: caben los brazos levantados
  let quitado = null, pedida = false;
  const esDeEl = o => { let suyo = o.isLight; o.traverse(h => { suyo ||= h === telas()[0]; }); return suyo; };
  function prepararFoto() {
    if (!pedida) return;
    quitado = escena.children.filter(o => o.visible && !esDeEl(o)); quitado.forEach(o => { o.visible = false; });
  }
  function hacerFoto() {
    if (!quitado) return;
    const r = renderer.getPixelRatio(), lado = vista.alto * LADO, medio = vista.pies - (ALTO / 2 + E.y) * vista.alto / ALTO, c = document.createElement('canvas');
    c.width = c.height = Math.round(lado * r);
    c.getContext('2d').drawImage(renderer.domElement, -(innerWidth / 2 + vista.lado - lado / 2) * r, -(medio - lado / 2) * r);
    quitado.forEach(o => { o.visible = true; }); quitado = null; pedida = false;
    parent.postMessage({ medime: 'foto', url: c.toDataURL('image/png'), lado }, '*');
  }
  escena.onBeforeRender = () => { seguir(); Object.values(COSAS).forEach(llevar); prepararFoto(); };
  escena.onAfterRender = hacerFoto;

  Object.assign(ORDENES, { foto() { pedida = true; }, animo: ponerAnimo, encuadre: v => encuadrar(JSON.parse(v)), sorbo: brindar });
  ajustar();

  // Para las pruebas: cómo está ahora mismo
  function estado() {
    const c = COSAS[cosa], mano = c && dondeMano(c.mano);
    return { animo: actual, color, cosa, moviendose: gsap.isTweening(vista), piesPx: vista.pies, cabezaPx: vista.pies - vista.alto, ...mano && { x: mano.x, distancia: c.g.position.distanceTo(mano), tamano: c.g.scale.x } };
  }
  return { ajustar, estado };
};
