// TRAMA: entrada de Remotion del corto (composición CartoonShort). El tamaño sale del formato que eligió el usuario.
import React from "react";
import { Composition, registerRoot } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./Bridge";
import { HORIZONTAL } from "./palabras";

const Root: React.FC = () => (
  <Composition id="CartoonShort" component={BridgeShort} durationInFrames={BRIDGE_FRAMES} fps={30}
    width={HORIZONTAL ? 1920 : 1080} height={HORIZONTAL ? 1080 : 1920} />
);
registerRoot(Root);
