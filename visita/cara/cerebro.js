// Lo que entiende y contesta Medimé, sin LLM: compara lo que dice el paciente con frases de ejemplo y contesta con respuestas escritas y
// los datos de su medicación. No sabe nada de la página ni del 3D: recibe una frase y unos datos, y devuelve texto, gesto, botones y acción.
// Es un script normal, y no un módulo, para que funcione también abriendo la página sin servidor.
//
// datos: { minutos, tomas: [{ id, nombre, hora, meds: [{ nombre, uso, cantidad, tomado }] }], farmacia,
//   dejadas: [ids de las tomas que ha dicho que no tomó],
//   medicamentos: [{ nombre, uso, posologia, cuando, acabaHoy, cadaVariosDias, ultimaCaja }], recoger: [{ nombre, detalle, ya, recogido }] }
// respuesta: { intencion, texto, gesto, cara, botones: [{ texto, frase | accion }], accion, contexto }. El contexto se pasa en la frase siguiente
(raizGlobal => {
  // ---------- Palabras ----------
  const normal = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const ARREGLOS = [[/\bq\b/g, 'que'], [/\boy\b/g, 'hoy'], [/\be tomado\b/g, 'he tomado'], [/\ba?h?ogo\b/g, 'ahogo'], [/\bxq\b/g, 'por que']];
  function distancia(a, b) {
    let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const nueva = [i];
      for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      fila = nueva;
    }
    return fila[b.length];
  }
  // Las palabras cortas, sin tolerar erratas: una letra cambia lo que dicen (cena, cera)
  const margen = p => p.length >= 8 ? 2 : p.length >= 5 ? 1 : 0;
  const parecida = (a, b) => a === b || Math.abs(a.length - b.length) <= 2 && distancia(a, b) <= Math.min(margen(a), margen(b));

  // ---------- Lo delicado: se mira antes que nada y con reglas, no por parecido ----------
  const URGENCIA = [
    /(duele|dolor|opresion|presion|aprieta|pincha\w*)\b.*\bpecho/, /(no puedo|cuesta|falta|sin poder)\b.*\b(respirar|aire)/, /\bahog(o|ando|a)\b|asfixi/,
    /desmay|inconsciente|no (me )?responde\b|no (se )?despierta|convulsi|infarto|ictus/, /hincha\w*\b.*\b(lengua|cara|labios?|garganta)|(lengua|cara|labios?|garganta)\b.*\bhincha/,
    /(boca|cara) torcida|no puedo (hablar|mover)/, /sangr\w+ mucho|mucha sangre|vomit\w+ (de )?sangre/,
    /toma\w*\b.*\b(toda la caja|caja entera|bote|muchas|muchos|de golpe|demasiad[ao]s?)\b/, /\b(tom|beb|trag)\w+ .*(lejia|veneno|detergente|amoniaco)/, /\bha tomado (todas|todo|muchas|muchos)\b/,
  ];
  const DESESPERO = /(quiero|quisiera|ganas de) (morir|matar)|suicid|quitarme la vida|no quiero (seguir )?vivi/;
  const REGLAS = [
    ['desespero', f => DESESPERO.test(f)],
    ['urgencia', f => URGENCIA.some(r => r.test(f))],
    ['sintomas', f => /encuentro (muy )?(mal|fatal|peor|regular)|siento (muy )?(mal|rar[ao])|no puedo dormir|\btriste\b|(sube|baja) (la tension|el azucar)|mare(o|ad)|\bduele|(tengo|siento|con) (mucho )?dolor|fiebre|vomit|nausea|sarpullido|ronchas|picor|\bpica|diarrea|alergi|sienta mal|efectos? secundario|hinchad|sangr|(azucar|tension) (muy )?(alt|baj)|me he caido|taquicardia/.test(f)],
    ['dosis', f => /\bdoble\b|dos veces|(tomar\w*|tomado|tomo|tome) (dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|[2-9]|\d\d|mas|menos|otra|media)\b|\bdejar(lo|la)?\b(?! (un )?mensaje)|equivocad|sin querer|por error|(pastilla|medicina|la|lo) de (mi|otr[ao]|un[ao]) |no (me )?(la |lo |las |los )?quiero tomar|\bpartir|machacar|triturar|\baplastar|saltar(me|la|lo)|(cambiar|bajar|subir) (de |la |el )?(dosis|hora|medic)|(adelantar|retrasar)/.test(f)],
    ['mezclas', f => /alcohol|cerveza|\b(con|beber|tomar|copa de|un) vino|ibuprofeno|aspirina|mezclar|\bjunt[ao]s?\b|pomelo|con (leche|zumo|cafe)|embarazada|conducir|puedo tomar .* con /.test(f)],
    ['latome', (f, pregunta) => /(no (se|recuerdo|me acuerdo|estoy segur[ao])|olvidado|olvido)( de)? (si|haber)\b|^(que|cuales) (me )?he tomado/.test(f) || pregunta && /\b(he tomado|me (la |lo )?tome|ya tome)\b/.test(f)],
    ['avisos', f => /que no se me (olvide|pase)|avis(o|os|ame|arme|e|en|as)\b|recorda|recuerda(me|melo)|alarma/.test(f)],
    ['olvido', f => /olvid|\bhe dejado\b|se me (ha )?(paso|pasado)|\bno (me )?(la |lo |las |los )?(he tomado|tome)\b|me (la |lo )?(he )?salt(e|ado)/.test(f)],
    ['tomada', f => /\bhe tomado\b|acabo de tomar|\bya (me )?(la |lo |las |los )?(tome|tomad[ao]s?)\b|^(ya esta|todo tomado|tomad[ao]s?|marcal[ao]s?)$|\bmarca(r|la|lo)?\b.*\btoma/.test(f)],
  ];

  // ---------- Lo demás: por parecido con estos ejemplos ----------
  const EJEMPLOS = {
    saludo: ['hola', 'buenos dias', 'buenas tardes', 'buenas noches', 'hola que tal', 'buenas'],
    gracias: ['gracias', 'muchas gracias', 'muy amable'],
    adios: ['adios', 'hasta manana', 'hasta luego', 'cerrar'],
    quien: ['quien eres', 'como te llamas', 'eres un robot', 'quien es usted', 'eres una persona'],
    ayuda: ['que sabes hacer', 'que puedes hacer', 'ayuda', 'necesito ayuda', 'como funciona esto', 'que te puedo preguntar'],
    hoy: ['que me toca hoy', 'que tengo que tomar hoy', 'dime mis medicinas de hoy', 'que medicinas tomo hoy', 'medicacion de hoy', 'que tomo hoy'],
    siguiente: ['que me toca ahora', 'cual es la siguiente toma', 'que tomo ahora', 'proxima toma', 'que me toca', 'cuando me toca la siguiente', 'que toca'],
    faltan: ['que me falta por tomar', 'que me queda por tomar', 'cuantas me faltan', 'lo que falta', 'cuantas me quedan hoy', 'me falta alguna'],
    manana: ['y manana', 'que me toca manana', 'que tomo manana', 'medicinas de manana'],
    recoger: ['que tengo que recoger en la farmacia', 'cuando puedo ir a por la caja', 'tengo que recoger algo', 'recoger medicinas', 'cuando voy a la farmacia', 'hay algo en la farmacia'],
    repetir: ['repite', 'repitelo', 'otra vez', 'no te he oido', 'que has dicho'],
    callar: ['callate', 'silencio', 'no hables', 'sin voz'],
    caja: ['se me acaba', 'necesito receta', 'me quedan medicinas', 'es la ultima caja', 'cuantas cajas me quedan', 'se me esta acabando', 'renovar la receta', 'no me quedan'],
    paraque: ['paraque es', 'paraque sirve', 'paraque es esta medicina', 'paraque tomo esto'],
    cuando: ['cuando me tomo', 'cuando lo tomo', 'cuando es', 'cuando tengo que tomarla', 'cada cuanto la tomo', 'cuantas veces al dia', 'como se toma', 'como la tomo'],
    medicamentos: ['mis medicamentos', 'ver mis medicinas', 'que medicinas tengo', 'todas mis medicinas', 'lista de medicinas', 'que tomo'],
    prospecto: ['prospecto', 'leer el prospecto', 'ver el prospecto', 'quiero ver el papel de la caja'],
    compartir: ['compartir', 'quiero compartirlo con mi hija', 'que mi hijo vea lo que tomo', 'compartir con un familiar', 'que lo vea mi marido', 'que lo vea mi mujer', 'compartir mi medicacion'],
    farmacia: ['llamar a la farmacia', 'quiero hablar con mi farmaceutico', 'telefono de la farmacia', 'hablar con la farmacia', 'llama a la farmacia'],
  };
  const VACIAS = new Set('a al de del el la los las lo le les un una me mi mis se te su sus y o en con por favor es son que tengo quiero puedo pues oye medime para si esta esto este eso esa no cual'.split(' '));
  const SINONIMOS = [[/^(medicinas?|medicamentos?|medicacion|pastillas?|pildoras?|capsulas?|comprimidos?|tratamiento)$/, 'medicina'],
    [/^(tom(o|ar|a|e|as|ado|arme|arla|arlo|armel[ao]|omel[ao]))$/, 'tomar'], [/^(quedan?|faltan?)$/, 'faltar'], [/^(siguiente|proxima|proximo)$/, 'siguiente'],
    [/^(toca|tocan)$/, 'tocar'], [/^(hij[ao]|niet[ao]|marido|mujer|herman[ao]|familiar(es)?|sobrin[ao])$/, 'familiar'], [/^(vea|vean|ver)$/, 'ver'], [/^(cajas?)$/, 'caja'],
    [/^(farmaceutic[ao]|farmacia)$/, 'farmacia'], [/^(llamar?|llame|telefono|hablar)$/, 'llamar'], [/^(comparti\w+)$/, 'compartir'], [/^(acab\w+|agot\w+|termin\w+)$/, 'acabar'], [/^(ahora|ya)$/, 'ahora']];
  const lema = p => SINONIMOS.find(([r]) => r.test(p))?.[1] ?? p;
  // Lo que se quita por no decir nada, salvo que no quede nada más
  function claves(frase) {
    const todas = frase.replace(/\bpara que\b/g, 'paraque').replace(/\ba que hora\b/g, 'cuando').split(' ').filter(Boolean);
    const dicen = todas.filter(p => !VACIAS.has(p));
    return new Set((dicen.length ? dicen : todas).map(lema));
  }
  const MODELOS = Object.entries(EJEMPLOS).flatMap(([intencion, frases]) => frases.map(f => ({ intencion, claves: claves(f) })));
  // Cada palabra vale más cuantas menos intenciones la usan. Una que no está en ningún ejemplo vale lo máximo: es que habla de otra cosa
  const TOTAL = Object.keys(EJEMPLOS).length, usos = {};
  for (const m of MODELOS) for (const p of m.claves) (usos[p] ??= new Set()).add(m.intencion);
  const peso = p => Math.log(1 + TOTAL / (usos[p]?.size ?? 1));
  const largo = ps => Math.sqrt([...ps].reduce((s, p) => s + peso(p) ** 2, 0));
  function parecido(a, b) {
    let comun = 0;
    for (const p of a) if (b.has(p)) comun += peso(p) ** 2;
    return comun / (largo(a) * largo(b) || 1);
  }
  // Las palabras a las que se corrigen las erratas: las de los ejemplos y las de las reglas
  const VOCABULARIO = [...new Set([...Object.values(EJEMPLOS).flat().join(' ').split(' '),
    ...'pastilla pastillas medicina medicamento tomado respirar pecho duele mareado fiebre farmacia medico alcohol cerveza desayuno comida olvidado olvido olvide encuentro sarpullido doble recoger dejar ahogo desmayado hinchado lengua garganta caja'.split(' ')])].filter(p => p.length >= 5);
  // Bien escritas, aunque se parezcan a otra de la lista
  const CONOCIDAS = new Set([...VOCABULARIO, ...'acabo acabe tomada tomadas tomando tomaba comido pasado pasada partido perro menos todas todos nunca duelen lleva llamo llama llamas cuanto cuantos quedan saben sabes cierto techo hecho hecha noche noches desayuno comida ayunas'.split(' ')]);
  function corregir(p) {
    if (margen(p) === 0 || CONOCIDAS.has(p)) return p;
    return VOCABULARIO.find(v => distancia(v, p) === 1) ?? p;
  }

  // ---------- De qué medicamento y de qué toma habla ----------
  const PALABRAS_TOMA = { ayunas: /\bayunas\b/, desayuno: /desayun|(por|de|a) la manana\b/, comida: /\bcomida\b|\bcomer\b|almuerzo|mediodia/, cena: /\bcena(r)?\b/, noche: /\bnoche\b|acostarme/ };
  const tomaDe = (frase, datos) => datos.tomas.find(t => PALABRAS_TOMA[t.id]?.test(frase));
  // Sin la dosis ni el laboratorio, que casi nadie los dice. Si hay varios que empiezan igual (Sintrom 1 mg y 4 mg), el que se diga entero; si no, todos
  function medicamentosDe(frase, datos) {
    const palabras = frase.split(' ');
    const dichos = datos.medicamentos.filter(m => palabras.some(p => p.length >= 4 && parecida(p, normal(m.nombre).split(' ')[0])));
    const enteros = dichos.filter(m => normal(m.nombre).split(' ').every(p => palabras.some(q => parecida(p, q))));
    return enteros.length === 1 ? enteros : dichos;
  }
  const esDelNombre = (p, m) => normal(m.nombre).split(' ').some((q, i) => i === 0 ? p.length >= 4 && parecida(p, q) : p === q);
  const quitarNombres = (frase, meds) => frase.split(' ').filter(p => !meds.some(m => esDelNombre(p, m))).join(' ');
  // «La de la tensión», «la del azúcar»: por la última palabra de para qué es
  const usoDe = m => normal(m.uso ?? '').split(' ').at(-1);
  const porUso = (frase, datos) => datos.medicamentos.filter(m => usoDe(m).length >= 4 && new RegExp(`\\b(la|el|lo|pastilla|medicina) (del|de la|de el|para el|para la) ${usoDe(m)}\\b`).test(frase));

  // ---------- Entender ----------
  const DE_UN_MEDICAMENTO = ['paraque', 'cuando', 'caja', 'tomada', 'prospecto', 'latome'];
  // Si solo dice un nombre («¿y el enalapril?»), lo mismo que se estaba preguntando; o la ficha
  function porNombre(claves, meds, toma, tema) {
    if ([...claves].some(p => !VACIAS.has(p) && p !== 'medicina') || !(meds.length || toma)) return null;
    if (meds.length) return DE_UN_MEDICAMENTO.includes(tema) ? tema : 'ficha';
    return tema === 'tomada' ? tema : 'toma';
  }
  function porParecido(suyas) {
    const mejor = {};
    for (const m of MODELOS) mejor[m.intencion] = Math.max(mejor[m.intencion] ?? 0, parecido(suyas, m.claves));
    const [intencion, puntos] = Object.entries(mejor).sort((a, b) => b[1] - a[1])[0];
    return puntos >= .62 ? intencion : 'nose';
  }
  // «¿Qué tomo en la cena?» es esa toma, y no todo; «¿cuántas me quedan de enalapril?», la caja, y no lo que falta hoy
  function precisar(intencion, frase, meds, toma) {
    if (meds.length) return intencion === 'faltan' ? 'caja' : intencion;
    const deLaToma = ['hoy', 'siguiente', 'faltan', 'medicamentos'].includes(intencion) || intencion === 'nose' && /\btom(o|ar)\b/.test(frase);
    return toma && deLaToma ? 'toma' : intencion;
  }
  function entender(texto, datos, contexto) {
    const cruda = ARREGLOS.reduce((f, [r, por]) => f.replace(r, por), normal(texto));
    const meds = medicamentosDe(cruda, datos), sinNombres = quitarNombres(cruda, meds);
    const frase = sinNombres.split(' ').map(corregir).join(' ');
    const suyos = meds.length ? meds : porUso(frase, datos);
    const toma = tomaDe(frase, datos), pregunta = /\?\s*$/.test(texto);
    const regla = REGLAS.find(([, cumple]) => cumple(frase, pregunta))?.[0];
    const usos = meds.length ? [] : suyos.map(usoDe), sinToma = (toma ? frase.replace(PALABRAS_TOMA[toma.id], ' ') : frase).split(' ').filter(p => p && !usos.includes(p)).join(' ');
    const intencion = regla ?? porNombre(claves(sinToma), suyos, toma, contexto.tema) ?? precisar(porParecido(claves(sinToma)), sinToma, suyos, toma);
    return { intencion, frase, meds: suyos, toma };
  }

  // ---------- Contestar ----------
  const mayuscula = t => t[0].toUpperCase() + t.slice(1);
  const lista = nombres => nombres.length < 2 ? nombres.join('') : nombres.slice(0, -1).join(', ') + ' y ' + nombres.at(-1);
  const minutos = hora => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
  const pendientes = t => t.meds.filter(m => !m.tomado);
  const sinAcabar = datos => datos.tomas.filter(t => pendientes(t).length);
  const LA_TOMA = { ayunas: 'la de ayunas', desayuno: 'el desayuno', comida: 'la comida', cena: 'la cena', noche: 'la de la noche' };
  const la = t => LA_TOMA[t.id] ?? t.nombre.toLowerCase();
  const LO_DE = { ayunas: 'lo de ayunas', desayuno: 'lo del desayuno', comida: 'lo de la comida', cena: 'lo de la cena', noche: 'lo de la noche' };
  const lo = t => LO_DE[t.id] ?? 'lo de ' + t.nombre.toLowerCase();
  const DE_LA_TOMA = { ayunas: 'en ayunas', desayuno: 'en el desayuno', comida: 'en la comida', cena: 'en la cena', noche: 'por la noche' };
  const en = t => DE_LA_TOMA[t.id] ?? t.nombre.toLowerCase();
  const nombresDe = meds => lista(meds.map(m => m.nombre));
  const llegadas = datos => sinAcabar(datos).filter(t => minutos(t.hora) <= datos.minutos + 60);
  // Pasado este rato no se manda tomar: se pregunta si la tomó. Las 3 horas las tiene que confirmar un farmacéutico
  const ATRASO = 180;
  const atrasada = (t, datos) => datos.minutos - minutos(t.hora) > ATRASO;

  const LLAMAR = { texto: '📞 Llamar a mi farmacia', accion: 'llamar:farmacia' };
  const EMERGENCIAS = { texto: '📞 Llamar al 112', accion: 'llamar:112' };
  const HOY = { texto: '¿Qué me toca ahora?', frase: '¿Qué me toca ahora?' }, RECOGER = { texto: '¿Qué tengo que recoger?', frase: '¿Qué tengo que recoger?' };
  const OLVIDO = { texto: 'Se me olvidó una toma', frase: 'Se me olvidó una toma' };
  const abrir = t => ({ texto: `Ver ${la(t)}`, accion: 'abrir:' + t.id });
  const conFarmacia = (datos, ...otros) => datos.farmacia ? [LLAMAR, ...otros] : otros;
  const preguntarCual = (meds, texto = '¿De qué medicamento?') => ({ texto, cara: 'sorpresa', botones: meds.slice(0, 4).map(m => ({ texto: m.nombre, frase: m.nombre })) });
  const TODO = 'Hoy ya lo tiene todo marcado como tomado. ¡Muy bien!';

  // Lo que dice en Hoy, una cosa cada vez: lo que toca ahora; si no, lo atrasado sin marcar; si no, lo siguiente
  // tipo: ahora, tarde, luego o nada. Lo usa también dia.js, para que la hora se decida en un solo sitio
  function queToca(datos) {
    const de = (tipo, toma) => toma && { tipo, toma }, yaEs = llegadas(datos);
    return de('ahora', yaEs.find(t => !atrasada(t, datos))) ?? de('tarde', yaEs.find(t => atrasada(t, datos) && !datos.dejadas?.includes(t.id)))
      ?? de('luego', datos.tomas.find(t => pendientes(t).length && minutos(t.hora) > datos.minutos + 60)) ?? { tipo: 'nada' };
  }
  function guia(datos) {
    const { tipo, toma } = queToca(datos), QUE = { ahora: () => leToca(toma), tarde: () => siLoTomo(datos, toma) };
    return completar((QUE[tipo] ?? (() => luego(datos, toma)))(), {});
  }
  const leToca = t => ({ texto: `Le toca ${la(t)}: ${nombresDe(pendientes(t))}.`, cara: 'contenta', botones: [{ texto: 'Tomar ahora', accion: 'abrir:' + t.id }, { texto: 'Ya lo he tomado', frase: 'Ya he tomado ' + la(t) }] });
  const siLoTomo = (datos, t) => ({ texto: `${mayuscula(lo(t))} está sin marcar: ${nombresDe(pendientes(t))}. ¿Lo tomó?`, cara: 'sorpresa', espera: { accion: 'marcar:' + t.id, quedan: sinAcabar(datos).flatMap(pendientes).length - pendientes(t).length },
    botones: [{ texto: 'Sí, lo tomé', frase: 'Sí' }, { texto: 'No lo tomé', frase: 'Se me olvidó ' + la(t), accion: 'dejar:' + t.id }] });
  function luego(datos, t) {
    const ya = datos.recoger.filter(r => r.ya && !r.recogido);
    const que = t ? `Ahora no le toca nada. Lo siguiente es ${la(t)}, a las ${t.hora}.` : datos.tomas.length ? sinMas(datos) : 'Hoy no tiene ninguna toma.';
    return { texto: que + (ya.length ? ` Ya puede recoger en su farmacia: ${nombresDe(ya)}.` : ''), cara: 'contenta', botones: ya.length ? [{ texto: 'Ver qué recoger', accion: 'abrir:recoger' }] : [] };
  }
  const sinMas = datos => sinAcabar(datos).length ? 'Hoy no le toca nada más.' : TODO;

  function saludo(datos) {
    const h = datos.minutos / 60;
    if (h < 6) return completar({ texto: 'Es muy tarde. Que descanse: yo sigo aquí por la mañana.', gesto: 'dormirse' }, {});
    const buenos = h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches', r = guia(datos);
    return { ...r, texto: `${buenos}. ${r.texto}`, gesto: 'saludar' };
  }
  // Qué se marca al decir que ya lo ha tomado: la toma o el medicamento que diga; si no, la que toca, solo si ya es su hora
  function paraMarcar(datos, { toma, med }) {
    const donde = sinAcabar(datos).filter(t => (!toma || t.id === toma.id) && (!med || pendientes(t).some(m => m.nombre === med.nombre)));
    const deAhora = donde.filter(t => minutos(t.hora) <= datos.minutos + 60);
    return deAhora.at(-1) ?? (toma || med ? donde[0] : undefined);
  }

  const lleva = (t, med) => !med || t.meds.some(m => m.nombre === med.nombre);
  // La toma por la que pregunta: la que diga; si no, la última a la que ya le ha llegado la hora, mejor si está sin marcar
  function paraConsultar(d, toma, med) {
    const suyas = d.tomas.filter(t => lleva(t, med) && (!toma || t.id === toma.id)), yaHora = suyas.filter(t => minutos(t.hora) <= d.minutos + 60);
    return yaHora.filter(t => pendientes(t).some(m => !med || m.nombre === med.nombre)).at(-1) ?? yaHora.at(-1) ?? suyas[0];
  }
  const fueraDeHoy = (d, med) => ({ texto: `${med.nombre} no está en sus tomas de hoy. Si lo ha tomado o tiene dudas, pregunte en su farmacia.`, cara: 'preocupada', botones: conFarmacia(d, HOY) });

  const RESPUESTAS = {
    desespero: () => ({ intencion: 'urgencia', texto: 'Siento mucho que esté así. No está solo ni sola: llame ahora al 024, que atiende a cualquier hora, gratis, o al 112 si hay peligro.', cara: 'preocupada', botones: [EMERGENCIAS, { texto: '📞 Llamar al 024', accion: 'llamar:024' }] }),
    urgencia: () => ({ texto: 'Eso puede ser grave. Llame ahora al 112. Si puede, tenga a mano sus medicamentos para decirles cuáles toma.', cara: 'preocupada', botones: [EMERGENCIAS] }),
    sintomas: d => ({ texto: 'Siento que no se encuentre bien. Yo no puedo saber a qué se debe: consúltelo con su médico o en su farmacia. Si empeora, le cuesta respirar o le duele el pecho, llame al 112.', cara: 'preocupada', botones: conFarmacia(d, EMERGENCIAS) }),
    dosis: (d, { frase }) => ({ cara: 'preocupada', gesto: 'no', botones: conFarmacia(d, EMERGENCIAS), texto: /tomado|\btome\b|equivocad/.test(frase)
      ? 'Si ha tomado de más o lo que no era, no tome nada más por ahora y llame a su médico o a su farmacia. También puede llamar a Toxicología, al 91 562 04 20. Si se encuentra mal, al 112.'
      : 'No cambie la dosis ni deje de tomarla por su cuenta. Pregúntelo antes a su médico o en su farmacia.' }),
    mezclas: d => ({ texto: 'Eso depende de cada medicamento y yo no se lo puedo asegurar. Antes de tomarlo, pregunte en su farmacia o a su médico.', cara: 'preocupada', botones: conFarmacia(d) }),
    latome(d, { toma, med }) {
      const t = paraConsultar(d, toma, med);
      if (!t) return med ? fueraDeHoy(d, med) : { texto: 'Hoy no tiene ninguna toma.' };
      const suyos = t.meds.filter(m => !med || m.nombre === med.nombre), sin = suyos.filter(m => !m.tomado);
      if (!sin.length) return { texto: `Sí: ${lo(t)} está marcado como tomado.`, gesto: 'si', botones: [abrir(t)] };
      return { texto: `${mayuscula(en(t))} está sin marcar: ${nombresDe(sin)}. Si no recuerda si lo ha tomado, no tome otra por si acaso: pregunte en su farmacia.`, cara: 'preocupada', botones: conFarmacia(d, abrir(t)) };
    },
    olvido: (d, { frase }) => ({ cara: 'preocupada', botones: conFarmacia(d, HOY), texto: /\bayer\b|\banoche\b|otro dia|anteayer/.test(frase)
      ? 'No tome ahora lo de días anteriores. Siga con lo de hoy y, si tiene dudas, pregunte en su farmacia.'
      : 'No tome el doble para compensar. Lo que hay que hacer depende del medicamento y de la hora: pregunte en su farmacia.' }),
    tomada(d, { toma, med }) {
      if (med && !d.tomas.some(t => lleva(t, med))) return fueraDeHoy(d, med);
      if (!sinAcabar(d).length) return { texto: TODO, gesto: 'celebrar' };
      const t = paraMarcar(d, { toma, med });
      if (!t) return ningunaQueMarcar(d, toma || med);
      const que = pendientes(t).filter(m => !med || m.nombre === med.nombre), pronto = minutos(t.hora) > d.minutos + 60;
      const quedan = sinAcabar(d).flatMap(pendientes).length - que.length;
      return { texto: `¿Marco como tomado ${lo(t)}${pronto ? `, que es a las ${t.hora}` : ''}: ${nombresDe(que)}?`,
        botones: [{ texto: 'Sí, ya lo he tomado', frase: 'Sí' }, { texto: 'No', frase: 'No' }], espera: { accion: ['marcar', t.id, ...med ? [med.nombre] : []].join(':'), quedan } };
    },
    avisos: () => ({ texto: 'Puedo ponerle los avisos de cada toma en el calendario del móvil. Se hace aquí, con el botón del calendario.', gesto: 'si', botones: [{ texto: 'Poner los avisos', accion: 'avisos' }] }),
    saludo: d => saludo(d),
    gracias: () => ({ texto: 'De nada. ¡Para eso estoy!', gesto: 'saltar', botones: [HOY] }),
    adios: () => ({ texto: '¡Hasta luego! Que tenga un buen día.', gesto: 'saludar', botones: [{ texto: 'Cerrar', accion: 'cerrar' }] }),
    quien: () => ({ texto: 'Soy Medimé, y le ayudo con su medicación día a día. No soy una persona ni sustituyo a su médico ni a su farmacia.', gesto: 'saludar', botones: [{ texto: '¿Qué sabe hacer?', frase: 'ayuda' }] }),
    ayuda: () => ({ texto: 'Puedo decirle qué le toca, marcar lo que ya ha tomado, contarle para qué es cada medicamento y qué recoger en la farmacia.', gesto: 'si', botones: [HOY, RECOGER, OLVIDO] }),
    hoy: d => ({ texto: d.tomas.length ? `Hoy: ${d.tomas.map(t => `${en(t)}, ${nombresDe(t.meds)}`).join('; ')}.` : 'Hoy no tiene ninguna toma.', gesto: 'si', botones: [HOY, { texto: '¿Qué me falta?', frase: '¿Qué me falta?' }] }),
    siguiente: d => guia(d),
    faltan(d) {
      const quedan = sinAcabar(d);
      return quedan.length ? { texto: `Hoy le falta: ${quedan.map(t => `${en(t)}, ${nombresDe(pendientes(t))}`).join('; ')}.`, botones: [abrir(quedan[0])] } : { texto: TODO, gesto: 'celebrar' };
    },
    manana(d) {
      const fijos = d.medicamentos.filter(m => m.cuando.length && !m.acabaHoy && !m.cadaVariosDias), otros = d.medicamentos.filter(m => m.cadaVariosDias);
      const aparte = otros.map(m => ` ${m.nombre} no es de todos los días: mírelo aquí mañana.`).join('');
      return { texto: (fijos.length ? `Mañana le toca: ${fijos.map(m => `${m.nombre}, ${m.cuando.join(' y ')}`).join('; ')}.` : 'Mañana no tiene nada de todos los días.') + aparte, gesto: 'si', botones: [HOY] };
    },
    recoger(d) {
      const ya = d.recoger.filter(r => r.ya && !r.recogido), luego = d.recoger.find(r => !r.ya);
      const despues = luego ? ` ${ya.length ? 'Después' : 'Lo próximo'}, ${luego.nombre}: ${luego.detalle[0].toLowerCase()}${luego.detalle.slice(1)}.` : '';
      return { texto: (ya.length ? `Ya puede recoger en su farmacia: ${nombresDe(ya)}.` : 'Ahora no tiene nada que recoger.') + despues, gesto: 'si', botones: d.recoger.length ? [{ texto: 'Verlo', accion: 'abrir:recoger' }] : [HOY] };
    },
    caja(d, { med }) {
      const ultimas = d.medicamentos.filter(m => m.ultimaCaja && (!med || m.nombre === med.nombre));
      if (ultimas.length) return { texto: `Tiene la última caja de ${nombresDe(ultimas)}: no le quedan más con esta receta. Hable con su médico o su farmacia antes de que se le acabe.`, gesto: 'susto', botones: conFarmacia(d) };
      if (!med) return RESPUESTAS.recoger(d);
      const suya = d.recoger.find(r => r.nombre === med.nombre);
      return { texto: `No puedo saber cuántas le quedan de ${med.nombre}.${suya ? ` La siguiente caja: ${suya.detalle[0].toLowerCase()}${suya.detalle.slice(1)}.` : ' Mire la caja o pregunte en su farmacia.'}`, botones: conFarmacia(d, RECOGER) };
    },
    paraque: (d, { med }) => ({ texto: med.uso ? `${med.nombre}: ${med.uso[0].toLowerCase()}${med.uso.slice(1)}.` : `No tengo apuntado para qué es ${med.nombre}. Pregúntelo en su farmacia.`, gesto: 'si', botones: [{ texto: '¿Cuándo lo tomo?', frase: '¿Cuándo lo tomo?' }, { texto: 'Ver mis medicamentos', accion: 'abrir:medicamentos' }] }),
    cuando: (d, { med }) => ({ texto: med.cuando.length ? `${med.nombre}: ${lista(med.cuando)}${med.cadaVariosDias ? ', pero no todos los días' : ''}.` : `${med.nombre} no está en sus tomas. Pregunte en su farmacia cuándo tomarlo.`, gesto: 'si', botones: [{ texto: '¿Para qué es?', frase: '¿Para qué es?' }, HOY] }),
    ficha: (d, { med }) => ({ ...RESPUESTAS.cuando(d, { med }), texto: med.uso && med.cuando.length ? `${med.nombre}: ${med.uso[0].toLowerCase()}${med.uso.slice(1)}. Se toma ${lista(med.cuando)}.` : RESPUESTAS.cuando(d, { med }).texto }),
    toma: (d, { toma }) => ({ texto: pendientes(toma).length ? `${mayuscula(en(toma))}, a las ${toma.hora}, le falta: ${nombresDe(pendientes(toma))}.` : `${mayuscula(lo(toma))} ya está marcado como tomado.`, gesto: 'si', botones: [abrir(toma)] }),
    medicamentos: d => ({ texto: `Tiene ${d.medicamentos.length === 1 ? 'un medicamento' : d.medicamentos.length + ' medicamentos'}: ${nombresDe(d.medicamentos)}.`, gesto: 'si', botones: [{ texto: 'Ver mis medicamentos', accion: 'abrir:medicamentos' }] }),
    prospecto: () => ({ texto: 'El prospecto se abre desde cada medicamento, con el botón de arriba a la derecha de su tarjeta.', botones: [{ texto: 'Ver mis medicamentos', accion: 'abrir:medicamentos' }] }),
    compartir: () => ({ texto: 'Puede compartir su medicación con un familiar, para que vea lo que va tomando. Tendrá que enfocar un código con su móvil.', gesto: 'saludar', botones: [{ texto: 'Compartir', accion: 'compartir' }] }),
    farmacia: d => d.farmacia ? { texto: `¿Llamo a ${d.farmacia}?`, gesto: 'si', botones: [LLAMAR] } : { texto: 'No tengo el teléfono de su farmacia. Lo encontrará en su hoja de medicación.', botones: [HOY] },
    repetir: () => ({ texto: '', accion: 'repetir' }),
    callar: () => ({ texto: 'De acuerdo, me callo. Puede volver a activar la voz con el botón de arriba.', accion: 'callar', botones: [HOY] }),
    nose: () => ({ texto: 'Eso no lo he entendido o no lo sé. Puedo ayudarle con esto:', cara: 'sorpresa', botones: [HOY, OLVIDO, RECOGER] }),
  };
  function ningunaQueMarcar(d, dicha) {
    if (dicha) return { texto: 'Eso ya lo tiene marcado como tomado hoy.', gesto: 'si', botones: [HOY] };
    return { texto: '¿Cuál ha tomado? Todavía no es la hora de ninguna de las que le faltan.', cara: 'sorpresa', botones: sinAcabar(d).slice(0, 4).map(t => ({ texto: t.nombre, frase: 'Ya he tomado ' + la(t) })) };
  }

  const SI = /^(si|vale|claro|ok|correcto|exacto|eso es|de acuerdo)( (si|claro|gracias|ya|la he tomado|lo he tomado|ya la he tomado|ya lo he tomado))*$/, NO = /^(no|todavia no|aun no|no gracias)$/;
  function confirmar(texto, espera) {
    const f = normal(texto);
    if (espera && SI.test(f)) return confirmada(espera);
    if (espera && NO.test(f)) return completar({ intencion: 'no', texto: 'De acuerdo, no marco nada.', botones: [HOY] }, {});
    return null;
  }
  function confirmada({ accion, quedan }) {
    const r = quedan === 0 ? { gesto: 'celebrar', texto: '¡Apuntado! Ya ha tomado todo lo de hoy. ¡Muy bien!' } : { gesto: 'toma', texto: '¡Apuntado! Lo está haciendo muy bien.', botones: [HOY] };
    return completar({ intencion: 'si', accion, ...r }, {});
  }
  const completar = ({ espera, contexto: suyo, ...r }, contexto) => ({ gesto: null, cara: null, botones: [], accion: null, ...r, contexto: { ...contexto, espera: espera ?? suyo?.espera } });

  // Si no se sabe de qué medicamento habla, los que podrían ser; null si está claro o da igual
  function cualDeEllos(intencion, meds, datos) {
    if (!DE_UN_MEDICAMENTO.includes(intencion) && intencion !== 'ficha') return null;
    if (meds.length > 1) return preguntarCual(meds, '¿Cuál de ellos?');
    return !meds.length && SIEMPRE_DE_UNO.includes(intencion) ? preguntarCual(datos.medicamentos) : null;
  }
  const SIEMPRE_DE_UNO = ['paraque', 'cuando'];
  // Sin nombrarlo, el medicamento del que se estaba hablando
  const deAntes = (intencion, datos, contexto) => SIEMPRE_DE_UNO.includes(intencion) ? datos.medicamentos.filter(m => m.nombre === contexto.med) : [];
  function responder(texto, datos, contexto = {}) {
    const hecha = confirmar(texto, contexto.espera);
    if (hecha) return hecha;
    const { intencion, frase, meds: dichos, toma } = entender(texto, datos, contexto), meds = dichos.length ? dichos : deAntes(intencion, datos, contexto);
    const cual = cualDeEllos(intencion, meds, datos);
    if (cual) return completar({ intencion, ...cual }, { tema: intencion });
    return completar({ intencion, ...RESPUESTAS[intencion](datos, { frase, med: meds[0], toma }) }, { tema: intencion, med: meds[0]?.nombre });
  }

  raizGlobal.Cerebro = { responder, saludo, guia, queToca };
})(globalThis);
