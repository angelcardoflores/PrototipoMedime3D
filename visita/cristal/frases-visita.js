// Las palabras de la visita, en un solo sitio. guion-visita.js decide cuáles tocan; aquí solo están ellas. Lo escrito y lo dicho no dependen uno de otro:
// - ESCRITO, lo que se ve: escena.titulo y escena.texto. Lo justo, porque los botones ya dicen qué hacer. Los títulos, sin punto.
// - DICHO, lo que se oye: una frase entera por escena, bien puntuada, porque los puntos y las comas son las pausas de la voz. Es lo que cambia el panel de la prueba (editor-frases.js).
//   Tiene que valer para todos los pacientes, porque cada audio se graba una vez: nada de nombres de medicinas, ni horas, ni listas. Eso se lee en la pantalla.
// Si cambia según el caso, la clave acaba en la variante: toca.varias. Lo que va entre llaves es un hueco que rellena el guion: {cuantas} → 4.
// Lo de salud, en las dos listas, lo tiene que validar un farmacéutico
(raizGlobal => {
  const ESCRITO = {
    'dia.titulo': 'Lleva {lleva} de {de} tomas', 'dia.titulo.vacio': 'Hoy tiene {de} tomas', 'dia.titulo.completo': '¡Día completo!',
    'toca.titulo.una': 'Le toca 1 medicina', 'toca.titulo.varias': 'Le tocan {cuantas} medicinas', 'toca.texto.una': 'Tómela con un vaso de agua.', 'toca.texto.varias': 'Tómelas con un vaso de agua.',
    'cuales.titulo.una': 'Es esta', 'cuales.titulo.varias': 'Son estas {cuantas}',
    'luego.titulo': 'De acuerdo, más tarde', 'luego.texto.una': 'No tarde mucho. Cuando la tome, vuelva aquí.', 'luego.texto.varias': 'No tarde mucho. Cuando las tome, vuelva aquí.',
    'pregunta.titulo.una': '¿Tomó la medicina {toma}?', 'pregunta.titulo.varias': '¿Tomó las medicinas {toma}?',
    'animo.titulo': 'Aún está a tiempo', 'animo.texto.una': 'Tómela ahora con un vaso de agua.', 'animo.texto.varias': 'Tómelas ahora con un vaso de agua.',
    'conseguido.titulo': '¡Misión cumplida!', 'conseguido.texto': 'Ha tomado:',
    'cual.titulo': '¿Cuál le falta?', 'cual.texto': 'Toque la que no ha tomado.',
    'falta.titulo.una': 'Le falta {medicina}', 'falta.titulo.varias': 'Le faltan {cuantas} medicinas', 'falta.texto.una': '{detalle}.', 'falta.texto.varias': '{medicinas}.',
    'apuntado.titulo': 'Queda apuntado', 'apuntado.texto': 'No tome el doble {cuando}. Si tiene dudas, llame a su farmacia.',
    'duda.titulo.una': 'Si no lo sabe, no la tome', 'duda.titulo.varias': 'Si no lo sabe, no las tome', 'duda.texto.una': '¿Sigue en el pastillero? Si no está claro, llame a su farmacia.', 'duda.texto.varias': '¿Siguen en el pastillero? Si no está claro, llame a su farmacia.',
    'como.titulo': '¿Cómo está hoy?', 'quepasa.titulo': '¿Qué le pasa?',
    'escucha.titulo': 'Gracias por contármelo', 'escucha.texto': 'Consúltelo con su médico o en su farmacia. Si empeora, le cuesta respirar o le duele el pecho, llame al 112.',
    'escucha.texto.triste': 'Llame a alguien de confianza. Si le dura varios días, cuénteselo a su médico. Si piensa en hacerse daño, llame al 024: es gratis y atiende a cualquier hora.',
    'aprender.titulo': '{medicina}: ¿para\u00a0qué\u00a0es?',
    'explica.titulo': 'Es {para}', 'explica.texto': 'Si quiere saber más, pregunte en su farmacia.',
    'explica.texto.Para el azúcar': 'Funciona mejor si la toma todos los días, aunque se encuentre bien.',
    'explica.texto.Para la tensión': 'La tensión alta casi nunca se nota. Por eso hay que tomarlo todos los días.',
    'explica.texto.Para el colesterol': 'El colesterol no se nota, pero cuidarlo protege su corazón.',
    'explica.texto.Para proteger el estómago': 'Se toma en ayunas porque así funciona mejor.',
    'explica.texto.Para el dolor': 'Tome solo la cantidad que le indicó su médico, aunque le duela más.',
    'explica.texto.Para no retener líquidos': 'Es normal que le haga ir más al baño.',
    'explica.texto.Para los huesos': 'Ayuda a que sus huesos aprovechen el calcio.',
    'despedida.titulo': 'Hasta luego', 'despedida.texto.espera': 'Su próxima toma es {siguiente}, a las {hora}.', 'despedida.texto.fin': 'Hoy no le toca nada más.',
  };
  const DICHO = {
    dia: 'Hoy lleva {lleva} tomas.', 'dia.una': 'Hoy lleva una toma.', 'dia.vacio': 'Este es su día.', 'dia.completo': '¡Día completo! Las ha tomado todas.',
    'toca.una': '¡Hola! {cuando}, le toca una medicina. Cuando la tome, pulse el botón.', 'toca.varias': '¡Hola! {cuando}, le tocan {cuantas} medicinas. Cuando las tome, pulse el botón.',
    'cuales.una': 'Es esta.', 'cuales.varias': 'Son estas {cuantas}.',
    'luego.una': 'De acuerdo, pero no tarde mucho. Cuando la tome, vuelva y me lo dice. Aquí le espero.', 'luego.varias': 'De acuerdo, pero no tarde mucho. Cuando las tome, vuelva y me lo dice. Aquí le espero.',
    'pregunta.una': 'Me alegro de verle. ¿Tomó la medicina {toma}?', 'pregunta.varias': 'Me alegro de verle. ¿Tomó las medicinas {toma}?', 'pregunta.juntas': 'Me alegro de verle. ¿Tomó las medicinas que le tocaban antes?',
    'animo.una': 'Aún está a tiempo. Tómela ahora con un vaso de agua. Yo le acompaño.', 'animo.varias': 'Aún está a tiempo. Tómelas ahora con un vaso de agua. Yo le acompaño.',
    'conseguido.una': '¡Misión cumplida! Ya la ha tomado.', 'conseguido.varias': '¡Misión cumplida! Ya las ha tomado todas.',
    cual: '¿Cuál le falta? Toque en la lista la que no ha tomado.',
    'falta.una': 'Aún está a tiempo. Le falta una medicina. Tómela ahora con un vaso de agua.', 'falta.varias': 'Aún está a tiempo. Le faltan algunas medicinas. Tómelas ahora con un vaso de agua.',
    apuntado: 'Gracias por decírmelo, queda apuntado. No tome el doble la próxima vez. Si tiene dudas, llame a su farmacia.',
    'duda.una': 'Eso nos pasa a todos. Si no lo sabe, no la tome. Mire si sigue en el pastillero y, si no está claro, llame a su farmacia.', 'duda.varias': 'Eso nos pasa a todos. Si no lo sabe, no las tome. Mire si siguen en el pastillero y, si no está claro, llame a su farmacia.',
    como: 'Me gusta volver a verle. ¿Cómo está hoy?', quepasa: 'Le escucho. ¿Qué le pasa?',
    // Acaba con lo mismo que dice cerebro.js: si cambia una, que cambie la otra
    escucha: 'Gracias por contármelo. Siento que no se encuentre bien. Yo no puedo saber a qué se debe: consúltelo con su médico o en su farmacia. Si empeora, le cuesta respirar o le duele el pecho, llame al 112.',
    'escucha.triste': 'Gracias por contármelo. Siento que esté así. Hablar ayuda: llame a alguien de confianza. Si le dura varios días, cuénteselo a su médico. Si piensa en hacerse daño, llame al 024: es gratis y atiende a cualquier hora.',
    aprender: '¿Jugamos a una pregunta? ¿Para qué es esta medicina?',
    'respuesta.acierta': '¡Eso es!', 'respuesta.aprende': 'Hoy ha aprendido algo.',
    explica: 'Lo tiene escrito en la pantalla. Si quiere saber más, pregunte en su farmacia.',
    'explica.Para el azúcar': 'Es para el azúcar. Funciona mejor si la toma todos los días, aunque se encuentre bien.',
    'explica.Para la tensión': 'Es para la tensión. La tensión alta casi nunca se nota. Por eso hay que tomarlo todos los días.',
    'explica.Para el colesterol': 'Es para el colesterol. El colesterol no se nota, pero cuidarlo protege su corazón.',
    'explica.Para proteger el estómago': 'Es para proteger el estómago. Se toma en ayunas porque así funciona mejor.',
    'explica.Para el dolor': 'Es para el dolor. Tome solo la cantidad que le indicó su médico, aunque le duela más.',
    'explica.Para no retener líquidos': 'Es para no retener líquidos. Es normal que le haga ir más al baño.',
    'explica.Para los huesos': 'Es para los huesos. Ayuda a que sus huesos aprovechen el calcio.',
    'despedida.espera': 'Hasta luego. Su próxima toma es {siguiente}. Aquí me tiene cuando quiera.', 'despedida.fin': 'Hasta luego. Hoy no le toca nada más. Aquí me tiene cuando quiera.',
  };

  // ---------- Los únicos huecos de lo dicho, con todo lo que puede ir en ellos: así la lista de audios es cerrada ----------
  const TOMAS = {
    cuando: { ayunas: 'en ayunas', desayuno: 'en el desayuno', comida: 'en la comida', cena: 'en la cena', noche: 'por la noche' },
    toma: { ayunas: 'de ayunas', desayuno: 'del desayuno', comida: 'de la comida', cena: 'de la cena', noche: 'de la noche' },
    siguiente: { ayunas: 'la de ayunas', desayuno: 'el desayuno', comida: 'la comida', cena: 'la cena', noche: 'la de la noche' },
  };
  const MAXIMO = 20;   // medicinas en una toma
  const del2al = n => Array.from({ length: n - 1 }, (_, i) => i + 2);
  const VALORES = { ...Object.fromEntries(Object.entries(TOMAS).map(([hueco, suyos]) => [hueco, Object.values(suyos)])), cuantas: del2al(MAXIMO), lleva: del2al(Object.keys(TOMAS.toma).length - 1) };

  const HUECO = /\{([^{}]*)\}/g;
  const huecos = texto => [...texto.matchAll(HUECO)].map(([, nombre]) => nombre);
  // Si el hueco empieza la frase, en mayúscula
  const empieza = antes => /(^|[.!?…]\s+)[¡¿]?$/.test(antes);
  const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
  function rellenar(texto, datos) {
    return texto.replace(HUECO, (todo, nombre, sitio) => {
      if (!Object.hasOwn(datos, nombre)) return todo;
      return empieza(texto.slice(0, sitio)) ? mayuscula(String(datos[nombre])) : datos[nombre];
    });
  }

  let cambiadas = {};
  const original = clave => DICHO[clave];
  const plantilla = clave => cambiadas[clave] ?? original(clave);
  const claveEn = (lista, base, variantes) => variantes.map(v => `${base}.${v}`).find(c => Object.hasOwn(lista, c)) ?? base;
  // Un audio por frase; y la toma, que va delante y acaba en coma, en otro: «En la comida,» «le tocan 4 medicinas.»
  const trozos = texto => (texto.match(/.+?(?:[.!?…]+|\},)(?=\s|$)|.+$/g) ?? []).map(t => t.trim()).filter(Boolean);
  const audiosDe = (clave, datos) => trozos(plantilla(clave) ?? '').map(t => rellenar(t, datos));
  // Un trozo con todo lo que puede ir en su primer hueco, y así hasta que no queden
  function todosDe(trozo) {
    const nombre = huecos(trozo).find(n => Object.hasOwn(VALORES, n));
    return nombre ? VALORES[nombre].flatMap(valor => todosDe(rellenar(trozo, { [nombre]: valor }))) : [trozo];
  }
  const audios = () => [...new Set(Object.keys(DICHO).flatMap(clave => trozos(plantilla(clave)).flatMap(todosDe)))];

  // { titulo, texto (lo escrito), dicho, audios (lo dicho, en trozos), frases: [{ clave, datos }] (de dónde sale lo dicho) }
  function decir(escena, variantes = [], datos = {}) {
    const escrito = parte => rellenar(ESCRITO[claveEn(ESCRITO, `${escena}.${parte}`, variantes)] ?? '', datos), clave = claveEn(DICHO, escena, variantes);
    const suyos = Object.fromEntries(Object.entries(datos).filter(([nombre]) => Object.hasOwn(VALORES, nombre)));
    return { titulo: escrito('titulo'), texto: escrito('texto'), dicho: rellenar(plantilla(clave) ?? '', suyos), audios: audiosDe(clave, suyos), frases: [{ clave, datos: suyos }] };
  }

  // ---------- Cambiar lo dicho, para la prueba ----------
  const esCambio = ([clave, texto]) => Object.hasOwn(DICHO, clave) && typeof texto === 'string' && texto !== original(clave);
  const sirve = ([, texto]) => huecos(texto).every(n => Object.hasOwn(VALORES, n));
  const poner = pares => { cambiadas = Object.fromEntries(pares.filter(esCambio)); };
  // Lo guardado puede ser de cuando había otros huecos
  const usar = cambios => poner(Object.entries(cambios ?? {}).filter(esCambio).filter(sirve));
  const cambiar = (clave, texto) => poner(Object.entries({ ...cambiadas, [clave]: texto }));
  const cambios = () => ({ ...cambiadas });

  raizGlobal.Frases = { TOMAS, decir, audios, audiosDe, original, plantilla, rellenar, huecos, empieza, mayuscula, usar, cambiar, cambios };
})(globalThis);
