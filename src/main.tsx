import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import './index.css'
import { esModoGrabacion, soloLectura } from './modoGrabacion'

// Recording mode: the page the director films only reads; no save or action reaches the server.
if (esModoGrabacion()) window.fetch = soloLectura(window.fetch.bind(window))

// Un error al dibujar no deja la ventana en negro: se muestra y se puede recargar sin perder los proyectos (están en disco).
class Protector extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: React.ErrorInfo) { console.error('[TRAMA] Error en la interfaz:', error, info.componentStack) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, color: '#e8e8ea', fontFamily: 'system-ui', padding: 32, textAlign: 'center' }}>
        <strong style={{ fontSize: 18 }}>La interfaz tuvo un error</strong>
        <code style={{ fontSize: 12, opacity: 0.7, maxWidth: 640, whiteSpace: 'pre-wrap' }}>{this.state.error.message}</code>
        <button onClick={() => location.reload()} style={{ padding: '8px 18px', borderRadius: 8, border: 0, background: '#e8e8ea', color: '#101012', fontWeight: 600, cursor: 'pointer' }}>Recargar</button>
      </div>
    )
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Protector><App /></Protector>
  </React.StrictMode>,
)
