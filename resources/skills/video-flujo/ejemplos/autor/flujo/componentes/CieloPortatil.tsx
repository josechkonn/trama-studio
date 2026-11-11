// Escena de autor: un portátil 3D de verdad (three.js) que llega girando sobre un cielo real, abre la tapa en la
// palabra y en su pantalla se escribe el pedido. Momento héroe 3D: la cámara hace dolly y órbita corta.
import React, { useMemo } from 'react'
import { Img, staticFile } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x))
const inOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

/** La pantalla del portátil: una interfaz dibujada en un canvas, con el texto escribiéndose según el tiempo. */
function usePantalla(texto: string, escrito: number, acento: string) {
  const { canvas, tex } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1280; canvas.height = 800
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    return { canvas, tex }
  }, [])
  const g = canvas.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 800)
  grad.addColorStop(0, '#f7f9fc'); grad.addColorStop(1, '#e9eef6')
  g.fillStyle = grad; g.fillRect(0, 0, 1280, 800)
  g.fillStyle = '#ffffff'; g.strokeStyle = '#d8dee8'; g.lineWidth = 3
  g.beginPath(); g.roundRect(170, 300, 940, 210, 34); g.fill(); g.stroke()
  g.font = '500 44px "Inter Tight", Inter, sans-serif'; g.fillStyle = '#1b1f27'
  const visible = texto.slice(0, Math.round(texto.length * escrito))
  g.fillText(visible, 220, 385)
  if (escrito > 0 && escrito < 1) g.fillRect(220 + g.measureText(visible).width + 6, 348, 4, 48)
  g.fillStyle = acento; g.beginPath(); g.arc(1040, 460, 30, 0, Math.PI * 2); g.fill()
  g.fillStyle = '#9aa3b2'; g.font = '500 30px Inter, sans-serif'; g.fillText('Opus 5.5', 210, 470)
  tex.needsUpdate = true
  return tex
}

function Camara({ p, orbita, vertical }: { p: number; orbita: number; vertical: boolean }) {
  const { camera } = useThree()
  // En vertical el portátil tiene que caber de ancho: la cámara se aleja más.
  const r = (vertical ? 17 : 10) - (vertical ? 3.5 : 3) * p
  camera.position.set(Math.sin(orbita) * r, 3.2 + 1.2 * (1 - p), Math.cos(orbita) * r)
  camera.lookAt(0, 0.6, 0)
  return null
}

function Portatil({ abierta, pantalla, giro, sube }: { abierta: number; pantalla: THREE.Texture; giro: number; sube: number }) {
  const aluminio = { color: '#c9ced6', metalness: 0.75, roughness: 0.28 }
  return (
    <group position={[0, -1.2 + sube, 0]} rotation={[0, giro, 0]}>
      <mesh position={[0, 0.06, 0]}><boxGeometry args={[4.6, 0.12, 3.1]} /><meshStandardMaterial {...aluminio} /></mesh>
      <mesh position={[0, 0.125, 0.35]}><boxGeometry args={[3.9, 0.01, 1.5]} /><meshStandardMaterial color="#2a2d33" roughness={0.6} /></mesh>
      <mesh position={[0, 0.125, 1.15]}><boxGeometry args={[1.5, 0.01, 0.6]} /><meshStandardMaterial color="#b9bfc8" metalness={0.6} roughness={0.35} /></mesh>
      {/* La tapa gira desde la bisagra trasera */}
      <group position={[0, 0.12, -1.55]} rotation={[-Math.PI / 2 + abierta * (Math.PI / 2 + 0.28), 0, 0]}>
        <mesh position={[0, 1.5, -0.03]}><boxGeometry args={[4.6, 3.0, 0.08]} /><meshStandardMaterial {...aluminio} /></mesh>
        <mesh position={[0, 1.5, 0.015]}><planeGeometry args={[4.3, 2.72]} /><meshBasicMaterial color="#0d0f13" /></mesh>
        <mesh position={[0, 1.5, 0.02]}><planeGeometry args={[4.1, 2.56]} /><meshBasicMaterial map={pantalla} toneMapped={false} /></mesh>
      </group>
    </group>
  )
}

export default function CieloPortatil({ t, inicio, fin, momentos, ancho, alto, paleta, fuenteTitulos, cielo = 'recursos/fotos/blue-sky-cumulus-clouds-1.jpg', pedido = 'Hazme un video cinematográfico' }: any) {
  const llega = outExpo(clamp((t - inicio) / 1.4))
  const abre = inOutCubic(clamp((t - (momentos.abre ?? inicio + 0.8)) / 0.9))
  const escrito = clamp((t - (momentos.escribe ?? inicio + 1.6)) / 1.6)
  const pantalla = usePantalla(pedido, escrito, paleta.acento)
  const dolly = inOutCubic(clamp((t - inicio) / Math.max(1, fin - inicio)))
  const deriva = (t - inicio) * 0.012
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#5b8fd1' }}>
      {/* El cielo real, con paralaje lento contrario a la órbita: profundidad */}
      <Img src={staticFile(cielo)} style={{ position: 'absolute', height: '112%', left: '50%', top: '-6%', transform: `translateX(-50%) translateX(${-120 * dolly}px) scale(${1.08 + deriva})`, filter: 'saturate(1.15) contrast(1.05)' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 70%, rgba(255,255,255,0.0) 30%, rgba(20,40,80,0.35) 100%)' }} />
      <ThreeCanvas width={ancho} height={alto} linear={false} style={{ position: 'absolute', inset: 0 }} gl={{ antialias: true, alpha: true }} camera={{ fov: 32 }}>
        <Camara p={dolly} orbita={-0.5 + 0.4 * dolly} vertical={alto > ancho} />
        <hemisphereLight args={['#dfeaff', '#6d7c94', 1.1]} />
        <directionalLight position={[4, 8, 6]} intensity={2.2} />
        <directionalLight position={[-6, 3, -4]} intensity={0.8} color="#bcd4ff" />
        <Portatil abierta={abre} pantalla={pantalla} giro={(1 - llega) * -1.4} sube={(1 - llega) * -3} />
      </ThreeCanvas>
      {/* Sombra de contacto suave bajo el portátil */}
      <div style={{ position: 'absolute', left: '50%', top: alto * 0.6, width: ancho * 0.75, height: 90, transform: 'translateX(-50%)', background: 'radial-gradient(ellipse, rgba(10,25,60,0.35), transparent 70%)', opacity: llega, filter: 'blur(8px)' }} />
    </div>
  )
}
