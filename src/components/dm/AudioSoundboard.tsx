import React, { useEffect, useState } from 'react';
import {
  CloudRain,
  Flame,
  Music,
  Play,
  Square,
  Swords,
  Trees,
  Upload,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { audioEngine, type AmbientTrackId, type SfxId } from '../../engine/audioEngine';

const AMBIENT_TRACKS: Array<{ id: AmbientTrackId; label: string; desc: string; icon: React.ReactNode }> = [
  { id: 'rain', label: 'Regen & Schauer', desc: 'Bandpass-gefiltertes Rosa-Rauschen', icon: <CloudRain size={16} /> },
  { id: 'wind', label: 'Bergwind & Sturm', desc: 'LFO-moduliertes Heulen', icon: <Wind size={16} /> },
  { id: 'tavern', label: 'Taverne & Kaminfeuer', desc: 'Wärmendes Kamin-Knistern', icon: <Flame size={16} /> },
  { id: 'dungeon', label: 'Dungeon-Echo', desc: 'Tiefe unterirdische Resonanz', icon: <Music size={16} /> },
  { id: 'forest', label: 'Waldnacht', desc: 'Ruhiges nächtliches Blätterrascheln', icon: <Trees size={16} /> },
  { id: 'combat_drone', label: 'Kampf-Spannung', desc: 'Pulsierender tiefer Kampf-Bordun', icon: <Swords size={16} /> },
];

const ONE_SHOT_SFX: Array<{ id: SfxId; label: string }> = [
  { id: 'dice', label: '🎲 Würfelwurf' },
  { id: 'sword', label: '⚔️ Schwerthieb' },
  { id: 'spell', label: '✨ Zauberwirken' },
  { id: 'coins', label: '🪙 Goldmünzen' },
  { id: 'door', label: '🚪 Knarrende Tür' },
  { id: 'thunder', label: '⛈️ Donnerschlag' },
  { id: 'horn', label: '📯 Kriegshorn' },
  { id: 'nat20', label: '🌟 Nat-20-Fanfare' },
  { id: 'nat1', label: '💀 Patzer / Fehlschlag' },
  { id: 'turn', label: '🔔 Nächster Zug' },
];

export const AudioSoundboard: React.FC = () => {
  const [, setTick] = useState(0);
  const [customUrl, setCustomUrl] = useState('');

  useEffect(() => {
    return audioEngine.subscribe(() => setTick((t) => t + 1));
  }, []);

  const unlocked = audioEngine.isUnlocked();
  const muted = audioEngine.isMuted();
  const masterVol = audioEngine.getMasterVolume();

  const applyPreset = async (layers: Partial<Record<AmbientTrackId, number>>) => {
    await audioEngine.unlockAudio();
    for (const track of AMBIENT_TRACKS) {
      await audioEngine.setAmbientLayer(track.id, layers[track.id] ?? 0);
    }
  };

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    audioEngine.playCustomStream(objUrl);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Prominent Autoplay Unlock & Master Control Banner (Stolperstein 6) */}
      <section className="arcane-surface" style={{ padding: '14px 16px' }}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className={`btn ${unlocked ? 'btn-primary' : 'btn-arcane'}`}
              onClick={() => void audioEngine.unlockAudio()}
            >
              <Volume2 size={15} />
              {unlocked ? 'AudioContext entsperrt (Aktiv)' : 'Audio-Engine aktivieren'}
            </button>
            <button type="button" className={`btn btn-sm ${muted ? 'btn-danger' : ''}`} onClick={() => audioEngine.toggleMute()}>
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              {muted ? 'Master Stumm' : 'Master Aktiv'}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-muted">Master-Lautstärke</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={masterVol}
              onChange={(e) => audioEngine.setMasterVolume(parseFloat(e.target.value))}
            />
            <span className="font-mono text-xs">{Math.round(masterVol * 100)}%</span>
          </div>
        </div>

        {/* Scene Presets with 1.5s smooth GainNode crossfades */}
        <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: 12 }}>
          <span className="text-xs text-muted">Szenen-Presets (1.5s Crossfade):</span>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => void applyPreset({ tavern: 0.7, rain: 0.4 })}
          >
            🔥 Regnerische Taverne
          </button>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => void applyPreset({ dungeon: 0.65, wind: 0.25 })}
          >
            🕯️ Finstere Gruft
          </button>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => void applyPreset({ forest: 0.55, wind: 0.3 })}
          >
            🌲 Nächtlicher Wald
          </button>
          <button
            type="button"
            className="btn btn-xs btn-danger"
            onClick={() => void applyPreset({ combat_drone: 0.7, dungeon: 0.3 })}
          >
            ⚔️ Bosskampf
          </button>
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => audioEngine.stopAllAmbience()}
          >
            <Square size={11} /> Alles ausblenden
          </button>
        </div>
      </section>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Multi-Layer Procedural Ambient Mixer (B.4.1 & B.4.2) */}
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">Ambiente-Layer-Mixer (Web Audio API · 100% CC0)</h2>
          </div>
          <div className="panel-body flex flex-col gap-3">
            {AMBIENT_TRACKS.map((track) => {
              const vol = audioEngine.getAmbientVolume(track.id);
              return (
                <div
                  key={track.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'var(--bg-surface-inset)',
                    border: `1px solid ${vol > 0 ? 'var(--accent-arcane)' : 'var(--border-subtle)'}`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2" style={{ marginBottom: 6 }}>
                    <div className="flex items-center gap-2">
                      <span className={vol > 0 ? 'text-arcane' : 'text-muted'}>{track.icon}</span>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{track.label}</div>
                        <div className="text-xs text-muted">{track.desc}</div>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-brass">{Math.round(vol * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    className="w-full"
                    value={vol}
                    onChange={(e) => void audioEngine.setAmbientLayer(track.id, parseFloat(e.target.value))}
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* One-Shot SFX Pads & Custom Audio Streams */}
        <div className="flex flex-col gap-4">
          <section className="arcane-surface">
            <div className="panel-header">
              <h2 className="panel-title">One-Shot RPG Soundeffekte (Überlappend)</h2>
            </div>
            <div className="panel-body grid-2">
              {ONE_SHOT_SFX.map((sfx) => (
                <button
                  key={sfx.id}
                  type="button"
                  className="btn"
                  style={{ justifyContent: 'flex-start', padding: '10px 12px' }}
                  onClick={() => void audioEngine.playSfx(sfx.id)}
                >
                  {sfx.label}
                </button>
              ))}
            </div>
          </section>

          <section className="arcane-surface">
            <div className="panel-header">
              <h2 className="panel-title">Eigene Musik-Streams &amp; Lokale Audio-Dateien</h2>
            </div>
            <div className="panel-body flex flex-col gap-3">
              <div className="flex gap-2">
                <input
                  className="input"
                  placeholder="Audio-Stream URL (.mp3 / .ogg / CC-BY Track)..."
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => customUrl.trim() && audioEngine.playCustomStream(customUrl.trim())}
                >
                  <Play size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => audioEngine.stopCustomStream()}
                >
                  <Square size={13} />
                </button>
              </div>
              <label className="btn btn-sm" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}>
                <Upload size={14} /> Lokale MP3 / OGG / WAV abspielen
                <input type="file" accept="audio/*" style={{ display: 'none' }} onChange={handleLocalFile} />
              </label>
              <div className="text-xs text-muted">
                Rechtssicher: Alle eingebauten Klänge werden prozedural im Browser erzeugt (0 KB Drittanbieter-Copyright).
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
