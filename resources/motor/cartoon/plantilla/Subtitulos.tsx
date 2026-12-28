// TRAMA: subtítulos opcionales, encima del corto ya pintado (no pasan por la lente ni el color). La palabra que suena
// se tiñe y crece un poco; el contorno es la tinta del estilo. datos/subtitulos.json lo escribe el motor.
import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import config from "./datos/subtitulos.json";
import { DURACION_VOZ, HORIZONTAL, PALABRAS } from "./palabras";
import { rotulos, visible } from "./rotulos";

const C = config as { activo: boolean; color: string; destacado: string; posicion: "abajo" | "centro" | "arriba"; tamano: "pequeno" | "normal" | "grande" };
const TINTA = "#241726"; // la INK de toon.ts
const FUENTE = "TramaSubtitulos";

const Rotulos: React.FC = () => {
  const { fps, width, height } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const [handle] = useState(() => delayRender("fuente de los subtítulos"));
  useEffect(() => {
    const f = new FontFace(FUENTE, `url(${staticFile("fuentes/Poppins-ExtraBold.ttf")})`);
    f.load().then((x) => { (document.fonts as unknown as Set<FontFace>).add(x); }).catch(() => {}).finally(() => continueRender(handle));
  }, [handle]);
  const lista = useMemo(() => rotulos(PALABRAS, HORIZONTAL, DURACION_VOZ), []);
  const r = lista.find((x) => t >= x.desde && t < x.hasta);
  if (!r) return null;
  const tam = Math.min(width, height) * 0.068 * { pequeno: 0.8, normal: 1, grande: 1.25 }[C.tamano];
  const entra = Math.min(1, (t - r.desde) / 0.1);
  // vertical: por encima de los botones y la descripción de TikTok/Reels
  const y = C.posicion === "centro" ? 0.5 : C.posicion === "arriba" ? (HORIZONTAL ? 0.13 : 0.17) : HORIZONTAL ? 0.87 : 0.775;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: "8%", right: "8%", top: `${y * 100}%`, transform: `translateY(-50%) scale(${0.94 + 0.06 * entra})`, textAlign: "center",
        fontFamily: `${FUENTE}, "Arial Black", Arial, sans-serif`, fontWeight: 800, fontSize: tam, lineHeight: 1.16, color: C.color,
        WebkitTextStroke: `${tam * 0.2}px ${TINTA}`, paintOrder: "stroke fill", strokeLinejoin: "round", wordSpacing: "0.12em" }}>
        {r.palabras.map((p, i) => {
          const suena = t >= p.s && t < (r.palabras[i + 1]?.s ?? r.hasta);
          return <React.Fragment key={i}>{i ? " " : ""}<span style={{ display: "inline-block", color: suena ? C.destacado : C.color, transform: suena ? "scale(1.06)" : undefined }}>{visible(p.w)}</span></React.Fragment>;
        })}
      </div>
    </AbsoluteFill>
  );
};

export const Subtitulos: React.FC = () => (C.activo ? <Rotulos /> : null);
