import React, { useEffect, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

export interface CroquisLightboxData {
  src: string;
  title?: string;
  subtitle?: string;
}

interface CroquisLightboxModalProps {
  item: CroquisLightboxData | null;
  onClose: () => void;
}

export const CroquisLightboxModal: React.FC<CroquisLightboxModalProps> = ({
  item,
  onClose
}) => {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setZoomed(false);
  }, [item?.src]);

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title || 'Vista ampliada de croquis'}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col max-w-[92vw] max-h-[92vh] rounded-2xl border border-white/15 bg-[#111114] shadow-[0_24px_56px_rgba(0,0,0,0.72)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-white/10 bg-[#17171B]">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="text-xs font-semibold text-[#F4F1EC] truncate">
              {item.title || 'Croquis B/N'}
            </span>
            {item.subtitle && (
              <span className="text-[11px] font-mono uppercase text-[#A1A1AA] px-1.5 py-0.5 rounded bg-[#202026] flex-shrink-0">
                {item.subtitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              title={zoomed ? 'Ajustar a pantalla' : 'Ver a tamaño real'}
              className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F1EC] hover:bg-white/10 transition-colors"
            >
              {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Cerrar (Esc)"
              className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F1EC] hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#0B0B0D] p-3 sm:p-4 flex items-center justify-center">
          <div className="bg-white rounded-xl overflow-hidden flex-shrink-0">
            <img
              src={item.src}
              alt={item.title || 'Croquis ampliado'}
              onClick={() => setZoomed((z) => !z)}
              className={
                zoomed
                  ? 'w-auto h-auto max-w-none block cursor-zoom-out'
                  : 'max-h-[78vh] max-w-[84vw] w-auto h-auto object-contain block cursor-zoom-in'
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};
