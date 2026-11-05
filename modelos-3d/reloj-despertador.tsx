// Reloj despertador: un reloj despertador mecánico vintage de latón con dos campanas, patas, esfera crema con números legibles y agujas negras. Mide 1.35 de alto y se para en el piso, en el origen.
import React, { useMemo } from "react";
import * as THREE from "three";
import { V3 } from "./comun";

/**
 * Genera la textura de la carátula / esfera del reloj en alta definición.
 * Fondo crema vintage, números arábigos clásicos del 1 al 12, marcas de 60 minutos,
 * sub-esfera de ajuste de alarma e inscripciones mecánicas de época.
 */
function creaTexturaEsfera(colorFondo = "#f5f0e1", colorTexto = "#141310"): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const dim = 1024;
  const lienzo = document.createElement("canvas");
  lienzo.width = dim;
  lienzo.height = dim;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return null;

  const cx = dim / 2;
  const cy = dim / 2;
  const radio = dim * 0.47;

  // Fondo circular crema que cubre todo el lienzo para evitar transparencias o fondos oscuros
  const grad = ctx.createRadialGradient(cx, cy, radio * 0.15, cx, cy, radio * 1.05);
  grad.addColorStop(0, "#fffef7");
  grad.addColorStop(0.7, colorFondo);
  grad.addColorStop(1, "#e6ddc3");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, dim, dim);

  // Aro exterior doble de latón envejecido / tinta oscura
  ctx.strokeStyle = "#4a3c1b";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, radio - 4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = colorTexto;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, radio - 18, 0, Math.PI * 2);
  ctx.stroke();

  // Pista de minutos interior
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radio - 58, 0, Math.PI * 2);
  ctx.stroke();

  // 60 marcas radiales de minutos y horas
  for (let i = 0; i < 60; i++) {
    const ang = (i * Math.PI) / 30 - Math.PI / 2;
    const esHora = i % 5 === 0;
    const rExt = radio - 20;
    const rInt = esHora ? radio - 56 : radio - 38;

    ctx.strokeStyle = colorTexto;
    ctx.lineWidth = esHora ? 6 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rInt, cy + Math.sin(ang) * rInt);
    ctx.lineTo(cx + Math.cos(ang) * rExt, cy + Math.sin(ang) * rExt);
    ctx.stroke();

    // Pequeños diamantes en las horas
    if (esHora) {
      const rPunto = radio - 72;
      ctx.fillStyle = "#8c621c";
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rPunto, cy + Math.sin(ang) * rPunto, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Números 1 al 12 en tipografía serif clásica de reloj despertador con máxima legibilidad
  const rNum = radio - 118;
  ctx.fillStyle = colorTexto;
  ctx.font = 'bold 74px "Georgia", "Times New Roman", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let h = 1; h <= 12; h++) {
    const ang = (h * Math.PI) / 6 - Math.PI / 2;
    const x = cx + Math.cos(ang) * rNum;
    const y = cy + Math.sin(ang) * rNum;
    ctx.fillText(String(h), x, y);
  }

  // Sub-esfera pequeña para ajuste de alarma (a las 6)
  const subY = cy + 130;
  const subR = 64;
  ctx.strokeStyle = "#6b5832";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, subY, subR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#6b5832";
  ctx.font = 'bold 18px "Georgia", serif';
  ctx.fillText("12", cx, subY - subR + 14);
  ctx.fillText("6", cx, subY + subR - 14);
  ctx.fillText("3", cx + subR - 14, subY);
  ctx.fillText("9", cx - subR + 14, subY);

  // Marcas de la sub-esfera
  for (let m = 0; m < 12; m++) {
    const ang = (m * Math.PI) / 6 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (subR - 6), subY + Math.sin(ang) * (subR - 6));
    ctx.lineTo(cx + Math.cos(ang) * (subR - 2), subY + Math.sin(ang) * (subR - 2));
    ctx.stroke();
  }

  // Aguja estática de la sub-esfera de alarma (apuntando a las 6)
  ctx.strokeStyle = "#8c2a22";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx, subY);
  ctx.lineTo(cx, subY + subR - 20);
  ctx.stroke();

  // Inscripciones vintage de marca y mecanismo
  ctx.fillStyle = "#3a301a";
  ctx.font = 'bold 24px "Georgia", "Times New Roman", serif';
  ctx.fillText("CHRONOS", cx, cy - 120);

  ctx.font = '600 13px "Georgia", sans-serif';
  ctx.letterSpacing = "2px";
  ctx.fillStyle = "#6b5832";
  ctx.fillText("PRECISION ALARM", cx, cy - 96);
  ctx.fillText("2 JEWELS", cx, cy + 46);
  ctx.fillText("MECHANICAL MOVEMENT", cx, cy + 64);

  const textura = new THREE.CanvasTexture(lienzo);
  textura.anisotropy = 8;
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.needsUpdate = true;
  return textura;
}

export type RelojDespertadorProps = {
  pos?: V3;
  escala?: number;
  giro?: number;
  cuadro?: number;
  fps?: number;
  campaneo?: number;
  colorLatón?: string;
  colorEsfera?: string;
  horas?: number;
  minutos?: number;
};

/**
 * RelojDespertador: Componente React Three Fiber fiel y detallado de un reloj despertador mecánico de latón.
 * Incluye carcasa cilíndrica biselada, dos campanas acústicas con remates torneados, martillo percutor
 * oscilante, asa de arco superior, patas cónicas torneadas que descansan en y=0, esfera crema texturizada,
 * agujas negras de horas y minutos con segundero rojo en tic-tac continuo, marcas horarias en relieve,
 * y tapa trasera con mariposas de cuerda y perillas de ajuste.
 */
export const RelojDespertador: React.FC<RelojDespertadorProps> = ({
  pos = [0, 0, 0],
  escala = 1,
  giro = 0,
  cuadro = 0,
  fps = 24,
  campaneo = 0,
  colorLatón = "#cca038",
  colorEsfera = "#f5f0e1",
  horas = 7,
  minutos = 15,
}) => {
  const texturaDial = useMemo(() => creaTexturaEsfera(colorEsfera), [colorEsfera]);

  // Materiales de alta fidelidad física
  const latonMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorLatón),
        metalness: 0.88,
        roughness: 0.26,
      }),
    [colorLatón]
  );

  const latonCampanaMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color("#d9ab3e"),
        metalness: 0.94,
        roughness: 0.18,
      }),
    []
  );

  const latonOscuroMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color("#966f20"),
        metalness: 0.8,
        roughness: 0.38,
      }),
    []
  );

  const esferaMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texturaDial ?? undefined,
        color: new THREE.Color("#ffffff"),
        roughness: 0.4,
        metalness: 0.02,
      }),
    [texturaDial]
  );

  const agujaNegraMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color("#1a1918"),
        roughness: 0.35,
        metalness: 0.65,
      }),
    []
  );

  const agujaRojaMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color("#a92b23"),
        roughness: 0.25,
        metalness: 0.6,
      }),
    []
  );

  // Animación mecánica determinista derivada de cuadro / fps
  const t = cuadro / fps;
  // Tic-tac mecánico de la aguja segundera (paso discreto de reloj analógico)
  const pasoSeg = Math.floor(t) + Math.min(1, (t % 1) * 6);
  const anguloSeg = -(pasoSeg / 60) * Math.PI * 2;
  const anguloMin = -((minutos + t / 60) / 60) * Math.PI * 2;
  const anguloHora = -((horas + (minutos + t / 60) / 60) / 12) * Math.PI * 2;

  // Oscilación del martillo de campana
  // Si campaneo está activo o campanea levemente
  const anguloMartillo = campaneo > 0 ? Math.sin(t * 45) * 0.2 * campaneo : 0;
  // Ligera vibración física del reloj cuando suena la alarma
  const temblorAlarma = campaneo > 0 ? Math.sin(t * 40) * 0.003 * campaneo : 0;

  // Geometría y dimensiones:
  // Centro del tambor del reloj: y = 0.72m
  // Radio del tambor = 0.44m, profundidad = 0.28m
  // Inclinación hacia atrás natural de reloj despertador (~ 7 grados = 0.12 rad)
  const yTambor = 0.72;
  const rTambor = 0.44;
  const zProfundidad = 0.28;

  return (
    <group position={[pos[0] + temblorAlarma, pos[1], pos[2]]} rotation={[0, giro, 0]} scale={escala}>
      {/* CUERPO PRINCIPAL INCLINADO HACIA ATRÁS EN SU BASE */}
      <group position={[0, yTambor, 0]} rotation={[-0.1, 0, 0]}>
        {/* CARCASA METÁLICA CILÍNDRICA (Tambor principal de latón, cilindro abierto) */}
        <mesh rotation={[Math.PI / 2, 0, 0]} material={latonMaterial} castShadow receiveShadow>
          <cylinderGeometry args={[rTambor, rTambor, zProfundidad, 64, 1, true]} />
        </mesh>

        {/* BISEL FRONTAL ESCALONADO (Aro decorativo frontal de latón pulido) */}
        <group position={[0, 0, zProfundidad / 2]}>
          <mesh material={latonCampanaMaterial} castShadow>
            <torusGeometry args={[rTambor, 0.024, 24, 64]} />
          </mesh>
          <mesh position={[0, 0, 0.008]} material={latonMaterial}>
            <torusGeometry args={[rTambor - 0.016, 0.014, 20, 64]} />
          </mesh>
        </group>

        {/* BISEL TRASERO (Aro de cierre de la tapa trasera) */}
        <group position={[0, 0, -zProfundidad / 2]}>
          <mesh material={latonMaterial} castShadow>
            <torusGeometry args={[rTambor + 0.01, 0.02, 20, 64]} />
          </mesh>
        </group>

        {/* ESFERA DEL RELOJ (Dial crema con números legibles y gráficos en alta definición) */}
        <mesh position={[0, 0, zProfundidad / 2 - 0.002]} material={esferaMaterial} receiveShadow>
          <circleGeometry args={[rTambor - 0.008, 64]} />
        </mesh>

        {/* MARCAS HORARIAS EN RELIEVE (12 marcadores que resaltan volumétricamente) */}
        {Array.from({ length: 12 }).map((_, i) => {
          const h = i + 1;
          const ang = (h * Math.PI) / 6;
          const rTick = rTambor * 0.77;
          const esCardinal = h % 3 === 0;
          return (
            <group
              key={`tick-${h}`}
              position={[Math.sin(ang) * rTick, Math.cos(ang) * rTick, zProfundidad / 2 + 0.001]}
              rotation={[0, 0, -ang]}
            >
              <mesh material={agujaNegraMaterial} castShadow>
                <boxGeometry args={[esCardinal ? 0.018 : 0.01, esCardinal ? 0.048 : 0.034, 0.004]} />
              </mesh>
            </group>
          );
        })}

        {/* AGUJAS DEL RELOJ */}
        <group position={[0, 0, zProfundidad / 2 + 0.003]}>
          {/* Eje central de latón (perno central) */}
          <mesh position={[0, 0, 0.014]} material={latonCampanaMaterial}>
            <cylinderGeometry args={[0.022, 0.022, 0.03, 24]} />
          </mesh>
          <mesh position={[0, 0, 0.028]} material={latonCampanaMaterial}>
            <sphereGeometry args={[0.02, 20, 16]} />
          </mesh>

          {/* AGUJA DE HORAS (Más corta y ancha, terminación en flecha / pera clásica) */}
          <group rotation={[0, 0, anguloHora]} position={[0, 0, 0.006]}>
            {/* Tallo */}
            <mesh position={[0, 0.09, 0]} material={agujaNegraMaterial} castShadow>
              <boxGeometry args={[0.022, 0.18, 0.004]} />
            </mesh>
            {/* Ojo decorativo estilo Breguet / Vintage */}
            <mesh position={[0, 0.19, 0]} material={agujaNegraMaterial} castShadow>
              <torusGeometry args={[0.032, 0.008, 16, 24]} />
            </mesh>
            {/* Punta de flecha */}
            <mesh position={[0, 0.23, 0]} rotation={[0, 0, Math.PI / 4]} material={agujaNegraMaterial} castShadow>
              <boxGeometry args={[0.028, 0.028, 0.004]} />
            </mesh>
            {/* Contrapeso trasero */}
            <mesh position={[0, -0.04, 0]} material={agujaNegraMaterial}>
              <boxGeometry args={[0.018, 0.06, 0.004]} />
            </mesh>
          </group>

          {/* AGUJA DE MINUTOS (Más larga y esbelta con punta fina) */}
          <group rotation={[0, 0, anguloMin]} position={[0, 0, 0.01]}>
            {/* Tallo esbelto */}
            <mesh position={[0, 0.14, 0]} material={agujaNegraMaterial} castShadow>
              <boxGeometry args={[0.016, 0.28, 0.004]} />
            </mesh>
            {/* Detalle romboidal elegante */}
            <mesh position={[0, 0.28, 0]} rotation={[0, 0, Math.PI / 4]} material={agujaNegraMaterial} castShadow>
              <boxGeometry args={[0.025, 0.025, 0.004]} />
            </mesh>
            {/* Punta extendida */}
            <mesh position={[0, 0.32, 0]} material={agujaNegraMaterial} castShadow>
              <coneGeometry args={[0.009, 0.07, 16]} />
            </mesh>
            {/* Contrapeso circular posterior */}
            <mesh position={[0, -0.06, 0]} material={agujaNegraMaterial}>
              <cylinderGeometry args={[0.018, 0.018, 0.004, 20]} />
            </mesh>
          </group>

          {/* AGUJA DE SEGUNDOS (Fina aguja roja mecánica en constante movimiento) */}
          <group rotation={[0, 0, anguloSeg]} position={[0, 0, 0.016]}>
            {/* Aguja roja esbelta */}
            <mesh position={[0, 0.16, 0]} material={agujaRojaMaterial}>
              <boxGeometry args={[0.004, 0.34, 0.003]} />
            </mesh>
            {/* Punta en flecha roja */}
            <mesh position={[0, 0.34, 0]} material={agujaRojaMaterial}>
              <coneGeometry args={[0.008, 0.04, 12]} />
            </mesh>
            {/* Contrapeso posterior redondo */}
            <mesh position={[0, -0.07, 0]} material={agujaRojaMaterial}>
              <cylinderGeometry args={[0.014, 0.014, 0.004, 16]} />
            </mesh>
          </group>
        </group>

        {/* DOS CAMPANAS METÁLICAS SUPERIORES (Twin bells) */}
        {/* Campana Izquierda (a ~ 50 grados) */}
        <group position={[-0.34, 0.37, 0]} rotation={[0, 0, -0.75]}>
          {/* Poste de soporte de latón */}
          <mesh position={[0, -0.07, 0]} material={latonMaterial} castShadow>
            <cylinderGeometry args={[0.022, 0.026, 0.14, 16]} />
          </mesh>
          {/* Copa de la campana (semiesfera abombada de latón pulido resonante) */}
          <mesh position={[0, 0.04, 0]} rotation={[Math.PI, 0, 0]} material={latonCampanaMaterial} castShadow receiveShadow>
            <sphereGeometry args={[0.18, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
          </mesh>
          {/* Labio / borde exterior grueso de la campana */}
          <mesh position={[0, -0.01, 0]} rotation={[Math.PI / 2, 0, 0]} material={latonCampanaMaterial}>
            <torusGeometry args={[0.178, 0.014, 16, 36]} />
          </mesh>
          {/* Remate / tuerca ornamental superior */}
          <mesh position={[0, 0.08, 0]} material={latonCampanaMaterial} castShadow>
            <cylinderGeometry args={[0.026, 0.03, 0.03, 6]} />
          </mesh>
          <mesh position={[0, 0.105, 0]} material={latonCampanaMaterial}>
            <sphereGeometry args={[0.022, 16, 16]} />
          </mesh>
        </group>

        {/* Campana Derecha (a ~ -50 grados) */}
        <group position={[0.34, 0.37, 0]} rotation={[0, 0, 0.75]}>
          {/* Poste de soporte de latón */}
          <mesh position={[0, -0.07, 0]} material={latonMaterial} castShadow>
            <cylinderGeometry args={[0.022, 0.026, 0.14, 16]} />
          </mesh>
          {/* Copa de la campana */}
          <mesh position={[0, 0.04, 0]} rotation={[Math.PI, 0, 0]} material={latonCampanaMaterial} castShadow receiveShadow>
            <sphereGeometry args={[0.18, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
          </mesh>
          {/* Labio exterior grueso */}
          <mesh position={[0, -0.01, 0]} rotation={[Math.PI / 2, 0, 0]} material={latonCampanaMaterial}>
            <torusGeometry args={[0.178, 0.014, 16, 36]} />
          </mesh>
          {/* Remate ornamental superior */}
          <mesh position={[0, 0.08, 0]} material={latonCampanaMaterial} castShadow>
            <cylinderGeometry args={[0.026, 0.03, 0.03, 6]} />
          </mesh>
          <mesh position={[0, 0.105, 0]} material={latonCampanaMaterial}>
            <sphereGeometry args={[0.022, 16, 16]} />
          </mesh>
        </group>

        {/* MARTILLO CENTRAL PERCUTOR (Situado entre las dos campanas) */}
        <group position={[0, 0.44, 0]} rotation={[0, 0, anguloMartillo]}>
          {/* Base del pivote en el tambor */}
          <mesh position={[0, 0.02, 0]} material={latonOscuroMaterial}>
            <cylinderGeometry args={[0.018, 0.024, 0.04, 16]} />
          </mesh>
          {/* Brazo oscilante de acero / latón */}
          <mesh position={[0, 0.1, 0]} material={latonMaterial} castShadow>
            <cylinderGeometry args={[0.009, 0.009, 0.14, 12]} />
          </mesh>
          {/* Cabeza del martillo (golpea alternadamente la campana izq y der) */}
          <mesh position={[0, 0.17, 0]} rotation={[0, 0, Math.PI / 2]} material={latonCampanaMaterial} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 0.07, 20]} />
          </mesh>
          <mesh position={[-0.035, 0.17, 0]} material={latonCampanaMaterial}>
            <sphereGeometry args={[0.024, 16, 16]} />
          </mesh>
          <mesh position={[0.035, 0.17, 0]} material={latonCampanaMaterial}>
            <sphereGeometry args={[0.024, 16, 16]} />
          </mesh>
        </group>

        {/* ASA SUPERIOR EN ARCO (Para transportar el despertador mecánico) */}
        <group position={[0, 0.52, 0]}>
          {/* Soportes de anclaje izquierdo y derecho */}
          <mesh position={[-0.14, -0.06, 0]} material={latonCampanaMaterial} castShadow>
            <cylinderGeometry args={[0.02, 0.024, 0.05, 16]} />
          </mesh>
          <mesh position={[0.14, -0.06, 0]} material={latonCampanaMaterial} castShadow>
            <cylinderGeometry args={[0.02, 0.024, 0.05, 16]} />
          </mesh>
          {/* Arco de latón curvado */}
          <mesh material={latonCampanaMaterial} castShadow>
            <torusGeometry args={[0.14, 0.016, 20, 48, Math.PI]} />
          </mesh>
        </group>

        {/* TAPA TRASERA Y MECANISMOS DE CUERDA (Detalles mecánicos reconocibles) */}
        <group position={[0, 0, -zProfundidad / 2]}>
          {/* Placa metálica posterior abombada */}
          <mesh rotation={[Math.PI / 2, 0, 0]} material={latonOscuroMaterial}>
            <cylinderGeometry args={[rTambor - 0.01, rTambor - 0.01, 0.02, 48]} />
          </mesh>

          {/* Ranuras acústicas de resonancia trasera (perforaciones) */}
          {[-0.2, 0, 0.2].map((x, i) => (
            <mesh key={`ranura-${i}`} position={[x, -0.15, -0.012]} material={agujaNegraMaterial}>
              <boxGeometry args={[0.08, 0.012, 0.005]} />
            </mesh>
          ))}

          {/* LLAVE DE CUERDA DE MARCHA (Izquierda, llave de mariposa clásica con dos aletas) */}
          <group position={[-0.16, 0.06, -0.02]}>
            {/* Eje de la llave */}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={latonMaterial}>
              <cylinderGeometry args={[0.014, 0.014, 0.04, 16]} />
            </mesh>
            {/* Aleta mariposa izquierda */}
            <mesh position={[-0.04, 0, -0.02]} rotation={[0, 0, 0.2]} material={latonMaterial} castShadow>
              <boxGeometry args={[0.06, 0.034, 0.008]} />
            </mesh>
            {/* Aleta mariposa derecha */}
            <mesh position={[0.04, 0, -0.02]} rotation={[0, 0, -0.2]} material={latonMaterial} castShadow>
              <boxGeometry args={[0.06, 0.034, 0.008]} />
            </mesh>
          </group>

          {/* LLAVE DE CUERDA DE ALARMA (Derecha, llave de mariposa) */}
          <group position={[0.16, 0.06, -0.02]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={latonMaterial}>
              <cylinderGeometry args={[0.014, 0.014, 0.04, 16]} />
            </mesh>
            <mesh position={[-0.04, 0, -0.02]} rotation={[0, 0, -0.2]} material={latonMaterial} castShadow>
              <boxGeometry args={[0.06, 0.034, 0.008]} />
            </mesh>
            <mesh position={[0.04, 0, -0.02]} rotation={[0, 0, 0.2]} material={latonMaterial} castShadow>
              <boxGeometry args={[0.06, 0.034, 0.008]} />
            </mesh>
          </group>

          {/* PERILLA DE PUESTA EN HORA (Perilla cilíndrica moleteada al centro) */}
          <group position={[0, -0.05, -0.025]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={latonMaterial}>
              <cylinderGeometry args={[0.026, 0.026, 0.035, 24]} />
            </mesh>
            {/* Ranura moleteada */}
            <mesh position={[0, 0, -0.018]} material={latonOscuroMaterial}>
              <cylinderGeometry args={[0.02, 0.02, 0.008, 16]} />
            </mesh>
          </group>

          {/* PALANCA DE ACTIVACIÓN / PARO DE ALARMA */}
          <group position={[0, 0.22, -0.02]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={latonMaterial}>
              <cylinderGeometry args={[0.012, 0.012, 0.03, 12]} />
            </mesh>
            <mesh position={[0, 0.025, -0.015]} material={agujaRojaMaterial}>
              <boxGeometry args={[0.014, 0.035, 0.008]} />
            </mesh>
          </group>
        </group>
      </group>

      {/* PATAS DE APOYO (Trípode que descansa firmemente en y = 0 en el origen) */}
      {/* Pata delantera izquierda (orientada hacia adelante y hacia la izquierda) */}
      <group position={[-0.26, 0.35, 0.04]} rotation={[0.26, 0, -0.38]}>
        <mesh position={[0, -0.16, 0]} material={latonCampanaMaterial} castShadow>
          <cylinderGeometry args={[0.032, 0.018, 0.34, 20]} />
        </mesh>
        {/* Base redondeada torneada de latón */}
        <mesh position={[0, -0.34, 0]} material={latonCampanaMaterial} castShadow>
          <sphereGeometry args={[0.028, 20, 16]} />
        </mesh>
      </group>

      {/* Pata delantera derecha (orientada hacia adelante y hacia la derecha) */}
      <group position={[0.26, 0.35, 0.04]} rotation={[0.26, 0, 0.38]}>
        <mesh position={[0, -0.16, 0]} material={latonCampanaMaterial} castShadow>
          <cylinderGeometry args={[0.032, 0.018, 0.34, 20]} />
        </mesh>
        <mesh position={[0, -0.34, 0]} material={latonCampanaMaterial} castShadow>
          <sphereGeometry args={[0.028, 20, 16]} />
        </mesh>
      </group>

      {/* Pata trasera de soporte (Puntal de inclinación hacia atrás) */}
      <group position={[0, 0.36, -0.12]} rotation={[-0.45, 0, 0]}>
        <mesh position={[0, -0.18, 0]} material={latonMaterial} castShadow>
          <cylinderGeometry args={[0.028, 0.016, 0.38, 20]} />
        </mesh>
        <mesh position={[0, -0.38, 0]} material={latonMaterial} castShadow>
          <sphereGeometry args={[0.024, 18, 16]} />
        </mesh>
      </group>
    </group>
  );
};

export const Muestra: React.FC = () => <RelojDespertador cuadro={12} />;
