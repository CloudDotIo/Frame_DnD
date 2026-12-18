import React, { useMemo, useState } from 'react';
import { BookOpen, Filter, Flame, Sparkles, Wand2, XCircle } from 'lucide-react';
import { ArcaneRuneIcon } from '../../data/rpgIcons';
import { formatSigned } from '../../engine/modifierPipeline';
import {
  calculatePreparedSpellLimit,
  computeMulticlassSpellSlots,
  getUpcastDamageFormula,
  resolveSavingThrow,
  resolveSpellAttackBonus,
  resolveSpellSaveDc,
} from '../../engine/rulesEngine';
import { useCodexStore } from '../../store/useCodexStore';
import type { Character, Spell } from '../../types/dnd';

interface GrimoireViewProps {
  character: Character;
}

export const GrimoireView: React.FC<GrimoireViewProps> = ({ character }) => {
  const spells = useCodexStore((s) => s.spells);
  const toggleSpellSlot = useCodexStore((s) => s.toggleSpellSlot);
  const spendSpellSlot = useCodexStore((s) => s.spendSpellSlot);
  const setConcentration = useCodexStore((s) => s.setConcentration);
  const togglePreparedSpell = useCodexStore((s) => s.togglePreparedSpell);
  const performRoll = useCodexStore((s) => s.performRoll);
  const postChatMessage = useCodexStore((s) => s.postChatMessage);
  const updateCharacter = useCodexStore((s) => s.updateCharacter);

  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [onlyConcentration, setOnlyConcentration] = useState(false);
  const [onlyRitual, setOnlyRitual] = useState(false);
  const [onlyKnown, setOnlyKnown] = useState(false);
  const [upcastSelection, setUpcastSelection] = useState<Record<string, number>>({});

  const computedSlots = computeMulticlassSpellSlots(character.classes);
  const spellDc = resolveSpellSaveDc(character);
  const spellAtk = resolveSpellAttackBonus(character);
  const preparedLimit = calculatePreparedSpellLimit(character);
  const conSave = resolveSavingThrow(character, 'con');

  const activeConcSpell = character.spellcasting.concentratingOnSpellId
    ? spells.find((sp) => sp.id === character.spellcasting.concentratingOnSpellId)
    : null;

  const filteredSpells = useMemo(() => {
    const q = search.trim().toLowerCase();
    return spells
      .filter((sp) => {
        if (onlyKnown && !character.spellcasting.knownSpellIds.includes(sp.id)) return false;
        if (levelFilter !== 'all' && sp.level !== Number(levelFilter)) return false;
        if (schoolFilter !== 'all' && sp.school !== schoolFilter) return false;
        if (onlyConcentration && !sp.concentration) return false;
        if (onlyRitual && !sp.ritual) return false;
        if (
          q &&
          !sp.nameDe.toLowerCase().includes(q) &&
          !sp.name.toLowerCase().includes(q) &&
          !sp.description.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.level - b.level || a.nameDe.localeCompare(b.nameDe));
  }, [spells, search, levelFilter, schoolFilter, onlyConcentration, onlyRitual, onlyKnown, character.spellcasting.knownSpellIds]);

  const maxAvailableSlotLevel = Math.max(
    computedSlots.pactSlotLevel,
    ...Object.entries(computedSlots.slotsByLevel)
      .filter(([, count]) => count > 0)
      .map(([lvl]) => Number(lvl)),
    1
  );

  const handleCastSpell = (spell: Spell, usePact = false) => {
    const castLevel = spell.level === 0 ? 0 : Math.max(spell.level, upcastSelection[spell.id] ?? spell.level);
    if (spell.level > 0) {
      spendSpellSlot(character.id, castLevel, usePact);
    }
    if (spell.concentration) {
      setConcentration(character.id, spell.id);
    }

    if (spell.attackRoll && spellAtk) {
      performRoll(`1d20${formatSigned(spellAtk.value)}`, {
        label: `Zauberangriff: ${spell.nameDe}`,
        rollerName: character.name,
      });
    }

    const dmgFormula = getUpcastDamageFormula(spell, castLevel);
    if (dmgFormula) {
      performRoll(dmgFormula, {
        label: `${spell.nameDe} (Grad ${castLevel} · ${spell.damageType ?? 'Effekt'})`,
        rollerName: character.name,
      });
    } else {
      postChatMessage(
        `✨ ${character.name} wirkt ${spell.nameDe}${castLevel > 0 ? ` (Grad ${castLevel})` : ''}: ${spell.description}`,
        'system'
      );
    }
  };

  const toggleLearnSpell = (spellId: string) => {
    updateCharacter(character.id, (c) => {
      const has = c.spellcasting.knownSpellIds.includes(spellId);
      return {
        ...c,
        spellcasting: {
          ...c.spellcasting,
          knownSpellIds: has
            ? c.spellcasting.knownSpellIds.filter((id) => id !== spellId)
            : [...c.spellcasting.knownSpellIds, spellId],
        },
      };
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Concentration Watcher Banner */}
      {activeConcSpell && (
        <div
          className="arcane-surface flex items-center justify-between flex-wrap gap-3"
          style={{
            padding: '12px 16px',
            borderColor: 'var(--accent-arcane)',
            background: 'var(--accent-arcane-soft)',
          }}
        >
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-arcane" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>
                Konzentration aktiv: {activeConcSpell.nameDe}
              </div>
              <div className="text-xs text-muted">
                Bei HP-Verlust löst der Konzentrations-Wächter automatisch den KON-Rettungswurf (SG = max(10, ⌊Schaden/2⌋)) aus.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-arcane"
              onClick={() =>
                performRoll(`1d20${formatSigned(conSave.value)}`, {
                  label: `Konzentrationsprobe (${activeConcSpell.nameDe})`,
                  rollerName: character.name,
                })
              }
            >
              KON-Save ({formatSigned(conSave.value)})
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => setConcentration(character.id, null)}
            >
              <XCircle size={14} /> Beenden
            </button>
          </div>
        </div>
      )}

      {/* Interactive Glowing Rune Spell Slots & Warlock Pact Magic */}
      <section className="arcane-surface">
        <div className="panel-header flex-wrap">
          <div className="panel-title">
            <Wand2 size={15} className="text-arcane" /> Zauberplätze &amp; Paktmagie (Runen)
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {spellDc && <span className="badge badge-arcane font-mono">Zauber-SG {spellDc.value}</span>}
            {spellAtk && <span className="badge badge-brass font-mono">Angriff {formatSigned(spellAtk.value)}</span>}
            <span className="badge font-mono">
              Vorbereitet: {character.spellcasting.preparedSpellIds.length} / {preparedLimit}
            </span>
          </div>
        </div>
        <div className="panel-body flex flex-wrap gap-4">
          {computedSlots.effectiveCasterLevel === 0 && computedSlots.pactSlots === 0 ? (
            <div className="text-sm text-muted">
              Dieser Charakter besitzt aktuell keine regulären oder Pakt-Zauberplätze (Multiclass-Assistent im Tab „Charakter-Builder“ verfügbar).
            </div>
          ) : (
            <>
              {/* Standard / Multiclass Slots */}
              {Object.entries(computedSlots.slotsByLevel)
                .filter(([, max]) => max > 0)
                .map(([lvlStr, max]) => {
                  const lvl = Number(lvlStr);
                  const used = character.spellcasting.slotsUsed[lvl] ?? 0;
                  const remaining = Math.max(0, max - used);
                  return (
                    <div
                      key={lvl}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: 'var(--bg-surface-inset)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-3" style={{ marginBottom: 8 }}>
                        <span className="text-xs font-display text-brass">GRAD {lvl}</span>
                        <span className="text-xs font-mono text-muted">
                          {remaining}/{max}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        {Array.from({ length: max }, (_, idx) => {
                          const filled = idx < remaining;
                          return (
                            <button
                              key={idx}
                              type="button"
                              className={`rune-slot ${filled ? 'filled' : ''}`}
                              onClick={() => toggleSpellSlot(character.id, lvl, idx, false)}
                              title={`Grad-${lvl}-Zauberplatz ${filled ? 'verbrauchen' : 'wiederherstellen'}`}
                            >
                              <ArcaneRuneIcon size={16} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

              {/* Separate Warlock Pact Magic Slots */}
              {computedSlots.pactSlots > 0 && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'var(--accent-pact-soft)',
                    border: '1px solid color-mix(in srgb, var(--accent-pact) 45%, transparent)',
                  }}
                >
                  <div className="flex items-center justify-between gap-3" style={{ marginBottom: 8 }}>
                    <span className="text-xs font-display" style={{ color: 'var(--accent-pact)' }}>
                      PAKTMAGIE (GRAD {computedSlots.pactSlotLevel} · KURZE RAST)
                    </span>
                    <span className="text-xs font-mono">
                      {Math.max(0, computedSlots.pactSlots - character.spellcasting.pactSlotsUsed)}/
                      {computedSlots.pactSlots}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {Array.from({ length: computedSlots.pactSlots }, (_, idx) => {
                      const remaining = Math.max(
                        0,
                        computedSlots.pactSlots - character.spellcasting.pactSlotsUsed
                      );
                      const filled = idx < remaining;
                      return (
                        <button
                          key={idx}
                          type="button"
                          className={`rune-slot pact ${filled ? 'filled' : ''}`}
                          onClick={() => toggleSpellSlot(character.id, computedSlots.pactSlotLevel, idx, true)}
                          title="Paktmagie-Slot umschalten (erholt sich bei Kurzer Rast!)"
                        >
                          <ArcaneRuneIcon size={16} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Spell Library & Filters (A.3.2) */}
      <section className="arcane-surface">
        <div className="panel-header flex-wrap">
          <div className="panel-title">
            <BookOpen size={15} /> Zauber-Bibliothek &amp; Upcasting ({filteredSpells.length})
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              className="input"
              style={{ width: 200, padding: '5px 10px' }}
              placeholder="Zauber suchen..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="select"
              style={{ width: 'auto', padding: '5px 9px' }}
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
            >
              <option value="all">Alle Grade</option>
              <option value="0">Zaubertricks (0)</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
                <option key={l} value={l}>
                  Grad {l}
                </option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: 'auto', padding: '5px 9px' }}
              value={schoolFilter}
              onChange={(e) => setSchoolFilter(e.target.value)}
            >
              <option value="all">Alle Schulen</option>
              {[
                'Abjuration',
                'Conjuration',
                'Divination',
                'Enchantment',
                'Evocation',
                'Illusion',
                'Necromancy',
                'Transmutation',
              ].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={`btn btn-xs ${onlyKnown ? 'btn-primary' : ''}`}
              onClick={() => setOnlyKnown(!onlyKnown)}
            >
              <Filter size={12} /> Mein Grimoire
            </button>
            <button
              type="button"
              className={`btn btn-xs ${onlyConcentration ? 'btn-arcane' : ''}`}
              onClick={() => setOnlyConcentration(!onlyConcentration)}
            >
              Konzentration
            </button>
            <button
              type="button"
              className={`btn btn-xs ${onlyRitual ? 'btn-brass' : ''}`}
              onClick={() => setOnlyRitual(!onlyRitual)}
            >
              Ritual
            </button>
          </div>
        </div>

        <div className="panel-body grid-2">
          {filteredSpells.map((spell) => {
            const isKnown = character.spellcasting.knownSpellIds.includes(spell.id);
            const isPrepared = character.spellcasting.preparedSpellIds.includes(spell.id);
            const selectedCastLevel = Math.max(spell.level, upcastSelection[spell.id] ?? spell.level);
            const scaledFormula = getUpcastDamageFormula(spell, selectedCastLevel);

            return (
              <div
                key={spell.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--bg-surface-inset)',
                  border: `1px solid ${isPrepared ? 'var(--border-hover)' : 'var(--border-subtle)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                      {spell.nameDe}{' '}
                      <span className="text-xs text-muted" style={{ fontWeight: 400 }}>
                        ({spell.name})
                      </span>
                    </div>
                    <div className="text-xs text-muted">
                      {spell.level === 0 ? 'Zaubertrick' : `Grad ${spell.level}`} · {spell.school} ·{' '}
                      {spell.castingTime} · {spell.range}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {spell.concentration && <span className="badge badge-arcane">K</span>}
                    {spell.ritual && <span className="badge badge-brass">R</span>}
                  </div>
                </div>

                <p className="text-xs" style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {spell.description}
                </p>

                <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginTop: 'auto', paddingTop: 4 }}>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className={`btn btn-xs ${isKnown ? 'btn-primary' : ''}`}
                      onClick={() => toggleLearnSpell(spell.id)}
                    >
                      {isKnown ? 'Bekannt' : '+ Lernen'}
                    </button>
                    {spell.level > 0 && (
                      <button
                        type="button"
                        className={`btn btn-xs ${isPrepared ? 'btn-arcane' : ''}`}
                        onClick={() => togglePreparedSpell(character.id, spell.id)}
                      >
                        {isPrepared ? '✓ Vorbereitet' : 'Vorbereiten'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {spell.level > 0 && spell.upcastDicePerLevel && (
                      <select
                        aria-label={`Upcast Grad für ${spell.nameDe}`}
                        className="select font-mono"
                        style={{ width: 'auto', padding: '3px 7px', fontSize: 11.5 }}
                        value={selectedCastLevel}
                        onChange={(e) =>
                          setUpcastSelection((prev) => ({
                            ...prev,
                            [spell.id]: Number(e.target.value),
                          }))
                        }
                      >
                        {Array.from({ length: Math.max(1, 9 - spell.level + 1) }, (_, idx) => spell.level + idx)
                          .filter((lvl) => lvl <= Math.max(maxAvailableSlotLevel, spell.level + 2))
                          .map((lvl) => (
                            <option key={lvl} value={lvl}>
                              Grad {lvl}
                            </option>
                          ))}
                      </select>
                    )}

                    <button
                      type="button"
                      className="btn btn-xs btn-arcane"
                      onClick={() => handleCastSpell(spell, false)}
                    >
                      <Flame size={12} /> Wirken{scaledFormula ? ` (${scaledFormula})` : ''}
                    </button>

                    {computedSlots.pactSlots > 0 &&
                      spell.level > 0 &&
                      spell.level <= computedSlots.pactSlotLevel && (
                        <button
                          type="button"
                          className="btn btn-xs"
                          style={{ borderColor: 'var(--accent-pact)', color: 'var(--accent-pact)' }}
                          onClick={() => handleCastSpell(spell, true)}
                          title="Über Warlock-Paktmagie wirken"
                        >
                          Pakt
                        </button>
                      )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
