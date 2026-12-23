// La visita: el paciente abre la página cuando quiere y Medimé saca un solo tema, según la hora y lo que falta. Sin página ni 3D.
// abrir(dia, minutos) da un estado; tocar(estado, accion), el siguiente; pantalla(estado), lo que se ve y se dice:
// { animo, luz (la toma que le toca ahora, para los colores), cabecera, progreso: { lleva, de, pegatinas: [{ id, hecha }] }, globo, titulo, texto, lista, tomas, elegir, caras, pegatina, deshacer, botones: [{ texto, hacer, igual, grave, apagado }] }
// estado: { dia, minutos, pantalla, ids (las tomas de las que habla), marcadas (las que le faltaron), como, vez, elegida, siente, antes, tras (lo que se veía al abrir su día) }
// Reglas: de usted, sin culpar; la pegatina, solo por tomarla; si no sabe si la tomó, nunca se le anima; y no se promete avisar, porque la página no puede
(raizGlobal => {
  const { Dia, Cerebro } = raizGlobal;
  const PREGUNTAR = 60;   // pasados estos minutos ya no dice «le toca»: pregunta si la tomó
  const ATRASO = 180;     // el de cerebro.js: después no se manda tomar. Lo tiene que confirmar un farmacéutico
  const DE = { ayunas: 'de ayunas', desayuno: 'del desayuno', comida: 'de la comida', cena: 'de la cena', noche: 'de la noche' };
  const EN = { ayunas: 'en ayunas', desayuno: 'en el desayuno', comida: 'en la comida', cena: 'en la cena', noche: 'por la noche' };
  const LA = { ayunas: 'la de ayunas', desayuno: 'el desayuno', comida: 'la comida', cena: 'la cena', noche: 'la de la noche' };
  const CONSEGUIDO = { ayunas: '¡Conseguido!', desayuno: '¡Desayuno conseguido!', comida: '¡Comida conseguida!', cena: '¡Cena conseguida!', noche: '¡Noche conseguida!' };
  const FORMA = { capsula: 'cápsula', comprimido: 'comprimido' };
  // Los tiene que validar un farmacéutico
  const EXPLICA = {
    'Para el azúcar': 'Funciona mejor si la toma todos los días, aunque se encuentre bien.',
    'Para la tensión': 'La tensión alta casi nunca se nota. Por eso hay que tomarlo todos los días.',
    'Para el colesterol': 'El colesterol no se nota, pero cuidarlo protege su corazón.',
    'Para proteger el estómago': 'Se toma en ayunas porque así funciona mejor.',
    'Para el dolor': 'Tome solo la cantidad que le indicó su médico, aunque le duela más.',
    'Para no retener líquidos': 'Es normal que le haga ir más al baño.',
    'Para los huesos': 'Ayuda a que sus huesos aprovechen el calcio.',
  };

  // ---------- De qué medicinas habla ----------
  const minutos = hora => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
  const lista = ns => ns.length < 2 ? ns.join('') : ns.slice(0, -1).join(', ') + ' y ' + ns.at(-1);
  const tomasDe = ({ dia, ids }) => dia.paciente.tomas.filter(t => ids.includes(t.id));
  const todas = e => tomasDe(e).flatMap(t => t.meds.map((m, i) => ({ ...m, toma: t.id, i, clave: `${t.id}:${i}` })));
  const faltan = e => todas(e).filter(m => !Dia.respuesta(e.dia, m.toma, m.i));
  const aTiempo = e => tomasDe(e).every(t => e.minutos - minutos(t.hora) <= ATRASO);
  const apuntar = (e, meds, valor) => e.ids.reduce((dia, id) => Dia.responder(dia, id, valor, meds.filter(m => m.toma === id).map(m => m.i)), e.dia);

  // ---------- Al abrir, y al acabar con una cosa ----------
  function atrasadas(dia, ahora) {
    const abiertas = Dia.paradas(dia).filter(p => ['pendiente', 'a-medias'].includes(p.estado));
    return abiertas.filter(p => ahora - minutos(p.hora) > ATRASO).map(p => p.id);
  }
  const TEMA = {
    toma: (dia, ahora, toma) => ({ pantalla: ahora - minutos(toma.hora) > PREGUNTAR ? 'pregunta' : 'toca', ids: [toma.id] }),
    atrasada: (dia, ahora) => ({ pantalla: 'pregunta', ids: atrasadas(dia, ahora) }),
  };
  const alDia = como => ({ pantalla: como ? 'aprender' : 'como', ids: [] });
  function abrir(dia, ahora, antes = {}) {
    const { como = null, vez = 0 } = antes, { tipo, toma } = Dia.ahora(dia, ahora), tema = TEMA[tipo] ?? (() => alDia(como));
    return { dia, minutos: ahora, como, vez, marcadas: [], antes: null, ...tema(dia, ahora, toma) };
  }

  // ---------- Lo que pasa al tocar ----------
  const ir = pantalla => e => ({ ...e, pantalla });
  const responder = (valor, pantalla) => e => ({ ...e, dia: apuntar(e, faltan(e), valor), pantalla, marcadas: [], antes: e });
  const seguir = e => abrir(e.dia, e.minutos, e);
  const animarO = no => e => aTiempo(e) ? { ...e, pantalla: 'animo' } : no(e);
  const sentirse = (como, pantalla) => e => ({ ...e, como, pantalla });
  // «No lo sé» deja algo apuntado, para no volver a pedírselas; si luego las encuentra o no, se cambia
  const olvidarDuda = f => e => f({ ...e, dia: apuntar(e, todas(e).filter(m => Dia.respuesta(e.dia, m.toma, m.i) === 'nose'), undefined) });
  function marcar(e, ...partes) {
    const clave = partes.join(':');
    return { ...e, marcadas: e.marcadas.includes(clave) ? e.marcadas.filter(c => c !== clave) : [...e.marcadas, clave] };
  }
  function estas(e) {
    if (!e.marcadas.length) return e;
    const suyas = todas(e).filter(m => e.marcadas.includes(m.clave)), hay = aTiempo(e);
    return { ...e, dia: apuntar(e, suyas, hay ? undefined : 'no'), pantalla: hay ? 'falta' : 'apuntado', marcadas: [], antes: e };
  }
  const NO = responder('no', 'apuntado'), SI = responder('tomado', 'conseguido');
  const TOCAR = {
    tomado: SI, no: NO, seguir, marcar, estas,
    todavia: animarO(NO), nose: responder('nose', 'duda'), siguen: olvidarDuda(animarO(NO)), 'no-estan': olvidarDuda(SI),
    cuales: e => ({ ...e, pantalla: 'cuales', desde: e.pantalla }), volver: e => ({ ...e, pantalla: e.desde }), luego: ir('luego'),
    falto: e => ({ ...e, pantalla: 'cual', marcadas: [], desde: 'conseguido' }), deshacer: e => e.antes ?? e,
    bien: sentirse('bien', 'aprender'), regular: sentirse('regular', 'aprender'), mal: sentirse('mal', 'quepasa'),
    siento: (e, siente) => ({ ...e, pantalla: 'escucha', siente }),
    elegir: (e, elegida) => ({ ...e, pantalla: 'respuesta', elegida }), otra: e => ({ ...e, pantalla: 'aprender', vez: e.vez + 1 }),
    dia: e => e.pantalla === 'dia' ? e : { ...e, pantalla: 'dia', tras: e }, cerrar: e => e.tras,
    'ahora-no': e => e.pantalla === 'como' ? { ...e, pantalla: 'aprender', como: 'sin decir' } : { ...e, pantalla: 'despedida' },
  };
  function tocar(e, accion) {
    const [que, ...partes] = accion.split(':');
    return TOCAR[que](e, ...partes);
  }

  // ---------- Lo que se ve ----------
  const b = (texto, hacer, mas) => ({ texto, hacer, ...mas });
  const IGUAL = { igual: true };
  const FARMACIA = b('Llamar a mi farmacia', 'llamar:farmacia');
  const nombreDe = e => e.ids.length === 1 ? tomasDe(e)[0].nombre : 'Hoy';
  // Una medicina o varias: [singular, plural]
  const segun = (meds, una, varias) => meds.length === 1 ? una : varias;
  const YA = meds => b(segun(meds, 'Ya la he tomado', 'Ya las he tomado'), 'tomado');
  const CUALES = meds => b(segun(meds, 'Ver cuál', 'Ver cuáles'), 'cuales');
  const fila = ({ clave, nombre, cantidad, forma, uso }) => ({ clave, nombre, detalle: `${cantidad.replace('Tome ', '')} ${FORMA[forma]}. ${uso}`, forma });

  function dondeSigue(e) {
    const paradas = Dia.paradas(e.dia), ultima = Math.max(...paradas.map((p, i) => e.ids.includes(p.id) ? i : -1)), luego = paradas[ultima + 1];
    return luego ? EN[luego.id] : 'la próxima vez';
  }
  const cabeceraDelDia = e => Dia.paradas(e.dia).some(p => p.estado === 'registrada') ? 'Hoy' : 'Todo al día';
  const pegatinas = e => Dia.paradas(e.dia).filter(p => p.estado === 'completa').length;
  function pregunta({ dia, vez }) {
    const meds = dia.paciente.medicamentos, i = vez % meds.length, med = meds[i];
    const otro = [...meds.slice(i + 1), ...meds].find(m => m.uso !== med.uso).uso;
    return { med, usos: vez % 2 ? [otro, med.uso] : [med.uso, otro] };
  }
  const TRISTE = { texto: 'Siento que esté así. Hablar ayuda: llame a alguien de confianza. Si le dura varios días, cuénteselo a su médico. Si piensa en hacerse daño, llame al 024: es gratis y atiende a cualquier hora.', botones: [b('Seguir', 'seguir'), b('Llamar al 024', 'llamar:024')] };
  const consuelo = e => e.siente === 'Estoy triste' ? TRISTE : { texto: Cerebro.responder(e.siente, Dia.datos(e.dia, e.minutos)).texto, botones: [b('Seguir', 'seguir'), FARMACIA, b('Llamar al 112', 'llamar:112')] };

  // ---------- Su día ----------
  const cuantas = (n, una, varias) => `${n === 1 ? una : varias} ${n}`;
  // Si ya ha pasado un rato, «Sin marcar»: decirle que le toca podría hacer que la tomara dos veces
  function pendiente(e, { id, hora }) {
    const { tipo, toma } = Dia.ahora(e.dia, e.minutos), pasan = e.minutos - minutos(hora);
    if (tipo === 'toma' && toma.id === id && pasan <= PREGUNTAR) return 'Le toca ahora';
    return pasan < 0 ? 'A las ' + hora : 'Sin marcar';
  }
  function registrada(valores) {
    if (valores.includes('nose')) return 'No lo sabe';
    return valores.includes('tomado') ? cuantas(valores.filter(v => v === 'no').length, 'Faltó', 'Faltaron') : 'Sin tomar';
  }
  const DICE = {
    completa: () => 'Tomada', pendiente, registrada: (e, p, valores) => registrada(valores),
    'a-medias': (e, p, valores) => cuantas(valores.filter(v => !v).length, 'Falta', 'Faltan'),
  };
  function filaDelDia(e, p) {
    const valores = e.dia.paciente.tomas.find(t => t.id === p.id).meds.map((_, i) => Dia.respuesta(e.dia, p.id, i)), dice = DICE[p.estado](e, p, valores);
    return { id: p.id, nombre: p.nombre, dice, hecha: p.estado === 'completa', ahora: dice === 'Le toca ahora' };
  }
  function progreso(e) {
    const suyas = Dia.paradas(e.dia).map(p => ({ id: p.id, hecha: p.estado === 'completa' }));
    return { lleva: pegatinas(e), de: suyas.length, pegatinas: suyas };
  }
  function tituloDelDia({ lleva, de }) {
    if (!lleva) return `Hoy tiene ${de} tomas`;
    return lleva === de ? '¡Día completo!' : `Lleva ${lleva} de ${de}`;
  }

  const PANTALLAS = {
    dia: e => ({ animo: pantalla(e.tras).animo, luz: pantalla(e.tras).luz, cabecera: 'Su día', titulo: tituloDelDia(progreso(e)), tomas: Dia.paradas(e.dia).map(p => filaDelDia(e, p)), botones: [b('Volver', 'cerrar')] }),
    toca(e) {
      const m = faltan(e);
      return { animo: 'agua', globo: '¡Qué bien que ha venido!', titulo: segun(m, 'Le toca 1 medicina', `Le tocan ${m.length} medicinas`), texto: `${segun(m, 'Tómela', 'Tómelas')} con un vaso de agua y me lo dice.`, botones: [YA(m), CUALES(m), b('Más tarde', 'luego')] };
    },
    cuales(e) {
      const m = faltan(e);
      return { animo: 'agua', titulo: segun(m, 'Es esta', `Estas son las ${m.length}`), lista: m.map(fila), botones: [YA(m), b('Volver', 'volver')] };
    },
    luego: e => ({ animo: 'calma', globo: 'Aquí le espero.', titulo: 'De acuerdo, sin prisa', texto: `No lo deje para muy tarde. Cuando ${segun(faltan(e), 'la', 'las')} tome, vuelva y me lo dice.`, botones: [YA(faltan(e)), CUALES(faltan(e))] }),
    pregunta(e) {
      const m = faltan(e);
      return { animo: 'senala', cabecera: 'Son las ' + Dia.comoHora(e.minutos), globo: 'Me alegro de verle.', titulo: `¿Tomó ${segun(m, 'la medicina', 'las medicinas')} ${lista(e.ids.map(id => DE[id]))}?`,
        botones: [b(segun(m, 'Sí, ya la tomé', 'Sí, ya las tomé'), 'tomado'), b(aTiempo(e) ? 'Todavía no' : 'No', 'todavia'), b('No lo sé', 'nose')] };
    },
    animo(e) {
      const m = faltan(e);
      return { animo: 'agua', globo: '¿Vamos? Yo le acompaño.', titulo: 'Aún está a tiempo', texto: `${segun(m, 'Es 1 medicina', `Son ${m.length} medicinas`)} y un vaso de agua. Sin prisa.`, botones: [YA(m), CUALES(m), b('Hoy no', 'no')] };
    },
    conseguido: e => ({ animo: 'oro', cabecera: '', titulo: e.ids.length === 1 ? CONSEGUIDO[e.ids[0]] : '¡Conseguido!', texto: 'Misión cumplida. Ha tomado:', lista: todas(e).map(m => ({ ...fila(m), detalle: '' })), pegatina: true, deshacer: true,
      botones: [b('Seguir', 'seguir'), b(segun(todas(e), 'No la tomé', 'Me faltó alguna'), 'falto')] }),
    cual: e => ({ animo: 'calma', titulo: '¿Cuál le faltó?', texto: 'Tóquela en la lista.', lista: todas(e).map(m => ({ ...fila(m), detalle: '', marcada: e.marcadas.includes(m.clave) })), elegir: true,
      botones: [b(e.marcadas.length > 1 ? `Me faltaron ${e.marcadas.length}` : 'Me faltó esta', 'estas', { apagado: !e.marcadas.length }), b('Ninguna, volver', 'volver')] }),
    falta(e) {
      const m = faltan(e);
      return { animo: 'agua', globo: 'Aún está a tiempo.', titulo: segun(m, `Le falta ${m[0]?.nombre}`, `Le faltan ${m.length}`), texto: `${segun(m, fila(m[0]).detalle, lista(m.map(x => x.nombre)))}. Lo demás ya está apuntado.`, botones: [YA(m), b('Hoy no', 'no')] };
    },
    apuntado: e => ({ animo: 'calma', globo: 'Gracias por decírmelo.', titulo: 'Queda apuntado', texto: `No tome el doble ${dondeSigue(e)}. Si tiene dudas, pregunte en su farmacia.`, deshacer: true, botones: [b('Seguir', 'seguir'), FARMACIA] }),
    duda(e) {
      const m = todas(e);
      return { animo: 'calma', globo: 'Eso nos pasa a todos.', titulo: `Ante la duda, no ${segun(m, 'la', 'las')} tome`, texto: `Mire si ${segun(m, 'sigue', 'siguen')} en el pastillero. Si no lo tiene claro, llame a su farmacia.`,
        botones: [FARMACIA, b(segun(m, 'Sigue ahí', 'Siguen ahí'), 'siguen'), b(segun(m, 'Ya no está', 'Ya no están'), 'no-estan'), b('Sigo sin saberlo', 'seguir')] };
    },
    como: e => ({ animo: 'calma', cabecera: cabeceraDelDia(e), globo: 'Me gusta que venga.', titulo: '¿Cómo está hoy?', caras: true, botones: [b('Ahora no', 'ahora-no', IGUAL)] }),
    quepasa: () => ({ animo: 'calma', cabecera: 'Le escucho', titulo: '¿Qué le pasa?', botones: [...['Me duele algo', 'Me mareo', 'Estoy triste'].map(t => b(t, 'siento:' + t, IGUAL)), b('Nada, volver', 'seguir', IGUAL), b('Es grave: llamar al 112', 'llamar:112', { grave: true })] }),
    escucha: e => ({ animo: 'calma', cabecera: 'Le escucho', titulo: 'Gracias por contármelo', ...consuelo(e) }),
    aprender(e) {
      const { med, usos } = pregunta(e);
      return { animo: 'senala', cabecera: cabeceraDelDia(e), globo: '¿Jugamos a una pregunta?', titulo: `${med.nombre}: ¿para\u00a0qué\u00a0es?`, botones: [...usos.map(u => b(u, 'elegir:' + u, IGUAL)), b('Ahora no', 'ahora-no', IGUAL)] };
    },
    respuesta(e) {
      const { med } = pregunta(e);
      return { animo: 'posar', cabecera: cabeceraDelDia(e), globo: e.elegida === med.uso ? '¡Eso es!' : 'Hoy ha aprendido algo.', titulo: `Es ${med.uso[0].toLowerCase()}${med.uso.slice(1)}`, texto: EXPLICA[med.uso] ?? 'Si quiere saber más, pregunte en su farmacia.', botones: [b('Entendido', 'ahora-no'), b('Otra pregunta', 'otra')] };
    },
    despedida(e) {
      const { tipo, toma, hora } = Dia.ahora(e.dia, e.minutos), n = pegatinas(e);
      return { animo: 'calma', cabecera: cabeceraDelDia(e), globo: 'Aquí me tiene cuando quiera.', titulo: 'Hasta luego', texto: `${tipo === 'espera' ? `Lo siguiente es ${LA[toma.id]}, a las ${hora}.` : 'Por hoy ya está todo.'} Hoy lleva ${n} ${n === 1 ? 'toma' : 'tomas'}.`, botones: [b('Otra pregunta', 'otra')] };
    },
  };
  function pantalla(e) {
    const r = PANTALLAS[e.pantalla](e);
    return { cabecera: nombreDe(e), progreso: progreso(e), ...r.animo === 'agua' && { luz: e.ids[0] }, ...r };
  }

  raizGlobal.GuionVisita = { abrir, tocar, pantalla, pantallas: Object.keys(PANTALLAS) };
})(globalThis);
