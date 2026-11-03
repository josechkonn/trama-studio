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
      titulo: 'OpenAI anuncia los nuevos parámetros de razonamiento extendido en modelos o3',
      resumen: 'Publicación técnica sobre escalado de test-time compute y optimización de latencia para generación de código y video.',
      fecha: 'Hace 24 minutos',
      relevancia: 98,
      url: 'https://x.com/sama'
    },
    {
      id: 'news_02',
      fuente: 'Anthropic',
      cuenta: '@AnthropicAI',
      titulo: 'Claude 3.7 Sonnet con Adaptive Thinking alcanza nuevos récords de programación',
      resumen: 'El nuevo modelo introduce pensamiento adaptativo híbrido capaz de regular los tokens de razonamiento según la complejidad.',
      fecha: 'Hace 1 hora',
      relevancia: 95,
      url: 'https://anthropic.com'
    },
    {
      id: 'news_03',
      fuente: 'Google AI',
      cuenta: '@GoogleDeepMind',
      titulo: 'Gemini 3.8 Flash TTS añade control de prosodia y risas sintéticas ultra-reales',
      resumen: 'Actualización en MakerSuiteService con soporte de entonaciones emocionales y exportación a 24 kHz mono.',
      fecha: 'Hace 3 horas',
      relevancia: 92,
      url: 'https://deepmind.google'
    },
    {
      id: 'news_04',
      fuente: 'Hacker News',
      cuenta: 'news.ycombinator.com',
      titulo: 'WebCodecs GPU Canvas reemplaza el renderizado CPU en suites de video modernas',
      resumen: 'Discusión sobre el salto de rendimiento en navegadores modernos y la reducción del 60% en consumo de memoria.',
      fecha: 'Hace 5 horas',
      relevancia: 88,
      url: 'https://news.ycombinator.com'
    }
  ];

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 800);
  };

  const filteredNews = radarNews.filter(n => 
    n.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
    n.cuenta.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-8 select-none">
      <div className="max-w-4xl mx-auto w-full space-y-6">
        {/* Encabezado */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight flex items-center space-x-2">
              <Radar className="w-5 h-5 text-amber-400" />
              <span>Radar de Noticias & Tendencias de IA</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Rastreo en tiempo real con motor de búsqueda semántica SQLite FTS5
            </p>
          </div>

          <button
            onClick={handleRefresh}
            className="px-3.5 py-1.5 rounded-xl border border-dark-border text-xs font-semibold flex items-center space-x-2 text-slate-300 hover:text-white hover:bg-slate-800 transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar Radar</span>
          </button>
        </div>

        {/* Buscador */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar por tema, autor o palabra clave..."
            className={`w-full pl-10 pr-4 py-2.5 rounded-xl text-xs outline-none border transition-all ${
              darkMode ? 'bg-dark-card/60 border-dark-border text-slate-100 focus:border-amber-400' : 'bg-white border-light-border text-slate-900 focus:border-amber-400'
            }`}
          />
        </div>

        {/* Lista de Noticias Bento */}
        <div className="space-y-3">
          {filteredNews.map((item) => (
            <div
              key={item.id}
              className={`p-5 rounded-2xl border transition-all ${
                darkMode ? 'bg-dark-card/60 border-dark-border hover:border-slate-700' : 'bg-white border-light-border hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center space-x-2 text-xs font-semibold">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    {item.fuente}
                  </span>
                  <span className="text-slate-400">{item.cuenta}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400 font-normal">{item.fecha}</span>
                </div>

                <div className="flex items-center space-x-1 text-xs font-bold text-amber-400">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{item.relevancia}% Viralidad</span>
                </div>
              </div>

              <h3 className="text-base font-bold text-slate-100 mb-2 leading-snug">
                {item.titulo}
              </h3>

              <p className="text-sm text-slate-300 leading-relaxed mb-4">
                {item.resumen}
              </p>

              <div className="flex items-center justify-between pt-3 border-t border-inherit">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-slate-400 hover:text-slate-200 flex items-center space-x-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Ver fuente original</span>
                </a>

                <button
                  onClick={() => onSelectTopic(item.titulo, item.fuente)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-1.5 transition-transform active:scale-95 shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Crear Video con este Tema</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
