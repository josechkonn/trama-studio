/** @type {import('tailwindcss').Config} */
import colors from 'tailwindcss/colors.js';

const tallyRedScale = {
  50: '#FFF1F2',
  100: '#FFE0E2',
  200: '#FFC7CA',
  300: '#FF858C',
  400: '#FF4D56', // Signal Red (hover / playhead / focus on dark)
  500: '#DC2E38', // Tally Red (primary fill on dark)
  600: '#C9242E', // Tally Red (primary fill on light)
  700: '#B41D26', // Signal Red (hover / links on light)
  800: '#8E1720',
  900: '#75151C',
  950: '#4A0D12',
};

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Neutral achromatic grays (never blue-tinted slate)
        slate: colors.zinc,
        // Legacy accent alias mapped to Tally Red for existing components
        amber: tallyRedScale,
        // Primary TRAMA brand scale (Tally Red)
        trama: {
          ...tallyRedScale,
          tally: '#DC2E38',
          signal: '#FF4D56',
          'tally-light': '#C9242E',
          'signal-light': '#B41D26',
          paper: '#F4F1EC',
          well: '#0B0B0D',
        },
        // Cinema Grading Bay (Dark Mode)
        dark: {
          base: '#0B0B0D',       // Void / Canvas & preview well
          surface: '#111114',    // Carbon / Chrome (rail, top bar)
          card: '#17171B',       // Graphite / Docked panels & cards
          elevated: '#202026',   // Slate / Controls, hover, popovers
          border: 'rgba(255, 255, 255, 0.10)',
          'border-subtle': 'rgba(255, 255, 255, 0.06)',
          'border-strong': 'rgba(255, 255, 255, 0.18)',
          hover: 'rgba(255, 255, 255, 0.05)',
        },
        // Film-Lab Light Table (Light Mode)
        light: {
          base: '#EFECE7',       // Warm studio canvas
          surface: '#F6F4F0',    // Matte film-paper chrome
          card: '#FFFFFF',       // Crisp inspector panel
          elevated: '#EAE6DF',   // Controls & hover fills
          border: 'rgba(20, 20, 23, 0.12)',
          'border-subtle': 'rgba(20, 20, 23, 0.07)',
          'border-strong': 'rgba(20, 20, 23, 0.22)',
          hover: 'rgba(20, 20, 23, 0.04)',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"SF Mono"', 'Menlo', 'Monaco', 'monospace'],
      },
      borderRadius: {
        clip: '4px',
        control: '6px',
        panel: '8px',
        card: '10px',
        modal: '12px',
      },
      boxShadow: {
        'trama-popover': '0 12px 32px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
        'trama-modal': '0 24px 56px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        'trama-light-float': '0 12px 32px rgba(20, 20, 23, 0.12), 0 0 0 1px rgba(20, 20, 23, 0.08)',
        // Backwards-compatible aliases
        'mac-window': '0 24px 56px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        'mac-button': '0 1px 2px rgba(0, 0, 0, 0.25)',
        'mac-card': '0 12px 32px rgba(0, 0, 0, 0.45)',
      },
    },
  },
  plugins: [],
};
