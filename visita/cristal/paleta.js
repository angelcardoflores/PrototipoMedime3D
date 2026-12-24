// Los colores de la visita, todos aquí. Siguen la luz del día: el amanecer, la mañana, el mediodía, que es lo más claro, el atardecer y la noche.
// Cada momento tiene un solo tono, y de él salen todas sus partes. La calma (lo que no es de ninguna toma) y el premio no llevan hora.
// cielo, medio y bajo: el fondo, de arriba al horizonte. tarjeta y suave: ella y sus botones. franja: el fondo de la cara. cabeza, m y cuerpo: Medimé
(raizGlobal => {
  const TINTA = '#23284a', CREMA = '#fff1de', EXITO = '#64ca5fb8';   // exito: las tomas conseguidas, en la franja y en su día. Traslúcido, para que coja algo del color de cada escena
  const MOMENTOS = {
    ayunas: { cielo: '#f0a0c6', bajo: '#ffd4be', tarjeta: '#fed3db', suave: '#faa7ba', franja: '#f37797', cabeza: '#f77f9e', m: '#b63c62' },
    desayuno: { cielo: '#fecd9e', bajo: '#fdebc7', tarjeta: '#ffe6d0', suave: '#ffd1a6', franja: '#ffac55', cabeza: '#fead56', m: '#9d5d03' },
    comida: { cielo: '#c3eafe', bajo: '#e5f7fe', tarjeta: '#e4f5fe', suave: '#ace2ff', franja: '#62cbfe', cabeza: '#6bceff', m: '#0179a3' },
    cena: { cielo: '#ae8fe4', bajo: '#dca3bc', tarjeta: '#d6caee', suave: '#c7aff5', franja: '#a074e3', cabeza: '#a780e6', m: '#7e53bc' },
    noche: { cielo: '#151c47', medio: '#293578', bajo: '#5a60ad', tarjeta: '#1d2657', franja: '#495cc9', cabeza: '#687de0', m: '#33419d' },
    calma: { cielo: '#a3dfd2', bajo: '#cfeee7', tarjeta: '#cbede5', suave: '#a3dfd2', franja: '#5ec6b3', cabeza: '#6ba8fb', m: '#2463dc' },
    oro: { cielo: '#fed252', bajo: '#ffebaa', tarjeta: '#fbebb6', suave: '#fad365', franja: '#ffdd4d', cabeza: '#faab35', m: '#be7204', cuerpo: '#fff6e0' },
  };
  // Para el estilo de cristal: las cuatro luces de cada fondo (arriba a la izquierda, a la derecha, a media altura a la izquierda y abajo a la derecha) y el color que hay detrás
  const LUCES = {
    ayunas: ['#ff8fb3', '#ffc08a', '#c9a0ff', '#ff9fb8', '#ffd3d6'], desayuno: ['#ffe07a', '#ff9d6b', '#ffc4a3', '#ffd05c', '#ffe3bd'], comida: ['#7fe9f0', '#58b8ff', '#a9c4ff', '#7cf0d2', '#d6f2ff'],
    cena: ['#ab84ff', '#ff9ac0', '#949eff', '#ffb28c', '#d9b5ee'], noche: ['#4a35b8', '#1f5aa8', '#6c39b4', '#24658f', '#121844'],
    calma: ['#5fe0c4', '#86c5ff', '#c3f29a', '#67d3e8', '#d3f5ea'], oro: ['#ffd23f', '#ff9f6e', '#fff0a0', '#ff9fc4', '#ffe28a'],
  };
  const variables = () => ({ '--tinta': TINTA, '--crema': CREMA, '--exito': EXITO, ...Object.fromEntries(Object.entries(MOMENTOS).flatMap(([m, partes]) => Object.entries(partes).map(([parte, color]) => [`--${m}-${parte}`, color]))), ...Object.fromEntries(Object.entries(LUCES).flatMap(([m, luces]) => luces.map((color, i) => [`--${m}-luz${i + 1}`, color]))) });

  raizGlobal.Paleta = { MOMENTOS, LUCES, TINTA, CREMA, EXITO, variables };
  const raiz = raizGlobal.document?.documentElement;
  if (raiz) for (const [nombre, valor] of Object.entries(variables())) raiz.style.setProperty(nombre, valor);
})(globalThis);
