/** Draw once at rest; animate only visible, focused previews at at most 30 fps. */
export function animateCanvas(
  canvas: HTMLCanvasElement,
  draw: () => void,
  active: boolean,
  interactionOnly = false,
) {
  draw();
  if (!active) return () => {};

  let visible = false;
  let frame = 0;
  let lastFrame = 0;
  let lastInteraction = performance.now();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const allowed = () => visible && !document.hidden && document.hasFocus()
    && !reducedMotion.matches
    && (!interactionOnly || performance.now() - lastInteraction < 2000);

  const tick = (now: number) => {
    frame = 0;
    if (!allowed()) return;
    if (now - lastFrame >= 1000 / 30) {
      draw();
      lastFrame = now;
    }
    frame = requestAnimationFrame(tick);
  };
  const sync = () => {
    if (!allowed()) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) {
      frame = requestAnimationFrame(tick);
    }
  };
  const interact = () => {
    lastInteraction = performance.now();
    sync();
  };
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('focus', sync);
  window.addEventListener('blur', sync);
  reducedMotion.addEventListener('change', sync);
  if (interactionOnly) canvas.addEventListener('pointermove', interact);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('focus', sync);
    window.removeEventListener('blur', sync);
    reducedMotion.removeEventListener('change', sync);
    canvas.removeEventListener('pointermove', interact);
  };
}
