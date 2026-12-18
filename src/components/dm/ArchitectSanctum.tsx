import React from 'react';
import { BookMarked, Compass, Music, Skull, Swords } from 'lucide-react';
import { useCodexStore, type DmTab } from '../../store/useCodexStore';
import { AudioSoundboard } from './AudioSoundboard';
import { DmScreenCockpit } from './DmScreenCockpit';
import { EncounterCompendium } from './EncounterCompendium';
import { RegionalMapCalendar } from './RegionalMapCalendar';
import { WorldCodexView } from './WorldCodexView';

const DM_TABS: Array<{ id: DmTab; label: string; icon: React.ReactNode }> = [
  { id: 'screen', label: 'DM-Screen & Kampf', icon: <Swords size={14} /> },
  { id: 'encounters', label: 'Encounter & Monster', icon: <Skull size={14} /> },
  { id: 'wiki', label: 'World Codex Wiki', icon: <BookMarked size={14} /> },
  { id: 'worldmap', label: 'Regionalkarte & Kalender', icon: <Compass size={14} /> },
  { id: 'audio', label: 'Audio-Soundboard', icon: <Music size={14} /> },
];

export const ArchitectSanctum: React.FC = () => {
  const campaignName = useCodexStore((s) => s.campaignName);
  const dmTab = useCodexStore((s) => s.dmTab);
  const setDmTab = useCodexStore((s) => s.setDmTab);

  return (
    <div className="flex flex-col gap-4">
      <section className="arcane-surface" style={{ padding: '13px 18px' }}>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h1 style={{ fontSize: 20, color: 'var(--accent-brass)' }}>
              The Architect&apos;s Sanctum — {campaignName}
            </h1>
            <div className="text-xs text-muted">
              Dungeon Master Kommandozentrale · Strikt getrennte DM-Geheimnisse · Live-Sync mit Spielern &amp; Battlemap
            </div>
          </div>
          <span className="badge badge-danger">DM-Perspektive aktiv</span>
        </div>
      </section>

      <nav className="subnav-bar no-print" aria-label="Dungeon Master Bereiche">
        <div className="subnav-tabs">
          {DM_TABS.map((t) => (
            <button
              key={t.id}
              id={`dm-tab-${t.id}`}
              type="button"
              className={`subnav-tab ${dmTab === t.id ? 'active' : ''}`}
              onClick={() => setDmTab(t.id)}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {dmTab === 'screen' && <DmScreenCockpit />}
      {dmTab === 'encounters' && <EncounterCompendium />}
      {dmTab === 'wiki' && <WorldCodexView />}
      {dmTab === 'worldmap' && <RegionalMapCalendar />}
      {dmTab === 'audio' && <AudioSoundboard />}
    </div>
  );
};
