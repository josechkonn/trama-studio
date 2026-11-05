import React from 'react';
// The production author replaces this file with the episode's actual geometry.
// An incomplete 3D scene must fail instead of publishing a generic replacement.
export const SceneObjects = ({scene}: any) => {
 throw new Error(`Falta construir el escenario 3D de «${scene.title}». Vuelve a preparar la composición.`);
 return <group/>;
};
