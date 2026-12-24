// El paciente inventado de la visita: el de paciente.js con más medicinas en la comida, para probar la toma de un solo toque
(raizGlobal => {
  const P = raizGlobal.PACIENTE, med = (nombre, uso, forma = 'comprimido') => ({ nombre, uso, cantidad: 'Tome 1', forma });
  const ficha = ({ nombre, uso, forma }) => ({ nombre, uso, posologia: `1 ${forma === 'capsula' ? 'cápsula' : 'comprimido'} cada 24 horas`, cuando: ['1 en la comida'], cadaVariosDias: false, acabaHoy: false, ultimaCaja: false });
  const furosemida = med('Furosemida', 'Para no retener líquidos'), vitamina = med('Vitamina D', 'Para los huesos', 'capsula');
  const deSerie = nombre => P.tomas.flatMap(t => t.meds).find(m => m.nombre === nombre);
  const MAS = [med('Ácido fólico', 'Para la sangre'), med('Alopurinol', 'Para el ácido úrico'), med('Bisoprolol', 'Para el corazón'), med('Clopidogrel', 'Para la circulación'),
    med('Memantina', 'Para la memoria'), med('Sertralina', 'Para el ánimo'), med('Tamsulosina', 'Para la próstata', 'capsula'), med('Vitamina B12', 'Para los nervios')];

  // En qué tomas va cada una sale de las tomas, para que las fichas no digan otra cosa
  const EN = { ayunas: 'en ayunas', desayuno: 'en el desayuno', comida: 'en la comida', cena: 'en la cena', noche: 'por la noche' };
  function conComida(meds) {
    const tomas = P.tomas.map(t => t.id === 'comida' ? { ...t, meds } : t), nuevas = meds.filter(m => !P.medicamentos.some(f => f.nombre === m.nombre));
    const cuando = nombre => tomas.filter(t => t.meds.some(m => m.nombre === nombre)).map(t => '1 ' + EN[t.id]);
    const posologia = f => f.nombre === 'Metformina' ? '1 comprimido cada 8 horas' : f.posologia;
    return { ...P, tomas, medicamentos: [...P.medicamentos, ...nuevas.map(ficha)].map(f => ({ ...f, posologia: posologia(f), cuando: cuando(f.nombre) })) };
  }
  const CUATRO = [deSerie('Metformina'), furosemida, deSerie('Paracetamol'), vitamina];
  raizGlobal.PACIENTE_VISITA = conComida(CUATRO);
  // Para abrirla a la hora de verdad: se da por tomado todo lo anterior a la última toma a la que ya le ha llegado la hora, que en la aplicación es una hora antes
  const minutos = hora => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
  raizGlobal.tomadasAntes = (paciente, ahora) => paciente.tomas.filter(t => minutos(t.hora) <= ahora + 60).slice(0, -1).map(t => t.id);
  raizGlobal.muchasMedicinas = () => conComida([...CUATRO, ...MAS]);
})(globalThis);
