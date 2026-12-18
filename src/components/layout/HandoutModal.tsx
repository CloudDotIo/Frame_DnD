import React from 'react';
import { ScrollText, X } from 'lucide-react';
import { useCodexStore } from '../../store/useCodexStore';

export const HandoutModal: React.FC = () => {
  const handout = useCodexStore((s) => s.activeHandout);
  const dismissHandout = useCodexStore((s) => s.dismissHandout);

  if (!handout) return null;

  const isParchment = handout.style === 'parchment';
  const bgStyle = isParchment
    ? {
        background: 'linear-gradient(160deg, #f7eed9 0%, #eadbc0 100%)',
        color: '#2c2015',
        border: '2px solid #967234',
      }
    : handout.style === 'blood'
      ? {
          background: 'linear-gradient(160deg, #1f0e13 0%, #12090c 100%)',
          color: '#f8e6e8',
          border: '2px solid #e11d48',
        }
      : {
          background: 'linear-gradient(160deg, #131c24 0%, #0e131a 100%)',
          color: '#f3efe6',
          border: '2px solid #2dd4bf',
        };

  return (
    <div
      className="palette-backdrop no-print"
      style={{ alignItems: 'center', paddingTop: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={`Handout: ${handout.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismissHandout();
      }}
    >
      <div
        className="anim-fade-up"
        style={{
          ...bgStyle,
          width: 'min(620px, 92vw)',
          maxHeight: '85vh',
          overflowY: 'auto',
          borderRadius: 14,
          padding: '26px 28px',
          boxShadow: '0 28px 70px rgba(0,0,0,0.72)',
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={dismissHandout}
          aria-label="Handout schließen"
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            background: 'transparent',
            border: '1px solid currentColor',
            borderRadius: 6,
            padding: 5,
            opacity: 0.7,
            color: 'inherit',
          }}
        >
          <X size={16} />
        </button>

        <div className="flex items-center gap-2 text-xs" style={{ opacity: 0.75, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          <ScrollText size={14} />
          <span>DM Handout · {handout.subtitle}</span>
        </div>

        <h2 style={{ fontSize: 24, marginTop: 8, marginBottom: 14 }}>{handout.title}</h2>

        {handout.imageDataUrl && (
          <img
            src={handout.imageDataUrl}
            alt={handout.title}
            style={{ width: '100%', maxHeight: 300, objectFit: 'contain', borderRadius: 8, marginBottom: 14 }}
          />
        )}

        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: 15 }}>
          {handout.body}
        </div>
      </div>
    </div>
  );
};
