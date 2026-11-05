interface FocalLogoProps { className?: string; size?: number; }
export const FocalLogo = ({ className = 'w-8 h-8', size = 36 }: FocalLogoProps) => (
  <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" className={className} width={size} height={size} role="img" aria-label="TRAMA Studio">
    <rect x="5" y="5" width="90" height="90" rx="23" fill="#101012" />
    <path d="M25 27H75V40H56V74H42V40H25Z" fill="#F5F2EE" />
    <path d="M59 48L79 61L59 74Z" fill="#FF5C64" />
  </svg>
);
