// Written by TRAMA: draws the episode from src/plan-explicativo.json. Change the plan, not this file.
import React from 'react';
import plan from './plan-explicativo.json';
import {EscenaDelPlan} from './explicativo/escena';

export const SceneObjects = ({scene, frame, fps}: any) => {
 const suya = (plan as any).escenas.find((e: any) => e.id === scene.id);
 if (!suya) throw new Error(`Falta «${scene.title}» en el plan del explicativo. Vuelve a preparar la composición.`);
 return <EscenaDelPlan plan={suya} escena={scene} seg={frame / fps}/>;
};
