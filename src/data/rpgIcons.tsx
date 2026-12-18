import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

/**
 * Diegetic Inline-SVG RPG Icons with fill/stroke="currentColor" (Blueprint Section 6.3).
 * Seamlessly inherit Obsidian & Brass / Arcane Emerald / Vellum & Ink theme tokens.
 */
export const D20Icon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
    <polygon points="12 6.5 17.5 16 6.5 16" />
    <line x1="12" y1="2" x2="12" y2="6.5" />
    <line x1="21" y1="7" x2="17.5" y2="16" />
    <line x1="3" y1="7" x2="6.5" y2="16" />
    <line x1="12" y1="22" x2="17.5" y2="16" />
    <line x1="12" y1="22" x2="6.5" y2="16" />
  </svg>
);

export const ArcaneRuneIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M12 2L17 9L12 22L7 9Z" />
    <circle cx="12" cy="10" r="2.2" fill="currentColor" />
  </svg>
);

export const DragonEmblemIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M4 18C5 13 8 9 13 7L16 3L17 7L21 6L18 10C19 13 17 16 14 17C16 18 18 18 20 17C18 20 14 21 10 20C7 19.5 5 19 4 18Z" />
    <circle cx="14.5" cy="9.5" r="1" fill="currentColor" />
  </svg>
);

export const CompassRoseIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" />
    <polygon points="12 4 14.3 10.2 20 12 14.3 13.8 12 20 9.7 13.8 4 12 9.7 10.2" fill="currentColor" fillOpacity="0.18" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
  </svg>
);
