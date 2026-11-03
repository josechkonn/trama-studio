// Sistema de diseño FOCAL Studio basado en la especificación mac-design
export interface BrandPalette {
  brandAccent: string;      // #3B82F6 (Cobalto Eléctrico)
  brandIris: string;        // #6366F1 (Violeta Iris)
  brandCyan: string;        // #06B6D4 (Ciano Horizon)
  brandAmber: string;       // #F59E0B (Oro Solar)
  darkBackground: string;   // #0B0F19 (Deep Obsidian)
  darkSurface: string;      // #111827 (Ventana Principal)
  darkCard: string;         // #1E293B (Tarjetas Elevadas)
  darkBorder: string;       // rgba(255, 255, 255, 0.08)
  lightBackground: string;  // #F8FAFC (Apple Porcelain)
  lightSurface: string;     // #FFFFFF (Superficie Nítida)
  lightCard: string;        // #F1F5F9 (Tarjetas Día)
  lightBorder: string;      // #E2E8F0
}

export const FOCAL_PALETTE: BrandPalette = {
  brandAccent: '#3B82F6',
  brandIris: '#6366F1',
  brandCyan: '#06B6D4',
  brandAmber: '#F59E0B',
  darkBackground: '#0B0F19',
  darkSurface: '#111827',
  darkCard: '#1E293B',
  darkBorder: 'rgba(255, 255, 255, 0.08)',
  lightBackground: '#F8FAFC',
  lightSurface: '#FFFFFF',
  lightCard: '#F1F5F9',
  lightBorder: '#E2E8F0',
};
