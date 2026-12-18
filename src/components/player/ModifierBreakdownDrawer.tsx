import React, { useState } from 'react';
import { Plus, Sliders, Trash2 } from 'lucide-react';
import { formatBreakdownSummary } from '../../engine/modifierPipeline';
import { useCodexStore } from '../../store/useCodexStore';
import type { Character, ModifierStage, ResolvedStat } from '../../types/dnd';
import { SlideOverDrawer } from '../layout/SlideOverDrawer';

interface ModifierBreakdownDrawerProps {
  open: boolean;
  onClose: () => void;
  character: Character;
  target: string;
  statLabel: string;
  resolved: ResolvedStat;
}

export const ModifierBreakdownDrawer: React.FC<ModifierBreakdownDrawerProps> = ({
  open,
  onClose,
  character,
  target,
  statLabel,
  resolved,
}) => {
  const addCharacterModifier = useCodexStore((s) => s.addCharacterModifier);
  const toggleCharacterModifier = useCodexStore((s) => s.toggleCharacterModifier);
  const removeCharacterModifier = useCodexStore((s) => s.removeCharacterModifier);

  const [label, setLabel] = useState('');
  const [stage, setStage] = useState<ModifierStage>('buff');
  const [value, setValue] = useState('2');

  const matchingMods = character.modifiers.filter((m) => m.target === target);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseInt(value, 10);
    if (Number.isNaN(numeric)) return;
    addCharacterModifier(character.id, {
      target,
      stage,
      value: numeric,
      label: label.trim() || (stage === 'override' ? 'Manueller Override' : 'Modifikator'),
      sourceType: stage === 'override' ? 'manual' : stage === 'buff' ? 'spell' : 'feat',
      enabled: true,
    });
    setLabel('');
  };

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title={`Modifier-Pipeline: ${statLabel}`}
      subtitle="Specific Beats General — [Basis] → [Set] → [Passiv] → [Buff] → [Override]"
    >
      <div className="flex flex-col gap-4">
        <div className="arcane-surface" style={{ padding: 14 }}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Aktueller Endwert
            </span>
            {resolved.hasOverride && <span className="badge badge-warning">Manueller Override aktiv</span>}
          </div>
          <div className="font-mono text-brass" style={{ fontSize: 32, fontWeight: 700, marginTop: 4 }}>
            {resolved.value}
          </div>
          <div className="text-xs text-muted" style={{ marginTop: 6 }}>
            {formatBreakdownSummary(resolved, statLabel)}
          </div>
        </div>

        <div>
          <div className="field-label">Berechnungskette (Transparente Pipeline)</div>
          <div className="flex flex-col gap-1">
            {resolved.breakdown.map((step, i) => (
              <div
                key={i}
                className="flex items-center justify-between"
                style={{
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--bg-surface-inset)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <span style={{ fontWeight: 500 }}>{step.label}</span>
                  <span className="badge" style={{ marginLeft: 8 }}>
                    {step.stage}
                  </span>
                </div>
                <span className="font-mono text-brass" style={{ fontWeight: 700 }}>
                  {step.formatted}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Active Custom Modifiers */}
        <div>
          <div className="field-label">Aktive Modifikatoren &amp; Overrides für „{statLabel}“</div>
          {matchingMods.length === 0 ? (
            <div className="text-xs text-muted">Noch keine benutzerdefinierten Modifikatoren angelegt.</div>
          ) : (
            <div className="flex flex-col gap-2">
              {matchingMods.map((mod) => (
                <div
                  key={mod.id}
                  className="flex items-center justify-between gap-2"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--bg-surface-inset)',
                    border: '1px solid var(--border-subtle)',
                    opacity: mod.enabled ? 1 : 0.5,
                  }}
                >
                  <label className="flex items-center gap-2" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={mod.enabled}
                      onChange={() => toggleCharacterModifier(character.id, mod.id)}
                    />
                    <span className="text-sm">{mod.label}</span>
                    <span className="badge">{mod.stage}</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-brass">
                      {mod.stage === 'override' ? `= ${mod.value}` : mod.stage === 'set' ? `→ ${mod.value}` : mod.value >= 0 ? `+${mod.value}` : mod.value}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => removeCharacterModifier(character.id, mod.id)}
                      aria-label="Modifikator entfernen"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add Modifier / Manual Override Form */}
        <form onSubmit={handleAdd} className="arcane-surface flex flex-col gap-3" style={{ padding: 14 }}>
          <div className="panel-title">
            <Sliders size={14} /> Neuen Modifikator oder Override hinzufügen
          </div>
          <div>
            <label className="field-label">Bezeichnung</label>
            <input
              className="input"
              placeholder="z. B. Schild des Glaubens, Deckung (+2), Hausregel..."
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="grid-2">
            <div>
              <label className="field-label">Pipeline-Stufe</label>
              <select
                className="select"
                value={stage}
                onChange={(e) => setStage(e.target.value as ModifierStage)}
              >
                <option value="passive">Passiv (Item / Talent)</option>
                <option value="buff">Aktiver Buff / Zauber</option>
                <option value="set">Set-Wert (z. B. Amulett → 19)</option>
                <option value="override">Manueller Override (Letztes Wort!)</option>
              </select>
            </div>
            <div>
              <label className="field-label">Wert (z. B. 2, -1 oder 19)</label>
              <input
                type="number"
                className="input font-mono"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Zur Pipeline hinzufügen
          </button>
        </form>
      </div>
    </SlideOverDrawer>
  );
};
