// El día del paciente como un camino de paradas, una por toma. No sabe nada de la página ni del 3D: cada función recibe un día y devuelve otro.
// A qué hora toca algo y cuándo es demasiado tarde lo decide cerebro.js, para que toda la aplicación siga las mismas reglas.
//
// respuestas: { 'desayuno': ['tomado', 'no', undefined] }, en el orden de los medicamentos de la toma, porque dos pueden llamarse igual
(raizGlobal => {
  const RATO = 15;   // lo que espera «Más tarde», en minutos
  const minutos = hora => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
  const comoHora = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

  const nuevo = paciente => ({ paciente, respuestas: {}, pospuestas: {}, anterior: null });
  const tomaDe = (dia, id) => dia.paciente.tomas.find(t => t.id === id);
  const respuesta = (dia, id, i) => dia.respuestas[id]?.[i];
  const sinContestar = (dia, toma) => toma.meds.map((m, i) => ({ ...m, i })).filter(({ i }) => !respuesta(dia, toma.id, i));

  // Sin decir cuáles, contesta por todos los que faltan de la toma
  function responder(dia, id, valor, cuales = sinContestar(dia, tomaDe(dia, id)).map(m => m.i)) {
    const suyas = tomaDe(dia, id).meds.map((_, i) => cuales.includes(i) ? valor : respuesta(dia, id, i));
    return { ...dia, respuestas: { ...dia.respuestas, [id]: suyas }, anterior: dia };
  }
  const deshacer = dia => dia.anterior ?? dia;
  const posponer = (dia, id, ahora) => ({ ...dia, pospuestas: { ...dia.pospuestas, [id]: ahora + RATO } });
  const adelantar = (dia, id) => ({ ...dia, pospuestas: { ...dia.pospuestas, [id]: 0 } });

  // Lo que necesita cerebro.js. Lo que ha dicho que no tomó sigue sin tomar
  const datos = (dia, ahora) => ({ minutos: ahora, dejadas: [], recoger: dia.paciente.recoger, farmacia: dia.paciente.farmacia, medicamentos: dia.paciente.medicamentos,
    tomas: dia.paciente.tomas.map(t => ({ id: t.id, nombre: t.nombre, hora: t.hora,
      meds: t.meds.map(({ nombre, uso, cantidad }, i) => ({ nombre, uso, cantidad, tomado: respuesta(dia, t.id, i) === 'tomado' })) })) });

  const TIPO = { ahora: 'toma', tarde: 'atrasada', luego: 'espera' };
  // tipo: toma, atrasada, espera o fin. faltan: los medicamentos sin contestar de esa toma
  function ahora(dia, ahora) {
    const abiertas = dia.paciente.tomas.filter(t => sinContestar(dia, t).length), esperan = abiertas.filter(t => dia.pospuestas[t.id] > ahora);
    const tomas = abiertas.filter(t => !esperan.includes(t)).map(t => ({ ...t, meds: sinContestar(dia, t).map(m => ({ ...m, tomado: false })) }));
    const { tipo, toma } = raizGlobal.Cerebro.queToca({ tomas, minutos: ahora });
    if (esperan.length && !['ahora', 'tarde'].includes(tipo)) return pospuesta(dia, esperan);
    if (!toma) return { tipo: 'fin', todo: paradas(dia).every(p => p.estado === 'completa') };
    return { tipo: TIPO[tipo], toma: tomaDe(dia, toma.id), faltan: toma.meds, hora: toma.hora };
  }
  function pospuesta(dia, esperan) {
    const toma = esperan.reduce((a, b) => dia.pospuestas[b.id] < dia.pospuestas[a.id] ? b : a);
    return { tipo: 'espera', toma, faltan: sinContestar(dia, toma), hora: comoHora(dia.pospuestas[toma.id]), pospuesta: true };
  }

  // completa: todo tomado. registrada: todo contestado, con algún no
  function estado(dia, toma) {
    const faltan = sinContestar(dia, toma).length;
    if (faltan) return faltan === toma.meds.length ? 'pendiente' : 'a-medias';
    return toma.meds.every((_, i) => respuesta(dia, toma.id, i) === 'tomado') ? 'completa' : 'registrada';
  }
  const paradas = dia => dia.paciente.tomas.map(t => ({ id: t.id, nombre: t.nombre, hora: t.hora, estado: estado(dia, t) }));
  // Para el reloj simulado: a qué hora vuelve a pasar algo; null si no hay que esperar
  function siguienteMomento(dia, m) {
    const a = ahora(dia, m);
    return a.tipo === 'espera' ? minutos(a.hora) : null;
  }

  raizGlobal.Dia = { nuevo, ahora, responder, respuesta, deshacer, posponer, adelantar, datos, paradas, siguienteMomento, comoHora };
})(globalThis);
