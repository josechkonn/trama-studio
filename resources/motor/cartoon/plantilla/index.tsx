// TRAMA: entrada de Remotion del corto (composición CartoonShort). El tamaño sale del formato que eligió el usuario.
// El motor repone siempre este archivo y los subtítulos: no se cambian en cada video.
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./Bridge";
import { HORIZONTAL } from "./palabras";
import { Subtitulos } from "./Subtitulos";

const Corto: React.FC = () => (
  <AbsoluteFill>
    <BridgeShort />
    <Subtitulos />
  </AbsoluteFill>
);
const Root: React.FC = () => (
  <Composition id="CartoonShort" component={Corto} durationInFrames={BRIDGE_FRAMES} fps={30}
    width={HORIZONTAL ? 1920 : 1080} height={HORIZONTAL ? 1080 : 1920} />
);
registerRoot(Root);
