import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Crown,
  Map as MapIcon,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { D20Icon } from '../../data/rpgIcons';
import { audioEngine } from '../../engine/audioEngine';
import { useCodexStore } from '../../store/useCodexStore';

export const TopBar: React.FC = () => {
  const role = useCodexStore((s) => s.role);
  const tableMode = useCodexStore((s) => s.tableMode);
  const theme = useCodexStore((s) => s.theme);
  const characters = useCodexStore((s) => s.characters);
  const activeCharacterId = useCodexStore((s) => s.activeCharacterId);
  const lastSavedAt = useCodexStore((s) => s.lastSavedAt);
  const setRole = useCodexStore((s) => s.setRole);
  const setTableMode = useCodexStore((s) => s.setTableMode);
  const setTheme = useCodexStore((s) => s.setTheme);
  const setActiveCharacterId = useCodexStore((s) => s.setActiveCharacterId);
  const setCommandPaletteOpen = useCodexStore((s) => s.setCommandPaletteOpen);
  const setCreditsDrawerOpen = useCodexStore((s) => s.setCreditsDrawerOpen);

  const [audioUnlocked, setAudioUnlocked] = useState(audioEngine.isUnlocked());
  const [audioMuted, setAudioMuted] = useState(audioEngine.isMuted());

  useEffect(() => {
    return audioEngine.subscribe(() => {
      setAudioUnlocked(audioEngine.isUnlocked());
      setAudioMuted(audioEngine.isMuted());
    });
  }, []);

  const handleAudioClick = async () => {
    if (!audioUnlocked) {
      await audioEngine.unlockAudio();
      await audioEngine.playSfx('turn');
    } else {
      audioEngine.toggleMute();
    }
  };

  return (
    <header className="topbar no-print" id="codex-topbar">
      <div className="brand-mark">
        <div className="brand-sigil">
          <D20Icon size={20} />
        </div>
        <div>
          <div className="brand-title">CODEX ARCANUM</div>
          <div className="brand-subtitle">
            {role === 'player' ? "The Adventurer's Folio" : "The Architect's Sanctum"}
            {lastSavedAt ? ' · Offline gespeichert' : ''}
          </div>
        </div>
      </div>

      {/* Role Switch (Player vs Dungeon Master) */}
      <div className="segmented-control" role="group" aria-label="Perspektive wählen">
        <button
          id="role-player-btn"
          type="button"
          className={`segmented-btn ${role === 'player' ? 'active' : ''}`}
          onClick={() => setRole('player')}
        >
          <Shield size={14} />
          Spieler
        </button>
        <button
          id="role-dm-btn"
          type="button"
          className={`segmented-btn ${role === 'dm' ? 'active' : ''}`}
          onClick={() => setRole('dm')}
        >
          <Crown size={14} />
          Dungeon Master
        </button>
      </div>

      {/* Progressive Disclosure Mode Switch (Theater of the Mind vs Full-VTT) */}
      <div className="segmented-control" role="group" aria-label="Spielmodus">
        <button
          id="mode-table-btn"
          type="button"
          className={`segmented-btn ${tableMode === 'table' ? 'active' : ''}`}
          onClick={() => setTableMode('table')}
          title="Theater-of-the-Mind / Tisch-Modus ohne VTT-Ablenkung"
        >
          <BookOpen size={14} />
          Tisch-Modus
        </button>
        <button
          id="mode-vtt-btn"
          type="button"
          className={`segmented-btn ${tableMode === 'vtt' ? 'active-arcane' : ''}`}
          onClick={() => setTableMode('vtt')}
          title="Full-VTT Battlemap, Dynamic Lighting & Cartographer's Studio"
        >
          <MapIcon size={14} />
          Full-VTT
        </button>
      </div>

      <div className="topbar-controls">
        {role === 'player' && (
          <select
            id="active-character-select"
            aria-label="Aktiver Charakter"
            className="select"
            style={{ width: 'auto', minWidth: 168, padding: '5px 10px', fontSize: 12.5 }}
            value={activeCharacterId}
            onChange={(e) => setActiveCharacterId(e.target.value)}
          >
            {characters.map((c) => {
              const lvl = c.classes.reduce((s, cl) => s + cl.level, 0);
              return (
                <option key={c.id} value={c.id}>
                  {c.name} (St. {lvl})
                </option>
              );
            })}
          </select>
        )}

        <button
          id="open-command-palette-btn"
          type="button"
          className="btn btn-sm"
          onClick={() => setCommandPaletteOpen(true)}
          title="Schnellsuche & Befehle (Strg/Cmd + K)"
        >
          <Search size={14} />
          <span>Suche</span>
          <kbd>⌘K</kbd>
        </button>

        {/* Stolperstein 6: Explicit Audio Unlock & Master Mute */}
        <button
          id="audio-unlock-btn"
          type="button"
          className={`btn btn-sm ${!audioUnlocked ? 'btn-arcane' : audioMuted ? 'btn-danger' : ''}`}
          onClick={() => void handleAudioClick()}
          title={
            !audioUnlocked
              ? 'Browser-AudioContext für Soundboard & Würfel-SFX entsperren'
              : audioMuted
                ? 'Audio stummgeschaltet (Klick zum Aktivieren)'
                : 'Audio aktiv (Klick zum Stummschalten)'
          }
        >
          {audioMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          <span>{!audioUnlocked ? 'Audio aktivieren' : audioMuted ? 'Stumm' : 'Audio'}</span>
        </button>

        {/* Obsidian & Brass vs Vellum & Ink Theme Toggle */}
        <button
          id="theme-toggle-btn"
          type="button"
          className="btn btn-icon"
          onClick={() => setTheme(theme === 'obsidian' ? 'vellum' : 'obsidian')}
          title={
            theme === 'obsidian'
              ? 'Zu „Vellum & Ink“ (Pergament Hellmodus) wechseln'
              : 'Zu „Obsidian & Brass“ (Dunkelmodus) wechseln'
          }
          aria-label="Farbschema wechseln"
        >
          {theme === 'obsidian' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <button
          id="credits-settings-btn"
          type="button"
          className="btn btn-icon"
          onClick={() => setCreditsDrawerOpen(true)}
          title="Einstellungen, Backup, Open5e-Sync & Lizenzen"
          aria-label="Einstellungen und Lizenzen"
        >
          <Settings size={15} />
        </button>
      </div>
    </header>
  );
};
