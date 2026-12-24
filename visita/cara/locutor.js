// Pone los audios grabados de la visita (audios-visita.js) uno detrás de otro, y mueve la boca del personaje con cada palabra.
// Si alguno no está grabado, porque se ha cambiado la frase, la lee entera la voz del móvil (voz.js): nunca dos voces en la misma frase
(raizGlobal => {
  const { Voz } = raizGlobal, CARPETA = 'audios/visita/', PAUSA = 160;   // entre uno y otro, en milésimas
  const grabado = frase => Object.hasOwn(raizGlobal.AUDIOS_VISITA ?? {}, frase), sitio = frase => CARPETA + raizGlobal.AUDIOS_VISITA[frase];
  // Siempre el mismo: en el iPhone solo suena sin tocar el que ya sonó una vez al tocar
  let altavoz, vez = 0, reloj, cuadro;

  function callar(boca) {
    vez++; clearTimeout(reloj); cancelAnimationFrame(cuadro);
    altavoz?.pause(); Voz.callar(boca);
  }
  // Qué palabra va por ahí: se reparten por lo larga que es cada una
  function palabraEn(frase, parte) {
    const palabras = frase.match(/[\p{L}\d]+/gu) ?? [], letras = palabras.join('').length;
    let van = 0;
    return palabras.find(p => (van += p.length) / letras > parte) ?? '';
  }
  function moverBoca(frase, boca, mia, antes) {
    if (mia !== vez) return;
    const palabra = altavoz.paused ? '' : palabraEn(frase, altavoz.currentTime / altavoz.duration || 0);
    if (palabra !== antes) boca(palabra);
    cuadro = requestAnimationFrame(() => moverBoca(frase, boca, mia, palabra));
  }
  function sonar([frase, ...quedan], boca, mia) {
    if (mia !== vez || !frase) return;
    if (quedan.length) new Audio(sitio(quedan[0])).preload = 'auto';   // para que no haya espera al llegar
    altavoz.onended = () => { cancelAnimationFrame(cuadro); boca(''); reloj = setTimeout(() => sonar(quedan, boca, mia), PAUSA); };
    altavoz.onerror = () => { if (mia === vez) { cancelAnimationFrame(cuadro); Voz.decir([frase, ...quedan].join(' '), boca); } };
    altavoz.src = sitio(frase);
    altavoz.play()?.catch(() => { /* al abrir, sin haber tocado nada, el navegador no deja que suene */ });
    moverBoca(frase, boca, mia, '');
  }
  function decir(frases, boca) {
    callar(boca);
    if (Voz.callada()) return;
    if (!frases.every(grabado)) { Voz.decir(frases.join(' '), boca); return; }
    altavoz ??= new Audio(); sonar(frases, boca, vez);
  }
  raizGlobal.Locutor = { decir, callar, grabado };
})(globalThis);
