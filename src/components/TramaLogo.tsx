interface TramaLogoProps { className?: string; size?: number; }
export const TramaLogo = ({ className = 'w-8 h-8', size = 36 }: TramaLogoProps) => (
  <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" className={className} width={size} height={size} role="img" aria-label="TRAMA Studio">
    <rect x="5" y="5" width="90" height="90" rx="22" fill="#0B0B0D" />
    <path d="M25 27H75V40H56V74H42V40H25Z" fill="#F4F1EC" />
    <path d="M59 48L79 61L59 74Z" fill="#DC2E38" />
  </svg>
);
