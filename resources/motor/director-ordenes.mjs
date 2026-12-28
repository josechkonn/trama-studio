// Orders of the user in the chat. Pure module: the studio (Vite) and the server read them the same way.

/** Detecta si el usuario pidió saltar las paradas del Director y producir todo de corrido. */
export function esModoDirecto(texto = '') {
  const t = String(texto || '').trim();
  if (!t) return false;
  return /\b(?:haz(?:lo)?|hacer(?:lo)?|ve|ir|todo|genera(?:r)?|produce|producir)\s+directo\b|\bsin\s+(?:pausas?|paradas?|preguntar(?:\s+nada)?|confirmar)\b|\bsaltar\s+paradas?\b/i.test(t);
}

/** Detecta si la respuesta del usuario aprueba la parada actual ('idea' o 'guion'). */
export function esAprobacionFase(texto = '', fase = 'idea') {
  const t = String(texto || '').trim();
  if (!t) return false;

  const aprobacionGenerica = /^(?:s[ií]|ok|vale|dale|adelante|perfecto|aprobado|aprueba|contin[uú]a|continuar|siguiente|listo|me\s+gusta|me\s+parece\s+bien|de\s+acuerdo|va|venga)(?:[\s,]+(?:dale|adelante|perfecto|listo|por\s+favor|con\s+eso))*[.!?\s]*$/i.test(t);
  if (aprobacionGenerica) return true;

  if (fase === 'idea') {
    return /\b(?:aprobar|aprobada|aprueba|adelante|dale|s[ií]|perfecto|listo)\b[\s\S]{0,40}\b(?:idea|enfoque|propuesta|guion)\b|\b(?:escrib(?:e|ir)|haz|hacer|genera(?:r)?|pasa(?:r)?\s+a)\s+(?:el\s+)?guion\b/i.test(t);
  }

  if (fase === 'guion') {
    return /\b(?:aprobar|aprobado|aprueba|adelante|dale|s[ií]|perfecto|listo)\b[\s\S]{0,40}\b(?:guion|video|producci[oó]n|render)\b|\b(?:produc(?:e|ir)|genera(?:r)?|renderiz(?:a|ar)|haz|hacer|crea(?:r)?)\s+(?:el\s+)?video\b/i.test(t);
  }

  return false;
}
