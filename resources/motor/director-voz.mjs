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

const NOMBRA_VOZ = /\b(?:voz|locuci[oó]n|narraci[oó]n)\b|\b(?:mi|el)\s+audio\b|\bmi\s+grabaci[oó]n\b/i;
const NOMBRA_MUSICA = /\b(?:m[uú]sica|canci[oó]n|melod[ií]a|beat|efectos?\s+de\s+sonido)\b/i;
const PIDE_SONIDO = /\bmejor\b|\bmejor(?:a|ar|as|arla|arlo|ala|alo|e|en)\b|mej[oó]ra(?:me|la|lo|r)?\b|volumen|ruido|\beco\b|reverb|\bgraves?\b|agud[oa]s?|\bbajos?\b|ecualiz|\blimpi|n[ií]tid|\bclar[oa]\b|claridad|masteriz|profesional|(?<!ai )(?<!voice )\bestudio\b(?!\s+(?:de|sobre)\s+(?!grabaci))|m[aá]s\s+(?:fuerte|alt[oa]|baj[oa])|se\s+(?:oye|escucha)\s+(?:mal|baj|feo|lejos|fatal)/i;
const PIDE_CAMBIO = /\b(?:a[ñn][aá]d\w*|agr[eé]g\w*|suma\w*|pon|pon(?:le|lo|la|er)|mete\w*|meter|incluy\w*|incluir|qu[ií]t\w*|s[aá]ca\w*|elim[ií]n\w*|c[aá]mbi\w*|modif[ií]c\w*|aj[uú]st\w*|reajust\w*|rehaz\w*|rehac\w*|mueve\w*|mover|corr[ií]g\w*|correg\w*|arr[eé]gl\w*|mej[oó]r[ae]\w*|integr\w*|coloca\w*|cort\w*|recort\w*|haz|hacer|sube\w*|subir|baja\w*|bajar)\b/i;
const PIDE_LIMPIAR = /\b(?:qu[ií]t\w*|elim[ií]n\w*|reduc\w*|limpi\w*|b[oó]rr\w*|s[aá]ca\w*)\b[^,.;]*\b(?:ruidos?|eco|zumbido|siseo|sonidos?\s+de\s+fondo)\b/i;
/** Anything of the video that is not how the voice sounds: script, texts, images, scenes. */
const OTRA_COSA = /\b(?:gui[oó]n|textos?|frases?|palabras?|letras?|letreros?|t[ií]tulos?|r[oó]tulos?|subt[ií]tulos?|escenas?|im[aá]gen(?:es)?|fotos?|visual(?:es)?|colou?r(?:es)?|animaci[oó]n(?:es)?|movimientos?|c[aá]mara|transici[oó]n(?:es)?|personajes?|logos?|portada|gancho|hook|cierre|cta)\b/i;
/** What the voice has to SAY, not how it sounds. */
const DICTA_CONTENIDO = /\b(?:di|diga|digan|dig[aá]mos|menciona|mencione|cuenta|cuente|explica|explique)\b|\b(?:a[ñn][aá]d\w*|agr[eé]g\w*|pon\w*|incluy\w*)\s+(?:a|en)\s+la\s+(?:voz|narraci[oó]n|locuci[oó]n)\b/i;
/** Another voice instead of the recorded one. */
const OTRA_VOZ = /\botra\s+voz\b|\bcambi\w+\s+(?:de\s+|la\s+)?voz\b|\bcambi\w+\b[^,.;]*\bvoz\b[^,.;]*\bpor\s+(?:una?|otr[ao]|la\s+de)\b|\b(?:us[ae]\w*|usar|pon|poner|ponle|quiero|prefiero)\s+(?:la|una)\s+voz\s+(?:de|sint)\s*(?!estudio)\w|\blocutora?\b|\bnarradora?\b|sint[eé]tica|\bIA\b/i;
const NO_TOCAR_VOZ = /\bno\s+(?:me\s+|le\s+|la\s+)?(?:mejores|toques|cambies|limpies|proceses|ajustes|edites|modifiques|subas|bajes)\b[^,.;]*\b(?:voz|audio|grabaci[oó]n|locuci[oó]n)\b|\bd[eé]ja\w*\s+(?:mi|la)\s+(?:voz|grabaci[oó]n|locuci[oó]n)\s+(?:como|igual|as[ií]|tal)/i;
/** Politeness and glue: a piece of the message with nothing else asks for nothing. */
const RELLENO = /\b(?:ok|okey|vale|hola|bueno|pero|por\s+favor|porfa|gracias|puedes|podr[ií]as|quiero|necesito|que|y|es|est[eé]|suen[ea]|as[ií]|m[aá]s|un|una|el|la|lo|mi|de|se|no|s[eé]|c[oó]mo|muy|bien|tambi[eé]n|adem[aá]s|todo|solo)\b|[^\p{L}\p{N}]+/giu;
const sinCitas = (t) => String(t).replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, ' ');
/** The message cut in the separate things it asks for. */
const pedidos = (t) => sinCitas(t).split(/[,.;:\n]+|\s+(?:y|e|adem[aá]s|tambi[eé]n)\s+/i).map((c) => c.trim()).filter(Boolean);
const deVoz = (c) => !OTRA_COSA.test(c) && !DICTA_CONTENIDO.test(c) && (PIDE_LIMPIAR.test(c) || (NOMBRA_VOZ.test(c) && !NOMBRA_MUSICA.test(c)));

/** True when the message asks to replace the voice with another one. */
export const pideOtraVoz = (texto = '') => OTRA_VOZ.test(sinCitas(texto)) || proveedorPedido(texto) !== null;

/** True when the message asks for the recorded voice to sound better (volume, noise, tone), not for another voice. */
export function pideMejorarVoz(texto = '') {
  const t = String(texto);
  if (/^\s*¿?\s*(?:c[oó]mo|qu[eé]|por\s+qu[eé]|cu[aá]l|cu[aá]nto)\b/i.test(t)) return false;
  if (pideOtraVoz(t) || NO_TOCAR_VOZ.test(sinCitas(t))) return false;
  return pedidos(t).some((c) => deVoz(c) && (PIDE_LIMPIAR.test(c) || PIDE_SONIDO.test(c)));
}

/** How strong the clean-up is: `agresivo` when they insist on the noise, `suave` when they want it natural. */
export function modoMejoraVoz(texto = '') {
  if (/mucho\s+(?:ruido|eco)|todo\s+el\s+ruido|sigue\s+(?:el\s+|habiendo\s+)?(?:ruido|eco)|a[uú]n\s+(?:se\s+(?:oye|escucha)|hay)\s+(?:el\s+)?(?:ruido|eco)/i.test(texto)) return 'agresivo';
  if (/rob[oó]tic|artificial|m[aá]s\s+natural|menos\s+procesad/i.test(texto)) return 'suave';
  return 'estudio';
}

/** True when the message orders a change of the video (a verb of change on anything but how the voice sounds). */
export const ordenaCambio = (texto = '') => pedidos(texto).some((c) => PIDE_CAMBIO.test(c) && !deVoz(c));

/**
 * True when, besides how the voice sounds, the message asks for something else. When in doubt it says yes: a needless
 * edit pass costs a little time, a dropped request costs the creator's trust.
 */
export function pideOtroCambioVideo(texto = '') {
  return pedidos(texto).some((c) => {
    if (deVoz(c)) return false;
    if (OTRA_COSA.test(c) || NOMBRA_MUSICA.test(c)) return true;
    return !PIDE_SONIDO.test(c) && c.replace(RELLENO, '').length > 0;
  });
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
