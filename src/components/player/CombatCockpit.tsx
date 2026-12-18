import React, { useState } from 'react';
import {
  AlertTriangle,
  Coffee,
  Crosshair,
  Flame,
  Heart,
  Moon,
  Plus,
  Shield,
  Skull,
  Sliders,
  Sparkles,
  Swords,
  Wind,
  Zap,
} from 'lucide-react';
import { SRD_CONDITIONS } from '../../data/srdData';
import { doubleFormulaForCrit } from '../../engine/diceEngine';
import { formatBreakdownSummary, formatSigned } from '../../engine/modifierPipeline';
import {
  ABILITY_LABELS,
  getProficiencyBonus,
  getTotalLevel,
  resolveAbilityModifier,
  resolveAbilityScore,
  resolveArmorClass,
  resolveInitiative,
  resolvePassiveSkill,
  resolveSavingThrow,
  resolveSkill,
  resolveSpeed,
  resolveSpellAttackBonus,
  resolveSpellSaveDc,
  SKILL_DEFINITIONS,
} from '../../engine/rulesEngine';
import { useCodexStore } from '../../store/useCodexStore';
import type { AbilityKey, ActionCategory, Character, ResolvedStat } from '../../types/dnd';
import { ModifierBreakdownDrawer } from './ModifierBreakdownDrawer';

interface CombatCockpitProps {
  character: Character;
}

export const CombatCockpit: React.FC<CombatCockpitProps> = ({ character }) => {
  const performRoll = useCodexStore((s) => s.performRoll);
  const applyCharacterHpDelta = useCodexStore((s) => s.applyCharacterHpDelta);
  const setCharacterTempHp = useCodexStore((s) => s.setCharacterTempHp);
  const shortRestCharacter = useCodexStore((s) => s.shortRestCharacter);
  const longRestCharacter = useCodexStore((s) => s.longRestCharacter);
  const rollDeathSave = useCodexStore((s) => s.rollDeathSave);
  const toggleCondition = useCodexStore((s) => s.toggleCondition);
  const updateCharacter = useCodexStore((s) => s.updateCharacter);
  const spells = useCodexStore((s) => s.spells);

  const [hpInput, setHpInput] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | ActionCategory>('all');
  const [inspector, setInspector] = useState<{ target: string; label: string; resolved: ResolvedStat } | null>(null);
  const [selectedConditionInfo, setSelectedConditionInfo] = useState<string | null>(null);

  const totalLevel = getTotalLevel(character.classes);
  const pb = getProficiencyBonus(totalLevel);
  const ac = resolveArmorClass(character);
  const init = resolveInitiative(character);
  const speed = resolveSpeed(character);
  const spellDc = resolveSpellSaveDc(character);
  const spellAtk = resolveSpellAttackBonus(character);

  const hpPct = Math.max(0, Math.min(100, (character.hp.current / Math.max(1, character.hp.max)) * 100));
  const tempPct = Math.max(0, Math.min(40, (character.hp.temp / Math.max(1, character.hp.max)) * 100));
  const isCriticalHp = hpPct <= 25 && character.hp.current > 0;
  const isUnconscious = character.hp.current === 0;

  const concentratingSpell = character.spellcasting.concentratingOnSpellId
    ? spells.find((sp) => sp.id === character.spellcasting.concentratingOnSpellId)
    : null;

  const handleHpDeltaSubmit = (sign: 1 | -1) => {
    const raw = parseInt(hpInput.trim(), 10);
    if (Number.isNaN(raw) || raw === 0) return;
    // Allow user to type "-12" directly or use Damage/Heal button
    const delta = hpInput.trim().startsWith('-') || hpInput.trim().startsWith('+') ? raw : sign * Math.abs(raw);
    applyCharacterHpDelta(character.id, delta, delta < 0 ? 'Schaden' : 'Heilung');
    setHpInput('');
  };

  const handleRollAttack = (atk: Character['attacks'][number]) => {
    const mod = resolveAbilityModifier(character, atk.ability);
    const hitBonus = mod + (atk.proficient ? pb : 0) + atk.attackBonusExtra;
    const hitRoll = performRoll(`1d20${formatSigned(hitBonus)}`, {
      label: `Angriff: ${atk.name}`,
      rollerName: character.name,
      critThreshold: atk.critThreshold ?? 20,
    });
    if (hitRoll.isCrit) {
      const critFormula = doubleFormulaForCrit(atk.damageFormula);
      performRoll(critFormula, {
        label: `KRITISCHER SCHADEN: ${atk.name} (${atk.damageType})`,
        rollerName: character.name,
      });
    }
  };

  const handleRollDamage = (atk: Character['attacks'][number], crit = false) => {
    const formula = crit ? doubleFormulaForCrit(atk.damageFormula) : atk.damageFormula;
    performRoll(formula, {
      label: `${crit ? 'KRIT-Schaden' : 'Schaden'}: ${atk.name} (${atk.damageType})`,
      rollerName: character.name,
    });
  };

  const adjustResource = (resId: string, delta: number) => {
    updateCharacter(character.id, (c) => ({
      ...c,
      classResources: c.classResources.map((r) =>
        r.id === resId ? { ...r, current: Math.max(0, Math.min(r.max, r.current + delta)) } : r
      ),
    }));
  };

  const filteredAttacks = character.attacks.filter(
    (a) => actionFilter === 'all' || a.actionType === actionFilter
  );

  const filteredResources = character.classResources.filter(
    (r) => actionFilter === 'all' || (r.actionType ?? 'other') === actionFilter
  );

  const passivePer = resolvePassiveSkill(character, 'perception');
  const passiveInv = resolvePassiveSkill(character, 'investigation');
  const passiveIns = resolvePassiveSkill(character, 'insight');

  const conditionDetails = selectedConditionInfo
    ? SRD_CONDITIONS.find((c) => c.id === selectedConditionInfo)
    : null;

  return (
    <div className="folio-grid">
      {/* LEFT COLUMN: ABILITIES, SAVES & SKILLS (Zero-Friction Clickable!) */}
      <div className="flex flex-col gap-3">
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">Attribute</h2>
            <span className="badge badge-brass font-mono">ÜB +{pb}</span>
          </div>
          <div className="panel-body">
            <div className="ability-grid">
              {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((key) => {
                const scoreRes = resolveAbilityScore(character, key);
                const mod = resolveAbilityModifier(character, key);
                return (
                  <div
                    key={key}
                    className="ability-tile"
                    title={`${formatBreakdownSummary(scoreRes, ABILITY_LABELS[key].de)} — Klick würfelt Probe`}
                    onClick={() =>
                      performRoll(`1d20${formatSigned(mod)}`, {
                        label: `${ABILITY_LABELS[key].de}-Probe`,
                        rollerName: character.name,
                      })
                    }
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        performRoll(`1d20${formatSigned(mod)}`, {
                          label: `${ABILITY_LABELS[key].de}-Probe`,
                          rollerName: character.name,
                        });
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{
                        position: 'absolute',
                        top: 3,
                        right: 3,
                        padding: 2,
                        border: 'none',
                        opacity: scoreRes.hasOverride ? 1 : 0.45,
                        color: scoreRes.hasOverride ? 'var(--warning)' : 'inherit',
                      }}
                      title="Modifier-Pipeline / Override öffnen"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspector({ target: key, label: ABILITY_LABELS[key].de, resolved: scoreRes });
                      }}
                    >
                      <Sliders size={11} />
                    </button>
                    <span className="ability-label">{ABILITY_LABELS[key].short}</span>
                    <span className="ability-mod">{formatSigned(mod)}</span>
                    <span className="ability-score">{scoreRes.value}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Saving Throws */}
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">Rettungswürfe</h2>
            <span className="text-xs text-muted">Klick = d20</span>
          </div>
          <div className="panel-body" style={{ padding: '8px 10px' }}>
            <div className="grid-2" style={{ gap: 4 }}>
              {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((key) => {
                const saveRes = resolveSavingThrow(character, key);
                const isProf = character.savingThrowProficiencies.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    className="roll-row"
                    title={formatBreakdownSummary(saveRes, `${ABILITY_LABELS[key].short}-Save`)}
                    onClick={() =>
                      performRoll(`1d20${formatSigned(saveRes.value)}`, {
                        label: `${ABILITY_LABELS[key].de}-Rettungswurf`,
                        rollerName: character.name,
                      })
                    }
                  >
                    <span className="flex items-center gap-2 text-xs">
                      <span className={`prof-pip ${isProf ? 'proficient' : ''}`} />
                      <span>{ABILITY_LABELS[key].short}</span>
                    </span>
                    <span className="font-mono text-brass" style={{ fontWeight: 600 }}>
                      {formatSigned(saveRes.value)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Passive Senses */}
        <section className="arcane-surface" style={{ padding: '10px 12px' }}>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted">Pass. Wahrn.</span>
            <strong className="font-mono text-brass">{passivePer}</strong>
            <span className="text-muted">Nachf.</span>
            <strong className="font-mono">{passiveInv}</strong>
            <span className="text-muted">Motiv</span>
            <strong className="font-mono">{passiveIns}</strong>
          </div>
        </section>

        {/* Skills */}
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">Fertigkeiten</h2>
            <span className="text-xs text-muted">● ÜB · ◆ Exp</span>
          </div>
          <div className="panel-body" style={{ padding: '6px 8px', maxHeight: 420, overflowY: 'auto' }}>
            {SKILL_DEFINITIONS.map((sk) => {
              const res = resolveSkill(character, sk.key);
              const prof = character.skillProficiencies[sk.key] ?? 'none';
              return (
                <button
                  key={sk.key}
                  type="button"
                  className="roll-row"
                  title={formatBreakdownSummary(res, sk.de)}
                  onClick={() =>
                    performRoll(`1d20${formatSigned(res.value)}`, {
                      label: `${sk.de} (${ABILITY_LABELS[sk.ability].short})`,
                      rollerName: character.name,
                    })
                  }
                >
                  <span className="flex items-center gap-2 text-xs" style={{ minWidth: 0 }}>
                    <span className={`prof-pip ${prof !== 'none' ? prof : ''}`} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {sk.de}
                    </span>
                    <span className="text-muted" style={{ fontSize: 10 }}>
                      ({ABILITY_LABELS[sk.ability].short})
                    </span>
                  </span>
                  <span className="font-mono" style={{ fontWeight: 600, color: prof !== 'none' ? 'var(--accent-brass)' : undefined }}>
                    {formatSigned(res.value)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* CENTER COLUMN: VITAL STATS, HP DELTA, RESTS, ACTION ECONOMY & ATTACKS */}
      <div className="flex flex-col gap-3">
        {/* Vital Stats Row (AC, Initiative, Speed, Spell DC/Atk) with Modifier Pipeline Tooltips */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))', gap: 10 }}>
          <div
            className="arcane-surface arcane-surface-interactive"
            style={{ padding: 12, textAlign: 'center', cursor: 'pointer' }}
            title={`${formatBreakdownSummary(ac, 'Rüstungsklasse')} — Klick für Pipeline & Override`}
            onClick={() => setInspector({ target: 'ac', label: 'Rüstungsklasse (RK)', resolved: ac })}
          >
            <div className="flex items-center justify-between text-xs text-muted">
              <Shield size={13} className="text-brass" />
              <span>RK</span>
              <Sliders size={11} />
            </div>
            <div className="font-mono text-brass" style={{ fontSize: 28, fontWeight: 700, marginTop: 2 }}>
              {ac.value}
            </div>
            <div className="text-xs text-muted" style={{ fontSize: 10.5 }}>
              {ac.hasOverride ? 'Override aktiv' : character.armorConfig.hasShield ? '+ Schild' : 'Pipeline'}
            </div>
          </div>

          <div
            className="arcane-surface arcane-surface-interactive"
            style={{ padding: 12, textAlign: 'center', cursor: 'pointer' }}
            title={`${formatBreakdownSummary(init, 'Initiative')} — Klick würfelt Initiative`}
            onClick={() =>
              performRoll(`1d20${formatSigned(init.value)}`, {
                label: 'Initiative',
                rollerName: character.name,
              })
            }
          >
            <div className="flex items-center justify-between text-xs text-muted">
              <Zap size={13} className="text-arcane" />
              <span>Initiative</span>
              <button
                type="button"
                className="btn-ghost"
                style={{ border: 'none', padding: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setInspector({ target: 'init', label: 'Initiative', resolved: init });
                }}
                aria-label="Initiative Override"
              >
                <Sliders size={11} />
              </button>
            </div>
            <div className="font-mono" style={{ fontSize: 28, fontWeight: 700, marginTop: 2 }}>
              {formatSigned(init.value)}
            </div>
            <div className="text-xs text-muted" style={{ fontSize: 10.5 }}>Klick = Wurf</div>
          </div>

          <div
            className="arcane-surface arcane-surface-interactive"
            style={{ padding: 12, textAlign: 'center', cursor: 'pointer' }}
            title={`${formatBreakdownSummary(speed, 'Bewegungsrate')} — Klick für Override`}
            onClick={() => setInspector({ target: 'speed:walk', label: 'Bewegung (Gehen)', resolved: speed })}
          >
            <div className="flex items-center justify-between text-xs text-muted">
              <Wind size={13} className="text-brass" />
              <span>Bewegung</span>
              <Sliders size={11} />
            </div>
            <div className="font-mono" style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>
              {speed.value}<span className="text-xs text-muted"> ft</span>
            </div>
            <div className="text-xs text-muted" style={{ fontSize: 10.5 }}>
              {character.darkvisionFt > 0 ? `Dunkelsicht ${character.darkvisionFt} ft` : 'Normale Sicht'}
            </div>
          </div>

          {spellDc && spellAtk && (
            <div
              className="arcane-surface arcane-surface-interactive"
              style={{ padding: 12, textAlign: 'center', cursor: 'pointer' }}
              title={`${formatBreakdownSummary(spellDc, 'Zauber-SG')} | ${formatBreakdownSummary(spellAtk, 'Zauberangriff')}`}
              onClick={() =>
                performRoll(`1d20${formatSigned(spellAtk.value)}`, {
                  label: 'Zauberangriff',
                  rollerName: character.name,
                })
              }
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <Sparkles size={13} className="text-arcane" />
                <span>Zauber</span>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ border: 'none', padding: 0 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspector({ target: 'spell_dc', label: 'Zauber-Rettungswurf-SG', resolved: spellDc });
                  }}
                >
                  <Sliders size={11} />
                </button>
              </div>
              <div className="font-mono text-arcane" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                SG {spellDc.value}
              </div>
              <div className="text-xs font-mono text-muted">Angriff {formatSigned(spellAtk.value)}</div>
            </div>
          )}
        </div>

        {/* HP & Survival Card (Delta HP, Temp HP, Massive Damage, Death Saves, Rests) */}
        <section className={`arcane-surface ${isCriticalHp ? 'anim-critical' : ''}`}>
          <div className="panel-header">
            <div className="panel-title">
              <Heart size={14} className="text-danger" /> Trefferpunkte &amp; Überleben
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => shortRestCharacter(character.id)}
                title="Kurze Rast: Regeneriert Paktmagie & Kurze-Rast-Ressourcen"
              >
                <Coffee size={13} /> Kurze Rast
              </button>
              <button
                type="button"
                className="btn btn-xs btn-arcane"
                onClick={() => longRestCharacter(character.id)}
                title="Lange Rast: Volle TP, alle Zauberplätze, halbe Trefferwürfel"
              >
                <Moon size={13} /> Lange Rast
              </button>
            </div>
          </div>

          <div className="panel-body flex flex-col gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-baseline gap-2">
                <span
                  className="font-mono"
                  style={{
                    fontSize: 32,
                    fontWeight: 800,
                    color: isCriticalHp || isUnconscious ? 'var(--danger-bright)' : 'var(--text-primary)',
                  }}
                >
                  {character.hp.current}
                </span>
                <span className="font-mono text-muted" style={{ fontSize: 16 }}>
                  / {character.hp.max} TP
                </span>
                {character.hp.temp > 0 && (
                  <span className="badge badge-arcane font-mono">+{character.hp.temp} Temp</span>
                )}
              </div>

              {concentratingSpell && (
                <span className="badge badge-arcane">
                  <Sparkles size={11} /> Konzentration: {concentratingSpell.nameDe}
                </span>
              )}
            </div>

            {character.hp.massiveDamageWarning && (
              <div
                className="flex items-center gap-2 text-xs"
                style={{
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--danger-soft)',
                  border: '1px solid var(--danger)',
                  color: 'var(--danger-bright)',
                }}
              >
                <AlertTriangle size={15} />
                <strong>MASSIVER SCHADEN ERKANNT!</strong> Überzähliger Schaden erreichte Max-TP (5e Soforttod-Regel prüfen).
              </div>
            )}

            {/* Diegetic HP Bar */}
            <div className="hp-bar-track" aria-label={`Trefferpunkte ${character.hp.current} von ${character.hp.max}`}>
              <div
                className="hp-bar-fill"
                style={{
                  width: `${hpPct}%`,
                  background:
                    hpPct > 50
                      ? 'linear-gradient(90deg, #10b981, #34d399)'
                      : hpPct > 25
                        ? 'linear-gradient(90deg, #d97706, #f59e0b)'
                        : 'linear-gradient(90deg, #be123c, #e11d48)',
                }}
              />
              {tempPct > 0 && (
                <div
                  className="hp-bar-temp"
                  style={{ left: `${Math.min(100 - tempPct, hpPct)}%`, width: `${tempPct}%` }}
                />
              )}
            </div>

            {/* Delta HP Controls (Race-Condition-Safe!) */}
            <div className="flex items-center gap-2 flex-wrap">
              <input
                id="hp-delta-input"
                className="input font-mono"
                style={{ width: 112 }}
                placeholder="-12 / +8"
                value={hpInput}
                onChange={(e) => setHpInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleHpDeltaSubmit(-1);
                }}
              />
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => handleHpDeltaSubmit(-1)}
              >
                Schaden
              </button>
              <button
                type="button"
                className="btn btn-sm btn-arcane"
                onClick={() => handleHpDeltaSubmit(1)}
              >
                Heilen
              </button>

              <div className="flex items-center gap-1" style={{ marginLeft: 'auto' }}>
                <span className="text-xs text-muted">Temp-TP:</span>
                <input
                  type="number"
                  min={0}
                  aria-label="Temporäre Trefferpunkte"
                  className="input font-mono"
                  style={{ width: 64, padding: '4px 6px' }}
                  value={character.hp.temp}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    setCharacterTempHp(character.id, Number.isNaN(n) ? 0 : n);
                  }}
                />
              </div>
            </div>

            {/* Death Saves Tracker (prominent when 0 HP, also accessible anytime) */}
            <div
              className="flex items-center justify-between flex-wrap gap-2"
              style={{
                padding: '9px 11px',
                borderRadius: 8,
                background: isUnconscious ? 'var(--danger-soft)' : 'var(--bg-surface-inset)',
                border: `1px solid ${isUnconscious ? 'var(--danger)' : 'var(--border-subtle)'}`,
              }}
            >
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1" style={{ fontWeight: 600 }}>
                  <Skull size={14} className={isUnconscious ? 'text-danger' : 'text-muted'} /> Todesrettung
                </span>
                <span className="text-success font-mono">
                  Erfolge: {'●'.repeat(character.deathSaves.successes)}{'○'.repeat(3 - character.deathSaves.successes)}
                </span>
                <span className="text-danger font-mono">
                  Fehlschl.: {'●'.repeat(character.deathSaves.failures)}{'○'.repeat(3 - character.deathSaves.failures)}
                </span>
              </div>
              <button
                type="button"
                className={`btn btn-xs ${isUnconscious ? 'btn-danger' : ''}`}
                onClick={() => rollDeathSave(character.id)}
              >
                Death Save (d20)
              </button>
            </div>
          </div>
        </section>

        {/* Action Economy & Clickable Attack Cards (A.2.2) */}
        <section className="arcane-surface">
          <div className="panel-header" style={{ flexWrap: 'wrap' }}>
            <h2 className="panel-title">
              <Swords size={14} /> Aktions-Ökonomie &amp; Angriffe
            </h2>
            <div className="segmented-control">
              {(
                [
                  ['all', 'Alle'],
                  ['action', 'Aktion'],
                  ['bonus', 'Bonus'],
                  ['reaction', 'Reaktion'],
                  ['other', 'Sonstige'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`segmented-btn ${actionFilter === key ? 'active' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                  onClick={() => setActionFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="panel-body flex flex-col gap-3">
            {/* Attack Cards */}
            {filteredAttacks.map((atk) => {
              const mod = resolveAbilityModifier(character, atk.ability);
              const hitBonus = mod + (atk.proficient ? pb : 0) + atk.attackBonusExtra;
              return (
                <div
                  key={atk.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'var(--bg-surface-inset)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{atk.name}</div>
                      <div className="text-xs text-muted">
                        Reichweite: {atk.range} · {atk.properties.join(', ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary font-mono"
                        onClick={() => handleRollAttack(atk)}
                        title="Trefferwurf ausführen (würfelt bei Krit automatisch doppelten Schaden!)"
                      >
                        <Crosshair size={13} /> {formatSigned(hitBonus)}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm font-mono"
                        onClick={() => handleRollDamage(atk, false)}
                        title="Schaden würfeln"
                      >
                        {atk.damageFormula} {atk.damageType}
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost text-brass"
                        onClick={() => handleRollDamage(atk, true)}
                        title="Kritischen Schaden (2× Würfel) würfeln"
                      >
                        Krit
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Class Resources Tracker (Rage, Ki, Action Surge, Bardic Inspiration, etc.) */}
            {filteredResources.length > 0 && (
              <div className="flex flex-col gap-2" style={{ marginTop: 4 }}>
                <div className="field-label" style={{ marginBottom: 0 }}>
                  Klassen-Ressourcen
                </div>
                {filteredResources.map((res) => (
                  <div
                    key={res.id}
                    className="flex items-center justify-between gap-2"
                    style={{
                      padding: '9px 11px',
                      borderRadius: 8,
                      background: 'var(--bg-surface-inset)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span style={{ fontWeight: 600, fontSize: 13 }}>{res.name}</span>
                        <span className="badge">
                          {res.recharge === 'short' ? 'Kurze Rast' : 'Lange Rast'}
                        </span>
                      </div>
                      <div className="text-xs text-muted">{res.description}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => adjustResource(res.id, -1)}
                        disabled={res.current <= 0}
                      >
                        −
                      </button>
                      <span className="font-mono text-brass" style={{ minWidth: 42, textAlign: 'center', fontWeight: 700 }}>
                        {res.current}/{res.max}
                      </span>
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => adjustResource(res.id, 1)}
                        disabled={res.current >= res.max}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: CONDITIONS, ACTIVE BUFFS & HIT DICE */}
      <div className="flex flex-col gap-3">
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">
              <Flame size={14} /> Zustände &amp; Erschöpfung
            </h2>
            <span className="badge">{character.conditions.length} aktiv</span>
          </div>
          <div className="panel-body flex flex-col gap-3">
            <div className="flex flex-wrap gap-1">
              {SRD_CONDITIONS.map((cond) => {
                const active = character.conditions.find((c) => c.conditionId === cond.id);
                return (
                  <button
                    key={cond.id}
                    type="button"
                    className={`btn btn-xs ${active ? 'btn-danger' : ''}`}
                    onClick={() => {
                      if (cond.hasLevels) {
                        const nextLvl = active ? ((active.level ?? 1) >= 6 ? 0 : (active.level ?? 1) + 1) : 1;
                        toggleCondition(character.id, cond.id, nextLvl);
                      } else {
                        toggleCondition(character.id, cond.id);
                      }
                      setSelectedConditionInfo(cond.id);
                    }}
                    title={cond.summary}
                  >
                    <span>{cond.nameDe}</span>
                    {active?.level ? <span className="font-mono">({active.level})</span> : null}
                  </button>
                );
              })}
            </div>

            {conditionDetails && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--bg-surface-inset)',
                  border: '1px solid var(--border-hover)',
                }}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-brass" style={{ fontSize: 13 }}>
                    {conditionDetails.nameDe} ({conditionDetails.nameEn})
                  </strong>
                  <span className="badge badge-warning">Regel-Hinweis</span>
                </div>
                <p className="text-xs text-muted" style={{ margin: '6px 0' }}>
                  {conditionDetails.summary}
                </p>
                <ul className="text-xs" style={{ margin: 0, paddingLeft: 16 }}>
                  {conditionDetails.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Active Modifiers / Buffs Summary */}
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">
              <Sliders size={14} /> Aktive Buffs &amp; Pipeline
            </h2>
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => setInspector({ target: 'ac', label: 'Rüstungsklasse (RK)', resolved: ac })}
            >
              + Buff / Override
            </button>
          </div>
          <div className="panel-body flex flex-col gap-2">
            {character.modifiers.length === 0 ? (
              <div className="text-xs text-muted">
                Keine aktiven Buffs oder Overrides. Klicke auf das Regler-Symbol bei RK, Attributen oder Initiative für die transparente Pipeline.
              </div>
            ) : (
              character.modifiers.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between text-xs"
                  style={{
                    padding: '6px 9px',
                    borderRadius: 6,
                    background: 'var(--bg-surface-inset)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <span>
                    <strong>{m.label}</strong> <span className="text-muted">({m.target})</span>
                  </span>
                  <span className="badge badge-brass font-mono">
                    {m.stage === 'override' ? `=${m.value}` : formatSigned(m.value)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Hit Dice Quick Roller */}
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">Trefferwürfel (Hit Dice)</h2>
          </div>
          <div className="panel-body flex flex-col gap-2">
            {Object.entries(character.hitDice).map(([dieStr, info]) => {
              const die = Number(dieStr);
              const remaining = Math.max(0, info.total - info.used);
              const conMod = resolveAbilityModifier(character, 'con');
              return (
                <div key={die} className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm">
                    d{die}: <strong className="text-brass">{remaining}</strong> / {info.total}
                  </span>
                  <button
                    type="button"
                    className="btn btn-xs btn-arcane"
                    disabled={remaining <= 0}
                    onClick={() => {
                      const roll = performRoll(`1d${die}${formatSigned(conMod)}`, {
                        label: `Trefferwürfel (Kurze Rast d${die})`,
                        rollerName: character.name,
                      });
                      const heal = Math.max(1, roll.total);
                      updateCharacter(character.id, (c) => ({
                        ...c,
                        hitDice: {
                          ...c.hitDice,
                          [die]: { ...c.hitDice[die], used: c.hitDice[die].used + 1 },
                        },
                      }));
                      applyCharacterHpDelta(character.id, heal, `Trefferwürfel d${die}`);
                    }}
                  >
                    1× d{die}{formatSigned(conMod)} heilen
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Modifier Breakdown & Manual Override Slide-Over Drawer */}
      {inspector && (
        <ModifierBreakdownDrawer
          open={Boolean(inspector)}
          onClose={() => setInspector(null)}
          character={character}
          target={inspector.target}
          statLabel={inspector.label}
          resolved={inspector.resolved}
        />
      )}
    </div>
  );
};
