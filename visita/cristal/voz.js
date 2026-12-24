// Leer en voz alta con la voz del propio móvil, para que lo que toma el paciente no salga de él. boca(palabra) mueve la del personaje
(raizGlobal => {
  const leer = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const poner = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin guardar, en modo privado */ } };
  const hay = () => !!raizGlobal.speechSynthesis;
  const callada = () => leer('voz:callada') === '1';
  const puntos = v => (/^es[-_]ES/i.test(v.lang) ? 100 : 0) + (/premium|enhanced|mejorad|natural/i.test(v.name) ? 25 : 0) - (/eloquence|compact/i.test(v.voiceURI) ? 50 : 0);
  function elegir() {
    const suyas = speechSynthesis.getVoices().filter(v => /^es([-_]|$)/i.test(v.lang) && v.localService).sort((a, b) => puntos(b) - puntos(a));
    return suyas.find(v => v.voiceURI === leer('voz:elegida')) ?? suyas[0];
  }
  // Los dibujos de los textos no se leen
  const limpio = t => t.replace(/[\p{Extended_Pictographic}✓]/gu, '').trim();
  function callar(boca) { if (hay()) speechSynthesis.cancel(); boca(''); }
  function decir(texto, boca) {
    callar(boca);
    if (callada() || !hay()) return;
    const t = limpio(texto), u = new SpeechSynthesisUtterance(t), v = elegir();
    u.lang = 'es-ES'; u.rate = .92; u.pitch = 1.1; if (v) u.voice = v;
    u.onboundary = e => boca(t.slice(e.charIndex).match(/^[\p{L}\d]+/u)?.[0] ?? '');
    u.onstart = () => boca(t.split(' ')[0]); u.onend = u.onerror = () => boca('');
    speechSynthesis.speak(u);
  }
  raizGlobal.Voz = { decir, callar, callada, activar: si => poner('voz:callada', si ? '0' : '1') };
})(globalThis);
