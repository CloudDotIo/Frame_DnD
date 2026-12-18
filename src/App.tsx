import React, { useEffect } from 'react';
import { AlertTriangle, Sparkles, X } from 'lucide-react';
import { ArchitectSanctum } from './components/dm/ArchitectSanctum';
import { CommandPalette } from './components/layout/CommandPalette';
import { CreditsDrawer } from './components/layout/CreditsDrawer';
import { DiceTrayOverlay } from './components/layout/DiceTrayOverlay';
import { HandoutModal } from './components/layout/HandoutModal';
import { TopBar } from './components/layout/TopBar';
import { AdventurerFolio } from './components/player/AdventurerFolio';
import { VttWorkspace } from './components/vtt/VttWorkspace';
import { useCodexStore } from './store/useCodexStore';

export const App: React.FC = () => {
  const role = useCodexStore((s) => s.role);
  const tableMode = useCodexStore((s) => s.tableMode);
  const concentrationPrompt = useCodexStore((s) => s.concentrationPrompt);
  const resolveConcentrationCheck = useCodexStore((s) => s.resolveConcentrationCheck);
  const dismissConcentrationPrompt = useCodexStore((s) => s.dismissConcentrationPrompt);
  const hydrateFromStorage = useCodexStore((s) => s.hydrateFromStorage);

  useEffect(() => {
    void hydrateFromStorage();
  }, [hydrateFromStorage]);

  return (
    <div className="app-shell">
      <TopBar />

      {/* Auto-Triggered Concentration Check Prompt (Blueprint A.3.3) */}
      {concentrationPrompt && (
        <div className="concentration-alert anim-fade-up no-print" role="alert">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-arcane" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                Konzentrationsprobe erforderlich: {concentrationPrompt.characterName}
              </div>
              <div className="text-xs text-muted">
                Erlitt {concentrationPrompt.damageTaken} Schaden während <strong>{concentrationPrompt.spellName}</strong> → KON-Rettungswurf gegen{' '}
                <strong className="font-mono text-arcane">SG {concentrationPrompt.dc}</strong>!
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-arcane"
              onClick={() =>
                resolveConcentrationCheck(concentrationPrompt.characterId, concentrationPrompt.dc)
              }
            >
              <Sparkles size={13} /> KON-Save würfeln (SG {concentrationPrompt.dc})
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={dismissConcentrationPrompt}
              aria-label="Hinweis schließen"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      <main className={`workspace-main ${tableMode === 'vtt' ? 'vtt-full' : ''}`}>
        {tableMode === 'vtt' ? (
          <VttWorkspace />
        ) : role === 'player' ? (
          <AdventurerFolio />
        ) : (
          <ArchitectSanctum />
        )}
      </main>

      {/* Global Persistent Overlays */}
      <DiceTrayOverlay />
      <CommandPalette />
      <HandoutModal />
      <CreditsDrawer />
    </div>
  );
};

export default App;
