import React, { useState } from 'react';
import { TitleBar } from './components/TitleBar';
import { NavigationRail, TabId } from './components/NavigationRail';
import { StudioDirector } from './components/StudioDirector';
import { LiveMonitor } from './components/LiveMonitor';
import { VoiceStudio } from './components/VoiceStudio';
import { NewsRadar } from './components/NewsRadar';
import { CoreSettings } from './components/CoreSettings';
import { VideoProject, ChatMessage } from './types';

export const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('director');
  const [isGenerating, setIsGenerating] = useState(false);

  // Proyecto Activo Inicial
  const [project, setProject] = useState<VideoProject>({
    id: 'proj_01',
    titulo: 'El Salto de la IA Agéntica en 2026',
    estilo: 'explicativo-3d',
    formato: 'horizontal',
    duracionSegundos: 147,
    palabras: 333,
    etapaActual: 'sonido',
    vozSeleccionada: 'Fola',
    etapas: [
      { id: 'etapa_1', nombre: '1. Fuentes', fase: 'idea', completada: true, tiempo: '10:14 AM' },
      { id: 'etapa_2', nombre: '2. Guion', fase: 'guion', completada: true, tiempo: '10:15 AM' },
      { id: 'etapa_3', nombre: '3. Voz TTS', fase: 'sonido', completada: true, tiempo: '10:16 AM' },
      { id: 'etapa_4', nombre: '4. Escenas 3D', fase: 'video', completada: false },
      { id: 'etapa_5', nombre: '5. Revisión', fase: 'video', completada: false },
      { id: 'etapa_6', nombre: '6. Entrega', fase: 'entrega', completada: false },
    ]
  });

  // Historial de Conversación de Dirección con Pensamiento Extendido
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg_1',
      sender: 'user',
      timestamp: '10:14:02',
      text: 'Quiero hacer un video explicativo sobre cómo funcionan los modelos agénticos en 2026 y por qué la memoria en bucle lo cambia todo.'
    },
    {
      id: 'msg_2',
      sender: 'agent',
      timestamp: '10:14:15',
      thinking: `Análisis de dirección audiovisual:
1. El usuario solicitó el formato explicativo 3D. Aplicaré las 11 Reglas de la Imagen:
   - Un solo mundo 3D continuo sin cortes de cámara ni transiciones tipo diapositiva.
   - Protagonista único: el nodo de razonamiento central que cambia de estado (azul a ámbar cuando piensa, expande a red cuando actúa).
   - Prohibición total de emojis: utilizaremos glifos vectoriales de Phosphor Icons (Icono3D).
2. Ritmo de locución: ~224 palabras por minuto. Calculo 330 palabras para ~88 segundos de explicación densa y sin relleno.
3. El cierre debe cumplir con la marca del usuario. He configurado el llamado al canal al final.`,
      tools: [
        {
          id: 'tool_1',
          name: 'cifras.py',
          input: { texto: 'Pre-normalizando cifras fonéticas...' },
          output: '2026 -> dos mil veintiséis',
          status: 'completed'
        },
        {
          id: 'tool_2',
          name: 'mcp__voz__generar_voz',
          input: { voz: 'Fola', salida: 'fuentes/voz/ai-studio.wav' },
          output: 'WAV 24kHz generado exitosamente vía Google AI Studio CDP',
          status: 'completed'
        }
      ],
      text: `He preparado la estructura del video con el enfoque de **Un Solo Mundo 3D Continuo**. 

La cámara orbitará sobre el núcleo cognitivo de la IA mientras se explican las 3 etapas del bucle agéntico:
1. **Percepción & Escucha**: El nodo recibe datos de la red (captura real).
2. **Razonamiento Interno**: El protagonista se ilumina en cobalto y activa el engranaje.
3. **Acción en el Entorno**: La cámara se zambulle en la acción y ejecuta las herramientas.

He sintetizado la voz con **Fola** (Google AI Studio) a −16.0 LUFS. ¿Deseas revisar el guion o procedo a ensamblar las escenas de Three.js?`,
      opciones: ['Sí, genera las escenas 3D', 'Quiero ver el guion primero', 'Cambia la voz a Kore']
    }
  ]);

  const handleSendMessage = (text: string) => {
    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      text
    };

    setMessages(prev => [...prev, userMsg]);

    // Simulación de respuesta reactiva del Agente FOCAL con thinking
    setTimeout(() => {
      const agentMsg: ChatMessage = {
        id: `msg_${Date.now() + 1}`,
        sender: 'agent',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        thinking: `Petición recibida: "${text}".
- Verificando estado del proyecto.
- Ejecutando pipeline en Remotion WebCodecs GPU.
- Inspeccionando colisiones con huellas.py para garantizar que ningún plano sea idéntico a videos anteriores.`,
        tools: [
          {
            id: `tool_${Date.now()}`,
            name: 'render_web.mjs',
            input: { tramo: 300, scale: 1, bitrate: 20 },
            output: 'GPU WebCodecs codificando cuadros 1 a 600...',
            status: 'completed'
          }
        ],
        text: `Entendido. He actualizado el timeline y el renderizador está ensamblando las piezas en la GPU. Puedes ver el avance y mover la cámara en la pestaña **Monitor en Vivo**.`,
        opciones: ['Ir al Monitor en Vivo', 'Generar Portada (Frame 0)', 'Auditar con Hoja de Contactos']
      };
      setMessages(prev => [...prev, agentMsg]);
    }, 1200);
  };

  const handleTriggerRender = () => {
    setIsGenerating(true);
    setTimeout(() => {
      setIsGenerating(false);
      setProject(prev => ({
        ...prev,
        etapas: prev.etapas.map(e => ({ ...e, completada: true })),
        etapaActual: 'entrega'
      }));
      handleSendMessage('El renderizado acelerado por hardware ha finalizado exitosamente. MP4 masterizado listo con portada en fotograma 0.');
    }, 2800);
  };

  const handleSelectTopicFromRadar = (topic: string, source: string) => {
    setProject(prev => ({
      ...prev,
      titulo: topic,
      etapaActual: 'idea'
    }));
    setActiveTab('director');
    handleSendMessage(`He seleccionado este tema del Radar (${source}): "${topic}". Empieza a investigar y redacta el guion satírico al estilo El Diff.`);
  };

  return (
    <div className={`h-screen w-screen flex flex-col font-sans transition-colors duration-200 overflow-hidden ${
      darkMode ? 'bg-dark-base text-slate-100' : 'bg-light-base text-slate-800'
    }`}>
      {/* Title Bar macOS con Tráfico y Estado */}
      <TitleBar 
        darkMode={darkMode} 
        setDarkMode={setDarkMode} 
        activeProjectTitle={project.titulo}
      />

      {/* Cuerpo Principal de la Ventana: Navigation Rail + Contenido */}
      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Rail Bespoke (240px) */}
        <NavigationRail
          darkMode={darkMode}
          activeTab={activeTab}
          setActiveTab={(tab) => {
            if (tab === 'monitor' && messages.length > 0) {
              // Navegar al monitor
            }
            setActiveTab(tab);
          }}
          radarCount={4}
        />

        {/* Área Dinámica de Vistas */}
        <main className="flex-1 flex flex-col overflow-hidden bg-transparent relative">
          {activeTab === 'director' && (
            <StudioDirector
              darkMode={darkMode}
              project={project}
              setProject={setProject}
              messages={messages}
              onSendMessage={handleSendMessage}
              onTriggerRender={handleTriggerRender}
              isGenerating={isGenerating}
            />
          )}

          {activeTab === 'monitor' && (
            <LiveMonitor
              darkMode={darkMode}
              project={project}
              setProject={setProject}
            />
          )}

          {activeTab === 'voices' && (
            <VoiceStudio
              darkMode={darkMode}
              selectedVoice={project.vozSeleccionada}
              setSelectedVoice={(v) => setProject(prev => ({ ...prev, vozSeleccionada: v }))}
            />
          )}

          {activeTab === 'radar' && (
            <NewsRadar
              darkMode={darkMode}
              onSelectTopic={handleSelectTopicFromRadar}
            />
          )}

          {activeTab === 'core' && (
            <CoreSettings
              darkMode={darkMode}
            />
          )}
        </main>
      </div>
    </div>
  );
};
