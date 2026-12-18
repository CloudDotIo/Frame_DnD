import React, { useEffect, useState } from 'react';
import { Hammer, Map as MapIcon, Smartphone } from 'lucide-react';
import { useCodexStore } from '../../store/useCodexStore';
import { BattlemapCanvas } from './BattlemapCanvas';
import { MapBuilderStudio } from './MapBuilderStudio';

export const VttWorkspace: React.FC = () => {
  const vttSubMode = useCodexStore((s) => s.vttSubMode);
  const setVttSubMode = useCodexStore((s) => s.setVttSubMode);
  const setTableMode = useCodexStore((s) => s.setTableMode);

  // Stolperstein 5: Mobile Companion Mode guard (<768px skips heavy VTT by default)
  const [isMobileViewport, setIsMobileViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [forceLoadOnMobile, setForceLoadOnMobile] = useState(false);

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (isMobileViewport && !forceLoadOnMobile) {
    return (
      <section className="arcane-surface panel-body flex flex-col gap-3" style={{ maxWidth: 520, margin: '24px auto', textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <Smartphone size={36} className="text-brass" />
        </div>
        <h2 style={{ fontSize: 18 }}>Mobile Companion Mode aktiv</h2>
        <p className="text-sm text-muted" style={{ margin: 0 }}>
          Auf schmalen Displays (&lt;768px) wird die schwere Canvas-Battlemap zum Schutz vor Speicherüberlastung nicht automatisch geladen.
        </p>
        <div className="flex justify-between gap-2 flex-wrap" style={{ justifyContent: 'center', marginTop: 6 }}>
          <button type="button" className="btn btn-primary" onClick={() => setTableMode('table')}>
            Zum Tisch-Modus (Sheet &amp; Würfel)
          </button>
          <button type="button" className="btn" onClick={() => setForceLoadOnMobile(true)}>
            Battlemap trotzdem laden
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="segmented-control">
          <button
            id="vtt-sub-battlemap"
            type="button"
            className={`segmented-btn ${vttSubMode === 'battlemap' ? 'active-arcane' : ''}`}
            onClick={() => setVttSubMode('battlemap')}
          >
            <MapIcon size={14} /> Live Battlemap &amp; Dynamic Lighting
          </button>
          <button
            id="vtt-sub-builder"
            type="button"
            className={`segmented-btn ${vttSubMode === 'builder' ? 'active' : ''}`}
            onClick={() => setVttSubMode('builder')}
          >
            <Hammer size={14} /> Cartographer&apos;s Studio (Map-Builder)
          </button>
        </div>
        <span className="text-xs text-muted">
          60-FPS HTML5 Canvas · Drag-Entkopplung · Quadtree-Raycasting · WebP-Bake
        </span>
      </div>

      {vttSubMode === 'battlemap' ? <BattlemapCanvas /> : <MapBuilderStudio />}
    </div>
  );
};
