// TRAMA Studio Design System Tokens — Cinema Grading Bay (Dark) & Film-Lab Light Table (Light)
// Canonical specification: DESIGN.md

export interface ThemeSurfaceTokens {
  canvas: string;
  chrome: string;
  panel: string;
  elevated: string;
  previewWell: string;
  accent: string;
  accentHover: string;
  accentTint: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  borderSubtle: string;
  border: string;
  borderStrong: string;
  focusRing: string;
}

export interface BrandPalette {
  brandAccent: string;
  brandSignal: string;
  darkBackground: string;
  darkSurface: string;
  darkCard: string;
  darkElevated: string;
  darkBorder: string;
  lightBackground: string;
  lightSurface: string;
  lightCard: string;
  lightElevated: string;
  lightBorder: string;
}

export const TRAMA_THEME = {
  dark: {
    canvas: '#0B0B0D',
    chrome: '#111114',
    panel: '#17171B',
    elevated: '#202026',
    previewWell: '#0B0B0D',
    accent: '#DC2E38',
    accentHover: '#FF4D56',
    accentTint: 'rgba(220, 46, 56, 0.14)',
    ink: '#F4F1EC',
    inkSecondary: '#A1A1AA',
    inkMuted: '#63636E',
    borderSubtle: 'rgba(255, 255, 255, 0.06)',
    border: 'rgba(255, 255, 255, 0.10)',
    borderStrong: 'rgba(255, 255, 255, 0.18)',
    focusRing: '#FF4D56',
  } satisfies ThemeSurfaceTokens,
  light: {
    canvas: '#EFECE7',
    chrome: '#F6F4F0',
    panel: '#FFFFFF',
    elevated: '#EAE6DF',
    previewWell: '#0B0B0D',
    accent: '#C9242E',
    accentHover: '#B41D26',
    accentTint: 'rgba(201, 36, 46, 0.10)',
    ink: '#141417',
    inkSecondary: '#575760',
    inkMuted: '#8A8A94',
    borderSubtle: 'rgba(20, 20, 23, 0.07)',
    border: 'rgba(20, 20, 23, 0.12)',
    borderStrong: 'rgba(20, 20, 23, 0.22)',
    focusRing: '#C9242E',
  } satisfies ThemeSurfaceTokens,
  semantic: {
    success: '#22C55E',
    warning: '#EAB308',
    info: '#60A5FA',
  },
  radii: {
    xs: '4px',
    sm: '6px',
    md: '8px',
    lg: '10px',
    xl: '12px',
  },
  typography: {
    sans: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'SF Mono', Menlo, Monaco, monospace",
  },
} as const;

export const TRAMA_PALETTE: BrandPalette = {
  brandAccent: TRAMA_THEME.dark.accent,
  brandSignal: TRAMA_THEME.dark.accentHover,
  darkBackground: TRAMA_THEME.dark.canvas,
  darkSurface: TRAMA_THEME.dark.chrome,
  darkCard: TRAMA_THEME.dark.panel,
  darkElevated: TRAMA_THEME.dark.elevated,
  darkBorder: TRAMA_THEME.dark.border,
  lightBackground: TRAMA_THEME.light.canvas,
  lightSurface: TRAMA_THEME.light.chrome,
  lightCard: TRAMA_THEME.light.panel,
  lightElevated: TRAMA_THEME.light.elevated,
  lightBorder: TRAMA_THEME.light.border,
};
