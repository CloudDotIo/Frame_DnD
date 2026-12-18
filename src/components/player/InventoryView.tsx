import React, { useState } from 'react';
import { Backpack, Coins, PackagePlus, Sparkles, Trash2 } from 'lucide-react';
import { audioEngine } from '../../engine/audioEngine';
import { calculateEncumbrance, resolveAbilityScore } from '../../engine/rulesEngine';
import { useCodexStore } from '../../store/useCodexStore';
import type { Character, ContainerType, CurrencyPouch, InventoryItem } from '../../types/dnd';

interface InventoryViewProps {
  character: Character;
}

const CONTAINERS: Array<{ id: ContainerType; label: string; hint: string }> = [
  { id: 'equipped', label: 'Angelegt', hint: 'Waffen, Rüstungen & aktive Magie' },
  { id: 'backpack', label: 'Rucksack', hint: 'Zählt zur Traglast' },
  { id: 'mount', label: 'Reittier / Wagen', hint: 'Zählt nicht zur eigenen Traglast' },
  { id: 'extradimensional', label: 'Nimmervoller Beutel', hint: 'Extradimensional (0 lb Traglast!)' },
];

export const InventoryView: React.FC<InventoryViewProps> = ({ character }) => {
  const updateCharacter = useCodexStore((s) => s.updateCharacter);
  const addInventoryItem = useCodexStore((s) => s.addInventoryItem);
  const updateInventoryItem = useCodexStore((s) => s.updateInventoryItem);
  const removeInventoryItem = useCodexStore((s) => s.removeInventoryItem);

  const [activeContainer, setActiveContainer] = useState<'all' | ContainerType>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<InventoryItem['category']>('gear');
  const [newContainer, setNewContainer] = useState<ContainerType>('backpack');
  const [newWeight, setNewWeight] = useState('2');
  const [newValue, setNewValue] = useState('10');
  const [newAttune, setNewAttune] = useState(false);
  const [newCharges, setNewCharges] = useState('0');
  const [newDesc, setNewDesc] = useState('');

  const strScore = resolveAbilityScore(character, 'str').value;
  const encumbrance = calculateEncumbrance(character.inventory.items, strScore);
  const attunedItems = character.inventory.items.filter((i) => i.requiresAttunement && i.attuned);

  const currency = character.inventory.currency;
  const totalGpValue =
    currency.pp * 10 + currency.gp + currency.ep * 0.5 + currency.sp * 0.1 + currency.cp * 0.01;

  const setCurrencyField = (key: keyof CurrencyPouch, raw: string) => {
    const val = Math.max(0, parseInt(raw, 10) || 0);
    void audioEngine.playSfx('coins');
    updateCharacter(character.id, (c) => ({
      ...c,
      inventory: {
        ...c.inventory,
        currency: { ...c.inventory.currency, [key]: val },
      },
    }));
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const maxCh = parseInt(newCharges, 10) || 0;
    addInventoryItem(character.id, {
      name: newName.trim(),
      category: newCategory,
      container: newContainer,
      quantity: 1,
      weightLb: Math.max(0, parseFloat(newWeight) || 0),
      valueGp: Math.max(0, parseFloat(newValue) || 0),
      requiresAttunement: newAttune,
      attuned: false,
      charges: maxCh > 0 ? { current: maxCh, max: maxCh } : undefined,
      description: newDesc.trim() || 'Abenteurer-Ausrüstung',
    });
    setNewName('');
    setNewDesc('');
    setShowAddForm(false);
  };

  const visibleItems = character.inventory.items.filter(
    (it) => activeContainer === 'all' || it.container === activeContainer
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Top Row: Currency Pouch, Attunement (3 Slots) & Optional Encumbrance */}
      <div className="grid-3">
        {/* Currency Pouch */}
        <section className="arcane-surface" style={{ padding: 14 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
            <span className="panel-title">
              <Coins size={14} /> Währungsbörse
            </span>
            <span className="badge badge-brass font-mono">≈ {totalGpValue.toFixed(1)} GM</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
            {(
              [
                ['cp', 'KM'],
                ['sp', 'SM'],
                ['ep', 'EM'],
                ['gp', 'GM'],
                ['pp', 'PM'],
              ] as const
            ).map(([k, lbl]) => (
              <div key={k} style={{ textAlign: 'center' }}>
                <label className="text-xs text-muted" style={{ display: 'block', marginBottom: 3 }}>
                  {lbl}
                </label>
                <input
                  type="number"
                  min={0}
                  className="input font-mono"
                  style={{ padding: '4px 4px', textAlign: 'center', fontSize: 12.5 }}
                  value={currency[k]}
                  onChange={(e) => setCurrencyField(k, e.target.value)}
                />
              </div>
            ))}
          </div>
        </section>

        {/* Attunement Tracker (3 Slots) */}
        <section className="arcane-surface" style={{ padding: 14 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
            <span className="panel-title">
              <Sparkles size={14} className="text-arcane" /> Einstimmung (Attunement)
            </span>
            <span className="badge badge-arcane font-mono">{attunedItems.length} / 3</span>
          </div>
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((slot) => {
              const item = attunedItems[slot];
              return (
                <div
                  key={slot}
                  className="flex items-center justify-between text-xs"
                  style={{
                    padding: '5px 9px',
                    borderRadius: 6,
                    background: 'var(--bg-surface-inset)',
                    border: `1px solid ${item ? 'var(--accent-arcane)' : 'var(--border-subtle)'}`,
                  }}
                >
                  <span>{item ? item.name : `Freier Einstimmungs-Slot #${slot + 1}`}</span>
                  {item && <span className="text-arcane">◆</span>}
                </div>
              );
            })}
          </div>
        </section>

        {/* Optional Toggleable Encumbrance */}
        <section className="arcane-surface" style={{ padding: 14 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
            <span className="panel-title">
              <Backpack size={14} /> Traglast
            </span>
            <label className="flex items-center gap-1 text-xs" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={character.inventory.encumbranceEnabled}
                onChange={(e) =>
                  updateCharacter(character.id, (c) => ({
                    ...c,
                    inventory: { ...c.inventory, encumbranceEnabled: e.target.checked },
                  }))
                }
              />
              Aktiv
            </label>
          </div>
          {character.inventory.encumbranceEnabled ? (
            <>
              <div className="flex items-baseline justify-between font-mono" style={{ marginBottom: 6 }}>
                <strong style={{ fontSize: 18 }}>{encumbrance.carriedLb} lb</strong>
                <span className="text-xs text-muted">Limit: {encumbrance.capacityLb} lb (STR × 15)</span>
              </div>
              <div className="hp-bar-track" style={{ height: 10 }}>
                <div
                  className="hp-bar-fill"
                  style={{
                    width: `${Math.min(100, (encumbrance.carriedLb / Math.max(1, encumbrance.capacityLb)) * 100)}%`,
                    background:
                      encumbrance.status === 'overloaded'
                        ? 'var(--danger)'
                        : encumbrance.status === 'encumbered'
                          ? 'var(--warning)'
                          : 'var(--accent-brass)',
                  }}
                />
              </div>
              <div className="text-xs text-muted" style={{ marginTop: 6 }}>
                Status:{' '}
                <strong
                  className={
                    encumbrance.status === 'overloaded'
                      ? 'text-danger'
                      : encumbrance.status === 'encumbered'
                        ? 'text-brass'
                        : 'text-success'
                  }
                >
                  {encumbrance.status === 'overloaded'
                    ? 'Überladen (Bewegung stark eingeschränkt)'
                    : encumbrance.status === 'encumbered'
                      ? 'Belastet (-10 ft optional)'
                      : 'Normal (Nimmervoller Beutel ignoriert)'}
                </strong>
              </div>
            </>
          ) : (
            <div className="text-xs text-muted">
              Traglast-Tracking ist deaktiviert (Hausregel). Alle Container bleiben frei organisierbar.
            </div>
          )}
        </section>
      </div>

      {/* Container Tabs & Item List */}
      <section className="arcane-surface">
        <div className="panel-header flex-wrap">
          <div className="segmented-control">
            <button
              type="button"
              className={`segmented-btn ${activeContainer === 'all' ? 'active' : ''}`}
              onClick={() => setActiveContainer('all')}
            >
              Alle ({character.inventory.items.length})
            </button>
            {CONTAINERS.map((c) => {
              const count = character.inventory.items.filter((i) => i.container === c.id).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`segmented-btn ${activeContainer === c.id ? 'active' : ''}`}
                  onClick={() => setActiveContainer(c.id)}
                  title={c.hint}
                >
                  {c.label} ({count})
                </button>
              );
            })}
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowAddForm(!showAddForm)}>
            <PackagePlus size={14} /> Gegenstand hinzufügen
          </button>
        </div>

        <div className="panel-body flex flex-col gap-3">
          {showAddForm && (
            <form
              onSubmit={handleAddItem}
              className="flex flex-col gap-3"
              style={{
                padding: 14,
                borderRadius: 8,
                background: 'var(--bg-surface-inset)',
                border: '1px solid var(--border-hover)',
              }}
            >
              <div className="grid-3">
                <div>
                  <label className="field-label">Name</label>
                  <input
                    className="input"
                    required
                    placeholder="z. B. Heiltrank, Stab des Feuers..."
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label">Kategorie</label>
                  <select
                    className="select"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as InventoryItem['category'])}
                  >
                    <option value="weapon">Waffe</option>
                    <option value="armor">Rüstung</option>
                    <option value="magic">Magischer Gegenstand</option>
                    <option value="consumable">Verbrauchsgegenstand</option>
                    <option value="gear">Ausrüstung</option>
                    <option value="treasure">Schatz</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Container</label>
                  <select
                    className="select"
                    value={newContainer}
                    onChange={(e) => setNewContainer(e.target.value as ContainerType)}
                  >
                    {CONTAINERS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid-3">
                <div>
                  <label className="field-label">Gewicht (lb)</label>
                  <input type="number" step="0.1" className="input font-mono" value={newWeight} onChange={(e) => setNewWeight(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">Wert (GM)</label>
                  <input type="number" className="input font-mono" value={newValue} onChange={(e) => setNewValue(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">Magische Ladungen (0 = keine)</label>
                  <input type="number" min={0} className="input font-mono" value={newCharges} onChange={(e) => setNewCharges(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 240 }}
                  placeholder="Beschreibung / Effekte..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                />
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={newAttune} onChange={(e) => setNewAttune(e.target.checked)} />
                  Einstimmung nötig
                </label>
                <button type="submit" className="btn btn-sm btn-primary">
                  Speichern
                </button>
              </div>
            </form>
          )}

          {visibleItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between flex-wrap gap-3"
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'var(--bg-surface-inset)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="flex items-center gap-2 flex-wrap">
                  <strong style={{ fontSize: 14 }}>{item.name}</strong>
                  <span className="badge">{CONTAINERS.find((c) => c.id === item.container)?.label}</span>
                  {item.requiresAttunement && (
                    <button
                      type="button"
                      className={`btn btn-xs ${item.attuned ? 'btn-arcane' : ''}`}
                      onClick={() => {
                        if (!item.attuned && attunedItems.length >= 3) return;
                        updateInventoryItem(character.id, item.id, { attuned: !item.attuned });
                      }}
                    >
                      {item.attuned ? '◆ Eingestimmt' : 'Einstimmen'}
                    </button>
                  )}
                </div>
                <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                  {item.description}
                </div>
              </div>

              {/* Charges Tracker */}
              {item.charges && (
                <div className="flex items-center gap-1">
                  <span className="text-xs text-muted">Ladungen:</span>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() =>
                      updateInventoryItem(character.id, item.id, {
                        charges: { ...item.charges!, current: Math.max(0, item.charges!.current - 1) },
                      })
                    }
                  >
                    −
                  </button>
                  <span className="font-mono text-arcane" style={{ minWidth: 36, textAlign: 'center', fontWeight: 700 }}>
                    {item.charges.current}/{item.charges.max}
                  </span>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() =>
                      updateInventoryItem(character.id, item.id, {
                        charges: {
                          ...item.charges!,
                          current: Math.min(item.charges!.max, item.charges!.current + 1),
                        },
                      })
                    }
                  >
                    +
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <select
                  aria-label={`Container für ${item.name}`}
                  className="select text-xs"
                  style={{ width: 'auto', padding: '4px 6px' }}
                  value={item.container}
                  onChange={(e) =>
                    updateInventoryItem(character.id, item.id, {
                      container: e.target.value as ContainerType,
                    })
                  }
                >
                  {CONTAINERS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-mono text-muted">
                  ×{item.quantity} · {item.weightLb * item.quantity} lb
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs text-danger"
                  onClick={() => removeInventoryItem(character.id, item.id)}
                  aria-label={`${item.name} löschen`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
