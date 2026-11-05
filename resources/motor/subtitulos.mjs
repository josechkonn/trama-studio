export const CAPTION_STYLES = ['editorial','impacto','susurro','dato'];
export const CAPTION_EFFECTS = ['etiqueta','subrayado','brillo','temblor'];
export function cleanCaptionText(value) {
  return String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9%]+/g,' ').trim();
}
export function selectCaptionHighlights(scene, candidates) {
  const source=cleanCaptionText(scene.text);
  return (Array.isArray(candidates)?candidates:[]).filter(h=>h&&CAPTION_EFFECTS.includes(h.effect)&&typeof h.text==='string'&&h.text.length<=80&&source.includes(cleanCaptionText(h.text))).slice(0,2).map(h=>({text:h.text,effect:h.effect}));
}
