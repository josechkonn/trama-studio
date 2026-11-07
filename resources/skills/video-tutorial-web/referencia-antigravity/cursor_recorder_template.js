/**
 * cursor_recorder_template.js
 * Inyecta un cursor SVG corporativo con animación de ripple y ejecuta la
 * coreografía cronometrada derivada de la transcripción palabra por palabra (Whisper).
 *
 * REGLA INVIOLABLE: NUNCA hacer clic hasta el segundo exacto en que la locución
 * hace mención a la acción o elemento interactivo.
 */

async function runSceneChoreography() {
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // 1. Inyectar cursor personalizado elegante si no existe
  let c = document.getElementById('demo-cursor');
  if (!c) {
    c = document.createElement('div');
    c.id = 'demo-cursor';
    c.style.cssText = `
      position: fixed;
      top: 150px;
      left: 500px;
      width: 32px;
      height: 32px;
      z-index: 99999999;
      pointer-events: none;
      transition: top 0.75s cubic-bezier(0.22, 1, 0.36, 1), left 0.75s cubic-bezier(0.22, 1, 0.36, 1);
    `;
    c.innerHTML = `
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" style="filter: drop-shadow(0 4px 6px rgba(0,0,0,0.45)); transform: rotate(-15deg);">
        <path d="M4 2L10 22L13 14L21 11L4 2Z" fill="#15803d" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
      </svg>
      <div id="demo-cursor-ripple" style="position: absolute; top: -6px; left: -6px; width: 44px; height: 44px; border-radius: 50%; border: 3px solid #d97706; background: rgba(217, 119, 6, 0.25); transform: scale(0); opacity: 0; transition: transform 0.4s ease-out, opacity 0.4s ease-out;"></div>
    `;
    document.body.appendChild(c);
  }

  function move(x, y) {
    c.style.left = x + 'px';
    c.style.top = y + 'px';
  }

  function click() {
    const ripple = document.getElementById('demo-cursor-ripple');
    if (ripple) {
      ripple.style.transition = 'none';
      ripple.style.transform = 'scale(0.2)';
      ripple.style.opacity = '1';
      requestAnimationFrame(() => {
        ripple.style.transition = 'transform 0.45s ease-out, opacity 0.45s ease-out';
        ripple.style.transform = 'scale(2.2)';
        ripple.style.opacity = '0';
      });
    }
  }

  // --- COREOGRAFÍA SEGÚN TIMESTAMPS DE TRANSCRIPCIÓN ---
  // Ejemplo:
  // await sleep(1500);
  // move(targetX, targetY); // hover suave
  // await sleep(2000);
  // click(); // CLIC ESTRICTAMENTE EN EL SEGUNDO QUE EL AUDIO LO INDICA
  // targetElement.click();

  return "choreography completed";
}
