// Escena de autor: una palabra en 3D extruido (three.js + kit de autor) que llega girando con la cámara empujando,
// estalla en chispas en su momento y queda con grano de película.
import React from 'react'
import { ThreeCanvas } from '@remotion/three'
import { useThree } from '@react-three/fiber'
import { Grano, Particulas, Texto3D, inOutCubic, outExpo, tramo } from '../kit/autor'

function Camara({ p }: { p: number }) {
  const { camera } = useThree()
  camera.position.set(Math.sin(-0.4 + 0.5 * p) * (9 - 2 * p), 0.6, Math.cos(-0.4 + 0.5 * p) * (9 - 2 * p))
  camera.lookAt(0, 0, 0)
  return null
}

export default function Texto3DChispas({ t, inicio, fin, momentos, ancho, alto, paleta, palabra = 'CREA', fuente3d = 'recursos/fuentes/anton-400.ttf' }: any) {
  const llega = outExpo(tramo(t, inicio, 1.0))
  const empuje = inOutCubic(tramo(t, inicio, fin - inicio))
  const golpe = momentos.golpe ?? inicio + 0.9
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 45%, #2a1a4a, #07060c 70%)' }}>
      <ThreeCanvas width={ancho} height={alto} camera={{ fov: 35 }} gl={{ antialias: true }} style={{ position: 'absolute', inset: 0 }}>
        <Camara p={empuje} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[3, 4, 6]} intensity={2.6} />
        <pointLight position={[-4, -1, 3]} intensity={60} color={paleta.acento} />
        <Texto3D src={fuente3d} texto={palabra} tam={alto > ancho ? 0.85 : 1.6} fondo={0.45} color="#f4f1ff" lados={paleta.acento} metal={0.55} rugoso={0.25}
          rotation={[0, (1 - llega) * -2.4, (1 - llega) * 0.4]} position={[0, (1 - llega) * -3, 0]} scale={0.6 + 0.4 * llega} />
      </ThreeCanvas>
      <Particulas t={t} ancho={ancho} alto={alto} tipo="explosion" desde={golpe} n={90} semilla="chispas" colores={['#ffffff', paleta.acento, '#ffd36b']} tam={[4, 12]} />
      <Particulas t={t} ancho={ancho} alto={alto} tipo="polvo" n={60} semilla="polvo" colores={[paleta.acento]} tam={[2, 5]} />
      <Grano ancho={ancho} alto={alto} fuerza={0.1} />
    </div>
  )
}
