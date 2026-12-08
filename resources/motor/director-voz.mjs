// What a chat message asks about the voice-over, shared by the studio (src/App.tsx) and the server's director router so
// both decide the same way. Pure: no imports, safe in the browser bundle.

const QUIERE_VOZ = /\b(?:locuci[oó]n|voz|narraci[oó]n|narrador|locutor)\b/i;

/**
 * True when the message asks to synthesize the voice. «Aprobar guion» alone keeps meaning «approve and voice it»; «Aprobar
 * guion y …» only does when the rest talks about the voice («…y generar locución con Achird»), so a style's own next step
 * («…y hacer plan de rodaje») goes to its director instead.
 */
export function pideSintetizarVoz(texto = '') {
  const t = String(texto).trim();
  if (pideGrabarVozPropia(t)) return false;
  const aprobar = /\baprobar\s+gui[oó]n\b([\s\S]*)$/i.exec(t);
  if (aprobar) {
    const resto = aprobar[1].replace(/^[\s.,;:!¡?¿]+/, '');
    return !resto || QUIERE_VOZ.test(resto);
  }
  return /sintetizar\s+(?:la\s+)?voz|generar\s+(?:la\s+)?locuci[oó]n|generar\s+la\s+voz|regenerar\s+(?:la\s+)?locuci[oó]n|volver\s+a\s+generar\s+la\s+locuci[oó]n|ya\s+inici[eé]\s+sesi[oó]n\s+en\s+google/i.test(t);
}

/**
 * «Aprobar guion y <paso>» where the step is neither the voice nor producing the video (e.g. «…y hacer plan de rodaje»):
 * the style's director takes that step; nothing is synthesized or rendered.
 */
export function nombraOtroPaso(texto = '') {
  const m = /\baprobar\s+gui[oó]n\s+y\s+([\s\S]+)$/i.exec(String(texto).trim());
  if (!m) return false;
  return !QUIERE_VOZ.test(m[1]) && !/\b(?:video|producci[oó]n|producir|render\w*|montaje|montar)\b/i.test(m[1]);
}

/** True when the creator chooses to record or upload the voice-over themselves. */
export function pideGrabarVozPropia(texto = '') {
  return /subir\s+mi\s+propio|subir\s+otro\s+archivo|usar\s+mi\s+propia\s+voz|subir\s+(?:el\s+|mi\s+)?audio|grabar\s+mi\s+voz|la\s+grabo\s+yo|yo\s+grabo\s+la\s+voz|grabo\s+yo\s+la\s+voz|la\s+voz\s+(?:en\s+off\s+)?la\s+grabo/i.test(String(texto));
}

/** Provider named in the message, or null when it names none. */
export function proveedorPedido(texto = '') {
  const t = String(texto);
  if (/voice\s*studio/i.test(t)) return 'voicestudio';
  if (/elevenlabs|eleven\s+labs/i.test(t)) return 'elevenlabs';
  if (/google\s+ai\s+studio|ai\s+studio|achird/i.test(t)) return 'ai-studio';
  return null;
}

/** Choices after a failed synthesis: retry, the other providers, recording it oneself, and the failing provider's fix. */
export function opcionesFalloVoz({ proveedor = 'ai-studio', voz = 'Achird' } = {}) {
  const otros = {
    'ai-studio': 'Generar locución con Achird (Google AI Studio)',
    voicestudio: 'Generar locución con VoiceStudio',
    elevenlabs: 'Generar locución con ElevenLabs'
  };
  const arreglo = {
    'ai-studio': 'Conectar mi cuenta de Google con AI Studio',
    voicestudio: 'Abrir Opciones → Voz para revisar VoiceStudio',
    elevenlabs: 'Abrir Opciones → Voz para conectar ElevenLabs'
  };
  return [
    `🔄 Reintentar locución con ${voz}`,
    ...Object.entries(otros).filter(([k]) => k !== proveedor).map(([, v]) => v),
    'La voz en off la grabo yo',
    arreglo[proveedor] || arreglo['ai-studio']
  ];
}
