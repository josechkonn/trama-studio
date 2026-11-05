// Sistema de diseño TRAMA Studio basado en la especificación mac-design
export interface BrandPalette {
  brandAccent: string;      // #3B82F6 (Cobalto Eléctrico)
  brandIris: string;        // #6366F1 (Violeta Iris)
  brandCyan: string;        // #06B6D4 (Ciano Horizon)
  brandAmber: string;       // #FF5C64 (Oro Solar)
  darkBackground: string;   // #101012 (Deep Obsidian)
  darkSurface: string;      // #19191C (Ventana Principal)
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
  brandAmber: '#FF5C64',
  darkBackground: '#101012',
  darkSurface: '#19191C',
  darkCard: '#1E293B',
  darkBorder: 'rgba(255, 255, 255, 0.08)',
  lightBackground: '#F8FAFC',
  lightSurface: '#FFFFFF',
  lightCard: '#F1F5F9',
  lightBorder: '#E2E8F0',
};
