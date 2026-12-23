// El paciente inventado de la guía: el mismo que genera medime.html (generar-medime/Program.cs), para poder comparar las dos páginas
globalThis.PACIENTE = (() => {
  const med = (nombre, uso, forma) => ({ nombre, uso, cantidad: 'Tome 1', forma });
  const omeprazol = med('Omeprazol', 'Para proteger el estómago', 'capsula'), enalapril = med('Enalapril', 'Para la tensión', 'comprimido');
  const metformina = med('Metformina', 'Para el azúcar', 'comprimido'), paracetamol = med('Paracetamol', 'Para el dolor', 'comprimido');
  const atorvastatina = med('Atorvastatina', 'Para el colesterol', 'comprimido');
  const ficha = ({ nombre, uso }, posologia, cuando, ultimaCaja = false) => ({ nombre, uso, posologia, cuando, cadaVariosDias: false, acabaHoy: false, ultimaCaja });
  return {
    tomas: [
      { id: 'ayunas', nombre: 'En ayunas', hora: '8:00', meds: [omeprazol] },
      { id: 'desayuno', nombre: 'Desayuno', hora: '8:30', meds: [enalapril, metformina, paracetamol] },
      { id: 'comida', nombre: 'Comida', hora: '14:00', meds: [paracetamol] },
      { id: 'cena', nombre: 'Cena', hora: '21:00', meds: [metformina, paracetamol] },
      { id: 'noche', nombre: 'Noche', hora: '23:00', meds: [atorvastatina] },
    ],
    medicamentos: [
      ficha(atorvastatina, '1 comprimido cada 24 horas', ['1 por la noche'], true),
      ficha(enalapril, '1 comprimido cada 24 horas', ['1 en el desayuno']),
      ficha(metformina, '1 comprimido cada 12 horas', ['1 en el desayuno', '1 en la cena']),
      ficha(omeprazol, '1 cápsula cada 24 horas', ['1 en ayunas']),
      ficha(paracetamol, '1 comprimido cada 8 horas', ['1 en el desayuno', '1 en la comida', '1 en la cena']),
    ],
    recoger: ['Omeprazol', 'Atorvastatina'].map(nombre => ({ nombre, detalle: 'Ya puede recogerlo', ya: true, recogido: false })),
    farmacia: 'Farmacia de Ejemplo', telefono: '600000000',
  };
})();
