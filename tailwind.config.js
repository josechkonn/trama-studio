/** @type {import('tailwindcss').Config} */
import colors from 'tailwindcss/colors.js';

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        slate: colors.zinc,
        amber: {50:'#fff1f2',100:'#ffe4e6',200:'#fecdd3',300:'#ffa1a8',400:'#ff7b83',500:'#ff5c64',600:'#dc3545',700:'#b92738',800:'#982536',900:'#7f2433',950:'#4c101c'},
        trama: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6', // Brand Accent Cobalt
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
          iris: '#6366f1',
          cyan: '#06b6d4',
          amber: '#f59e0b',
        },
        dark: {
          base: '#101012', // Deep Obsidian
          surface: '#19191C', // Window Panels
          card: '#242427', // Elements
          elevated: '#303034',
          border: 'rgba(255, 255, 255, 0.08)',
          hover: 'rgba(255, 255, 255, 0.04)',
        },
        light: {
          base: '#F8FAFC', // Apple Porcelain
          surface: '#FFFFFF',
          card: '#F1F5F9',
          border: '#E2E8F0',
          hover: 'rgba(0, 0, 0, 0.03)',
        }
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', 'system-ui', 'sans-serif'],
        mono: ['"SF Mono"', 'Menlo', 'Monaco', 'Courier New', 'monospace'],
      },
      boxShadow: {
        'mac-window': '0 25px 50px -12px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.1)',
        'mac-button': '0 4px 12px rgba(37, 99, 235, 0.35), 0 1px 2px rgba(0, 0, 0, 0.2)',
        'mac-card': '0 8px 24px -4px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.06)',
      }
    },
  },
  plugins: [],
}
