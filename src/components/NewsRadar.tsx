import React, { useState } from 'react';
import { 
  Radar, 
  Search, 
  Flame, 
  ExternalLink, 
  ArrowRight, 
  Sparkles, 
  RefreshCw,
  Clock,
  Tv
} from 'lucide-react';
import { NewsRadarItem } from '../types';

interface NewsRadarProps {
  darkMode: boolean;
  onSelectTopic: (topic: string, source: string) => void;
}

export const NewsRadar: React.FC<NewsRadarProps> = ({ darkMode, onSelectTopic }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const radarNews: NewsRadarItem[] = [
    {
      id: 'news_01',
      fuente: 'X / Twitter',
      cuenta: '@sama (Sam Altman)',
      titulo: 'OpenAI anuncia los nuevos parámetros de razonamiento extendido en modelos o3 y respuestas multimodales',
      resumen: 'Publicación técnica sobre escalado de test-time compute y optimización de latencia para generación de código y video.',
      fecha: 'Hace 24 minutos',
      relevancia: 98,
      url: 'https://x.com/sama/status/123456789'
    },
    {
      id: 'news_02',
      fuente: 'Anthropic',
      cuenta: '@AnthropicAI',
      titulo: 'Claude 3.7 Sonnet con Adaptive Thinking integrado alcanza nuevos benchmarks de programación autónoma',
      resumen: 'El nuevo modelo introduce pensamiento adaptativo híbrido capaz de regular los tokens de razonamiento según la complejidad de la tarea.',
      fecha: 'Hace 1 hora',
      relevancia: 95,
      url: 'https://anthropic.com/news'
    },
    {
      id: 'news_03',
      fuente: 'Google AI',
      cuenta: '@GoogleDeepMind',
      titulo: 'Gemini 3.8 Flash TTS se abre a más de 2.000 voces con control de prosodia y risas sintéticas',
      resumen: 'Actualización en MakerSuiteService con soporte de entonaciones emocionales y exportación a 48 kHz estéreo.',
      fecha: 'Hace 3 horas',
      relevancia: 92,
      url: 'https://deepmind.google/news'
    },
    {
      id: 'news_04',
      fuente: 'Hacker News',
      cuenta: 'ycombinator.com',
      titulo: 'Why WebCodecs and GPU Canvas are replacing CPU-based x264 rendering in modern web video',
      resumen: 'Discusión sobre el salto de rendimiento en navegadores modernos y la reducción del 60% en consumo de memoria RAM.',
      fecha: 'Hace 5 horas',
      relevancia: 88,
      url: 'https://news.ycombinator.com'
    }
  ];

  const filtered = radarNews.filter(n => 
    n.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
    n.cuenta.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 800);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-8 select-none">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Encabezado */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white flex items-center space-x-2">
              <Radar className="w-5 h-5 text-amber-400" />
              <span>Radar de Noticias & Tendencias · SQLite FTS5</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Escaneo periódico en modo WAL de cuentas de X, Hacker News y feeds de laboratorios
            </p>
          </div>

          <button
            onClick={handleRefresh}
            className={`px-3 py-1.5 rounded-xl border flex items-center space-x-1.5 text-xs font-semibold transition-all ${
              darkMode 
                ? 'bg-dark-card border-dark-border text-slate-300 hover:bg-slate-800' 
                : 'bg-light-card border-light-border text-slate-700 hover:bg-slate-200'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-focal-500' : ''}`} />
            <span>Actualizar Radar</span>
          </button>
        </div>

        {/* Buscador de Noticias */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-4 top-3.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar noticias por palabra clave, laboratorio o cuenta (@sama, Anthropic, Gemini)..."
            className={`w-full pl-11 pr-4 py-3 rounded-xl text-xs border outline-none font-medium ${
              darkMode 
                ? 'bg-dark-card border-dark-border text-white placeholder-slate-500 focus:border-amber-400' 
                : 'bg-white border-light-border text-slate-900 placeholder-slate-400 focus:border-amber-500'
            }`}
          />
        </div>

        {/* Lista de Noticias Filtradas */}
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`p-5 rounded-2xl border transition-all duration-150 flex flex-col justify-between ${
                darkMode 
                  ? 'bg-dark-card/60 border-dark-border hover:border-slate-700' 
                  : 'bg-white border-light-border hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1.5 pr-4">
                  <div className="flex items-center space-x-2 text-xs">
                    <span className="font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[10px]">
                      {item.fuente}
                    </span>
                    <span className="font-medium text-slate-400">{item.cuenta}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-[11px] text-slate-400 flex items-center space-x-1">
                      <Clock className="w-3 h-3" />
                      <span>{item.fecha}</span>
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-white leading-snug">
                    {item.titulo}
                  </h3>

                  <p className="text-xs text-slate-400 leading-relaxed">
                    {item.resumen}
                  </p>
                </div>

                <div className="text-right flex flex-col items-end flex-shrink-0">
                  <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded-md border border-emerald-500/20">
                    {item.relevancia}% Viral
                  </span>
                </div>
              </div>

              {/* Botón de Acción 1-Click: Generar Video de esta Noticia */}
              <div className="mt-4 pt-3 border-t border-inherit flex items-center justify-between">
                <a 
                  href={item.url} 
                  target="_blank" 
                  rel="noreferrer" 
                  className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center space-x-1"
                >
                  <span>Ver Fuente Original</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <button
                  onClick={() => onSelectTopic(item.titulo, item.fuente)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:brightness-110 text-slate-950 text-xs font-bold shadow-sm flex items-center space-x-1.5 active:scale-95 transition-transform"
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>Crear Video de esta Noticia</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
