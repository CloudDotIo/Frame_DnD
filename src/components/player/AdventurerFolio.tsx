import React from 'react';
import { Backpack, BookText, Swords, UserPlus, Wand2 } from 'lucide-react';
import { getTotalLevel } from '../../engine/rulesEngine';
import { useCodexStore, type PlayerTab } from '../../store/useCodexStore';
import { CharacterWizard } from './CharacterWizard';
import { CombatCockpit } from './CombatCockpit';
import { GrimoireView } from './GrimoireView';
import { InventoryView } from './InventoryView';
import { JournalView } from './JournalView';

const PLAYER_TABS: Array<{ id: PlayerTab; label: string; icon: React.ReactNode }> = [
  { id: 'combat', label: 'Kampf-Cockpit', icon: <Swords size={14} /> },
  { id: 'grimoire', label: 'Zauberbuch (Grimoire)', icon: <Wand2 size={14} /> },
  { id: 'inventory', label: 'Inventar & Börse', icon: <Backpack size={14} /> },
  { id: 'journal', label: 'Tagebuch & Lore', icon: <BookText size={14} /> },
  { id: 'builder', label: 'Charakter-Builder', icon: <UserPlus size={14} /> },
];

export const AdventurerFolio: React.FC = () => {
  const characters = useCodexStore((s) => s.characters);
  const activeCharacterId = useCodexStore((s) => s.activeCharacterId);
  const playerTab = useCodexStore((s) => s.playerTab);
  const setPlayerTab = useCodexStore((s) => s.setPlayerTab);

  const character = characters.find((c) => c.id === activeCharacterId) ?? characters[0];
  if (!character) return null;

  const totalLevel = getTotalLevel(character.classes);
  const classLine = character.classes
    .map((c) => `${c.name} ${c.level}${c.subclass ? ` (${c.subclass})` : ''}`)
    .join(' / ');

  return (
    <div className="flex flex-col gap-4">
      {/* Character Identity Banner */}
      <section className="arcane-surface" style={{ padding: '14px 18px' }}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: `linear-gradient(145deg, ${character.portraitColor}, #0e1015)`,
                border: '1.5px solid var(--accent-brass)',
                display: 'grid',
                placeItems: 'center',
                fontFamily: 'var(--font-display)',
                fontSize: 20,
                fontWeight: 700,
                color: '#f3efe6',
                flexShrink: 0,
              }}
            >
              {character.name.slice(0, 1)}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 style={{ fontSize: 20 }}>{character.name}</h1>
                <span className="badge badge-brass font-mono">Stufe {totalLevel}</span>
                <span className="badge">{character.ruleset} SRD</span>
              </div>
              <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                {character.species} · {classLine} · {character.background} · {character.alignment}
              </div>
            </div>
          </div>

          <div className="text-xs text-muted" style={{ fontStyle: 'italic' }}>
            {character.title}
          </div>
        </div>
      </section>

      {/* Player Module Sub-Navigation */}
      <nav className="subnav-bar no-print" aria-label="Spieler-Folio Bereiche">
        <div className="subnav-tabs">
          {PLAYER_TABS.map((t) => (
            <button
              key={t.id}
              id={`player-tab-${t.id}`}
              type="button"
              className={`subnav-tab ${playerTab === t.id ? 'active' : ''}`}
              onClick={() => setPlayerTab(t.id)}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Active Sub-Module */}
      {playerTab === 'combat' && <CombatCockpit character={character} />}
      {playerTab === 'grimoire' && <GrimoireView character={character} />}
      {playerTab === 'inventory' && <InventoryView character={character} />}
      {playerTab === 'journal' && <JournalView character={character} />}
      {playerTab === 'builder' && <CharacterWizard activeCharacter={character} />}
    </div>
  );
};
