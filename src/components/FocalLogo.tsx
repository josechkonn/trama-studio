import React from 'react';

interface FocalLogoProps {
  className?: string;
  size?: number;
}

export const FocalLogo: React.FC<FocalLogoProps> = ({ className = "w-8 h-8", size = 36 }) => {
  return (
    <svg 
      viewBox="0 0 100 100" 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      width={size}
      height={size}
    >
      <defs>
        {/* Gradiente Obsidiana Profunda sin bordes blancos */}
        <linearGradient id="focalBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#141A29" />
          <stop offset="50%" stop-color="#0B0F19" />
          <stop offset="100%" stop-color="#050811" />
        </linearGradient>

        {/* Gradientes Ámbar / Dorado para las palas de apertura */}
        <linearGradient id="bladeGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#F59E0B" />
          <stop offset="100%" stop-color="#D97706" />
        </linearGradient>
        <linearGradient id="bladeGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FBBF24" />
          <stop offset="100%" stop-color="#F59E0B" />
        </linearGradient>

        {/* Sombra de relieve interior */}
        <filter id="focalGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Base Squircle macOS en Obsidiana con borde fino ámbar */}
      <rect 
        x="6" 
        y="6" 
        width="88" 
        height="88" 
        rx="22" 
        fill="url(#focalBgGrad)" 
        stroke="#F59E0B" 
        stroke-opacity="0.65" 
        stroke-width="1.8" 
      />

      {/* Anillo de enfoque sutil */}
      <circle 
        cx="50" 
        cy="50" 
        r="28" 
        stroke="#F59E0B" 
        stroke-opacity="0.35" 
        stroke-width="1.2" 
        stroke-dasharray="3 3" 
      />

      {/* Palas del diafragma de apertura focal (Iris de 6 láminas) */}
      <g filter="url(#focalGlow)">
        <path d="M50 23 L68 36 L58 48 L44 38 Z" fill="url(#bladeGrad1)" opacity="0.9" />
        <path d="M68 36 L75 58 L58 58 L54 44 Z" fill="url(#bladeGrad2)" opacity="0.9" />
        <path d="M75 58 L62 76 L48 64 L56 50 Z" fill="url(#bladeGrad1)" opacity="0.9" />
        <path d="M62 76 L40 76 L46 58 L58 64 Z" fill="url(#bladeGrad2)" opacity="0.9" />
        <path d="M40 76 L25 58 L42 50 L46 64 Z" fill="url(#bladeGrad1)" opacity="0.9" />
        <path d="M25 58 L36 36 L50 46 L40 54 Z" fill="url(#bladeGrad2)" opacity="0.9" />
      </g>

      {/* Núcleo central del lente / Pupila */}
      <circle cx="50" cy="50" r="8.5" fill="#F59E0B" />
      <circle cx="50" cy="50" r="5" fill="#0B0F19" />
      <circle cx="52" cy="48" r="1.8" fill="#FDE68A" opacity="0.8" />
    </svg>
  );
};
