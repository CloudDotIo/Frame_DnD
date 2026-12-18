import React, { useState } from 'react';
import { ArrowUpCircle, Dices, Sparkles, UserPlus } from 'lucide-react';
import { SRD_BACKGROUNDS, SRD_CLASSES, SRD_SPECIES } from '../../data/srdData';
import { evaluateDiceRoll, rollAbilityArray4d6dl1 } from '../../engine/diceEngine';
import {
  ABILITY_LABELS,
  calculatePointBuySpent,
  computeMulticlassSpellSlots,
  getAbilityModifier,
  getTotalLevel,
  STANDARD_ARRAY,
} from '../../engine/rulesEngine';
import { useCodexStore } from '../../store/useCodexStore';
import type { AbilityKey, Character, RulesetVersion, SkillKey } from '../../types/dnd';

interface CharacterWizardProps {
  activeCharacter: Character;
}

export const CharacterWizard: React.FC<CharacterWizardProps> = ({ activeCharacter }) => {
  const addCharacter = useCodexStore((s) => s.addCharacter);
  const updateCharacter = useCodexStore((s) => s.updateCharacter);
  const setPlayerTab = useCodexStore((s) => s.setPlayerTab);
  const performRoll = useCodexStore((s) => s.performRoll);

  const [mode, setMode] = useState<'create' | 'levelup'>('create');

  // --- Creation Wizard State ---
  const [name, setName] = useState('Kaelen Sturmklinge');
  const [ruleset, setRuleset] = useState<RulesetVersion>('2024');
  const [speciesName, setSpeciesName] = useState(SRD_SPECIES[0].name);
  const [className, setClassName] = useState(SRD_CLASSES[0].name);
  const [bgName, setBgName] = useState(SRD_BACKGROUNDS[0].name);
  const [abilityMethod, setAbilityMethod] = useState<'standard' | 'pointbuy' | 'roll'>('standard');
  const [abilities, setAbilities] = useState<Record<AbilityKey, number>>({
    str: 10,
    dex: 14,
    con: 13,
    int: 15,
    wis: 12,
    cha: 8,
  });
  const [equipMode, setEquipMode] = useState<'equipment' | 'gold'>('equipment');
  const [rolledGold, setRolledGold] = useState<number>(120);

  // --- Level-Up / Multiclass State ---
  const [levelUpClass, setLevelUpClass] = useState<string>(activeCharacter.classes[0]?.name ?? 'Wizard');
  const [hpMethod, setHpMethod] = useState<'average' | 'roll'>('average');
  const [selectedSubclass, setSelectedSubclass] = useState<string>('');
  const [levelUpFeedback, setLevelUpFeedback] = useState('');

  const selectedClassTpl = SRD_CLASSES.find((c) => c.name === className) ?? SRD_CLASSES[0];
  const selectedSpeciesTpl = SRD_SPECIES.find((sp) => sp.name === speciesName) ?? SRD_SPECIES[0];
  const selectedBgTpl = SRD_BACKGROUNDS.find((bg) => bg.name === bgName) ?? SRD_BACKGROUNDS[0];

  const pbCalc = calculatePointBuySpent(abilities);

  const handleRoll4d6 = () => {
    const rolled = rollAbilityArray4d6dl1();
    const keys: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
    const next = { ...abilities };
    keys.forEach((k, idx) => {
      next[k] = rolled[idx];
    });
    setAbilities(next);
  };

  const applyStandardArray = () => {
    setAbilities({
      str: STANDARD_ARRAY[5],
      dex: STANDARD_ARRAY[1],
      con: STANDARD_ARRAY[2],
      int: STANDARD_ARRAY[0],
      wis: STANDARD_ARRAY[3],
      cha: STANDARD_ARRAY[4],
    });
  };

  const handleCreateCharacter = (e: React.FormEvent) => {
    e.preventDefault();
    const conMod = getAbilityModifier(abilities.con);
    const maxHp = Math.max(1, selectedClassTpl.hitDie + conMod);

    const skillProfs = {
      acrobatics: 'none',
      animal_handling: 'none',
      arcana: 'none',
      athletics: 'none',
      deception: 'none',
      history: 'none',
      insight: 'none',
      intimidation: 'none',
      investigation: 'none',
      medicine: 'none',
      nature: 'none',
      perception: 'proficient',
      performance: 'none',
      persuasion: 'none',
      religion: 'none',
      sleight_of_hand: 'none',
      stealth: 'none',
      survival: 'none',
    } as Record<SkillKey, 'none' | 'half' | 'proficient' | 'expertise'>;

    selectedBgTpl.skills.forEach((sk) => {
      skillProfs[sk] = 'proficient';
    });

    const newChar: Character = {
      id: `char_${Date.now()}`,
      name: name.trim() || 'Neuer Abenteurer',
      title: `${selectedSpeciesTpl.name} · ${selectedClassTpl.nameDe}`,
      ruleset,
      species: selectedSpeciesTpl.name,
      background: selectedBgTpl.name,
      alignment: 'Neutral Gut',
      portraitColor: '#0f766e',
      portraitIcon: 'Shield',
      classes: [
        {
          name: selectedClassTpl.name,
          level: 1,
          hitDie: selectedClassTpl.hitDie,
          spellcastingType: selectedClassTpl.spellcastingType,
        },
      ],
      abilities: { ...abilities },
      savingThrowProficiencies: [...selectedClassTpl.savingThrows],
      skillProficiencies: skillProfs,
      hp: { current: maxHp, max: maxHp, temp: 0 },
      hitDice: { [selectedClassTpl.hitDie]: { total: 1, used: 0 } },
      deathSaves: { successes: 0, failures: 0 },
      speeds: { walk: selectedSpeciesTpl.speed, fly: 0, swim: 0, climb: 0 },
      darkvisionFt: selectedSpeciesTpl.darkvision,
      armorConfig: { ...selectedClassTpl.defaultArmor },
      modifiers: [],
      attacks: selectedClassTpl.startingWeapons.map((w, idx) => ({
        id: `atk_${Date.now()}_${idx}`,
        name: w.name,
        actionType: 'action',
        ability: w.ability,
        proficient: true,
        attackBonusExtra: 0,
        damageFormula: `${w.damageFormula}${getAbilityModifier(abilities[w.ability]) >= 0 ? `+${getAbilityModifier(abilities[w.ability])}` : getAbilityModifier(abilities[w.ability])}`,
        damageType: w.damageType,
        range: w.range,
        properties: w.properties,
      })),
      classResources: selectedClassTpl.startingResources.map((r, idx) => ({
        id: `res_${Date.now()}_${idx}`,
        ...r,
        current: r.max,
      })),
      conditions: [],
      spellcasting: {
        ability: selectedClassTpl.spellAbility,
        slotsUsed: {},
        pactSlotsUsed: 0,
        knownSpellIds:
          selectedClassTpl.spellcastingType !== 'none'
            ? ['fire_bolt', 'magic_missile', 'shield', 'detect_magic', 'cure_wounds']
            : [],
        preparedSpellIds:
          selectedClassTpl.spellcastingType !== 'none' ? ['magic_missile', 'shield'] : [],
        concentratingOnSpellId: null,
      },
      inventory: {
        encumbranceEnabled: true,
        currency: { cp: 0, sp: 0, ep: 0, gp: equipMode === 'gold' ? rolledGold : 15, pp: 0 },
        items:
          equipMode === 'equipment'
            ? [
                {
                  id: `item_start_${Date.now()}`,
                  name: `${selectedClassTpl.defaultArmor.label} & Startpaket`,
                  category: 'gear',
                  container: 'equipped',
                  quantity: 1,
                  weightLb: 15,
                  valueGp: 40,
                  description: `Startausrüstung nach ${ruleset} SRD (${selectedBgTpl.name}).`,
                },
              ]
            : [],
      },
      journal: {
        notes: [],
        quests: [],
        npcNotes: [],
        personality: {
          traits: '',
          ideals: '',
          bonds: '',
          flaws: '',
          backstory: `Erstellt mit Codex Arcanum (${ruleset} SRD): ${selectedSpeciesTpl.name} ${selectedClassTpl.nameDe} (${selectedBgTpl.name}).`,
        },
      },
    };

    addCharacter(newChar);
    setPlayerTab('combat');
  };

  // --- Multiclass Level-Up Preview ---
  const lvlClassTpl = SRD_CLASSES.find((c) => c.name === levelUpClass) ?? SRD_CLASSES[0];
  const projectedClasses = (() => {
    const exists = activeCharacter.classes.find((c) => c.name === levelUpClass);
    if (exists) {
      return activeCharacter.classes.map((c) =>
        c.name === levelUpClass ? { ...c, level: c.level + 1, subclass: selectedSubclass || c.subclass } : c
      );
    }
    return [
      ...activeCharacter.classes,
      {
        name: lvlClassTpl.name,
        subclass: selectedSubclass || undefined,
        level: 1,
        hitDie: lvlClassTpl.hitDie,
        spellcastingType: lvlClassTpl.spellcastingType,
      },
    ];
  })();
  const projectedSlots = computeMulticlassSpellSlots(projectedClasses);

  const handleApplyLevelUp = () => {
    const conMod = getAbilityModifier(activeCharacter.abilities.con);
    let hpGain = Math.floor(lvlClassTpl.hitDie / 2) + 1 + conMod;
    if (hpMethod === 'roll') {
      const roll = performRoll(`1d${lvlClassTpl.hitDie}`, {
        label: `Level-Up TP (${lvlClassTpl.nameDe})`,
        rollerName: activeCharacter.name,
      });
      hpGain = roll.total + conMod;
    }
    hpGain = Math.max(1, hpGain);

    updateCharacter(activeCharacter.id, (c) => {
      const nextHitDice = { ...c.hitDice };
      const existingDie = nextHitDice[lvlClassTpl.hitDie] ?? { total: 0, used: 0 };
      nextHitDice[lvlClassTpl.hitDie] = { ...existingDie, total: existingDie.total + 1 };

      return {
        ...c,
        classes: projectedClasses,
        hp: { ...c.hp, max: c.hp.max + hpGain, current: c.hp.current + hpGain },
        hitDice: nextHitDice,
        spellcasting: {
          ...c.spellcasting,
          ability: c.spellcasting.ability ?? lvlClassTpl.spellAbility,
        },
      };
    });

    setLevelUpFeedback(
      `Stufenaufstieg abgeschlossen! +1 Stufe ${lvlClassTpl.nameDe}, +${hpGain} Max-TP (Gesamtstufe ${getTotalLevel(projectedClasses)}).`
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="segmented-control" style={{ alignSelf: 'flex-start' }}>
        <button
          type="button"
          className={`segmented-btn ${mode === 'create' ? 'active' : ''}`}
          onClick={() => setMode('create')}
        >
          <UserPlus size={14} /> Neuer Charakter (2014 &amp; 2024 SRD)
        </button>
        <button
          type="button"
          className={`segmented-btn ${mode === 'levelup' ? 'active-arcane' : ''}`}
          onClick={() => setMode('levelup')}
        >
          <ArrowUpCircle size={14} /> Level-Up &amp; Multiclass-Assistent ({activeCharacter.name})
        </button>
      </div>

      {mode === 'create' ? (
        <form onSubmit={handleCreateCharacter} className="arcane-surface panel-body flex flex-col gap-4">
          <div className="grid-3">
            <div>
              <label className="field-label">Charaktername</label>
              <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Regelwerk (SRD-Kompatibel)</label>
              <div className="segmented-control w-full">
                <button
                  type="button"
                  className={`segmented-btn w-full ${ruleset === '2014' ? 'active' : ''}`}
                  onClick={() => setRuleset('2014')}
                >
                  5e (2014 SRD 5.1)
                </button>
                <button
                  type="button"
                  className={`segmented-btn w-full ${ruleset === '2024' ? 'active-arcane' : ''}`}
                  onClick={() => setRuleset('2024')}
                >
                  5e (2024 SRD 5.2)
                </button>
              </div>
            </div>
            <div>
              <label className="field-label">Startausrüstung oder Startgold</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={`btn btn-sm ${equipMode === 'equipment' ? 'btn-primary' : ''}`}
                  onClick={() => setEquipMode('equipment')}
                >
                  Startpaket
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${equipMode === 'gold' ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setEquipMode('gold');
                    const diceOnly = selectedClassTpl.startingGoldDice.split('*')[0];
                    const mult = selectedClassTpl.startingGoldDice.includes('*10') ? 10 : 1;
                    const g = evaluateDiceRoll(diceOnly).total * mult;
                    setRolledGold(g);
                  }}
                >
                  Gold würfeln ({rolledGold} GM)
                </button>
              </div>
            </div>
          </div>

          <div className="grid-3">
            <div>
              <label className="field-label">Volk (Species)</label>
              <select className="select" value={speciesName} onChange={(e) => setSpeciesName(e.target.value)}>
                {SRD_SPECIES.map((sp) => (
                  <option key={sp.name} value={sp.name}>
                    {sp.name}
                  </option>
                ))}
              </select>
              <div className="text-xs text-muted" style={{ marginTop: 5 }}>
                {ruleset === '2024' ? selectedSpeciesTpl.traits2024 : selectedSpeciesTpl.traits2014}
              </div>
            </div>

            <div>
              <label className="field-label">Klasse</label>
              <select className="select" value={className} onChange={(e) => setClassName(e.target.value)}>
                {SRD_CLASSES.map((cl) => (
                  <option key={cl.name} value={cl.name}>
                    {cl.nameDe} ({cl.name} · d{cl.hitDie})
                  </option>
                ))}
              </select>
              <div className="text-xs text-muted" style={{ marginTop: 5 }}>
                Saves: {selectedClassTpl.savingThrows.map((s) => ABILITY_LABELS[s].short).join(', ')} ·{' '}
                {selectedClassTpl.spellcastingType === 'none'
                  ? 'Kein Zauberwirker'
                  : `Magie: ${selectedClassTpl.spellcastingType}`}
              </div>
            </div>

            <div>
              <label className="field-label">Hintergrund (Background)</label>
              <select className="select" value={bgName} onChange={(e) => setBgName(e.target.value)}>
                {SRD_BACKGROUNDS.map((bg) => (
                  <option key={bg.name} value={bg.name}>
                    {bg.name}
                  </option>
                ))}
              </select>
              <div className="text-xs text-muted" style={{ marginTop: 5 }}>
                Feature: {selectedBgTpl.feature}
              </div>
            </div>
          </div>

          {/* Ability Scores (Standard Array, Point Buy, 4d6 Drop Lowest) */}
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between flex-wrap gap-2" style={{ marginBottom: 12 }}>
              <span className="panel-title">Attributs-Vergabe</span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  className={`btn btn-xs ${abilityMethod === 'standard' ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setAbilityMethod('standard');
                    applyStandardArray();
                  }}
                >
                  Standard Array (15,14,13,12,10,8)
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${abilityMethod === 'pointbuy' ? 'btn-primary' : ''}`}
                  onClick={() => setAbilityMethod('pointbuy')}
                >
                  Point Buy ({pbCalc.spent}/27 Pkt.)
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${abilityMethod === 'roll' ? 'btn-arcane' : ''}`}
                  onClick={() => {
                    setAbilityMethod('roll');
                    handleRoll4d6();
                  }}
                >
                  <Dices size={13} /> 4d6 Drop Lowest würfeln
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10 }}>
              {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((key) => (
                <div
                  key={key}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    textAlign: 'center',
                  }}
                >
                  <div className="ability-label">{ABILITY_LABELS[key].de}</div>
                  <input
                    type="number"
                    min={abilityMethod === 'pointbuy' ? 8 : 3}
                    max={abilityMethod === 'pointbuy' ? 15 : 20}
                    className="input font-mono"
                    style={{ textAlign: 'center', fontSize: 18, fontWeight: 700, margin: '6px 0' }}
                    value={abilities[key]}
                    onChange={(e) =>
                      setAbilities((prev) => ({
                        ...prev,
                        [key]: parseInt(e.target.value, 10) || 10,
                      }))
                    }
                  />
                  <div className="text-xs font-mono text-brass">
                    Mod: {getAbilityModifier(abilities[key]) >= 0 ? '+' : ''}
                    {getAbilityModifier(abilities[key])}
                  </div>
                </div>
              ))}
            </div>
            {abilityMethod === 'pointbuy' && !pbCalc.valid && (
              <div className="text-xs text-danger" style={{ marginTop: 8 }}>
                Hinweis: Point Buy erlaubt Werte von 8–15 mit maximal 27 Punkten (aktuell {pbCalc.spent}).
              </div>
            )}
          </div>

          <div className="flex justify-between items-center">
            <span className="text-xs text-muted">
              Berechnet automatisch Start-TP ({Math.max(1, selectedClassTpl.hitDie + getAbilityModifier(abilities.con))}), Saves, Startwaffen &amp; Klassen-Ressourcen.
            </span>
            <button type="submit" className="btn btn-primary">
              <Sparkles size={15} /> Charakter erstellen &amp; öffnen
            </button>
          </div>
        </form>
      ) : (
        <section className="arcane-surface panel-body flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="font-display text-brass" style={{ fontSize: 18 }}>
                Level-Up &amp; Multiclassing: {activeCharacter.name}
              </h3>
              <div className="text-xs text-muted">
                Aktuell:{' '}
                {activeCharacter.classes
                  .map((c) => `${c.name} ${c.level}${c.subclass ? ` (${c.subclass})` : ''}`)
                  .join(' / ')}{' '}
                — Gesamtstufe {getTotalLevel(activeCharacter.classes)}
              </div>
            </div>
          </div>

          <div className="grid-3">
            <div>
              <label className="field-label">Klasse steigern oder Multiclass hinzufügen</label>
              <select className="select" value={levelUpClass} onChange={(e) => setLevelUpClass(e.target.value)}>
                {SRD_CLASSES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.nameDe} ({c.name} · d{c.hitDie} · {c.spellcastingType})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Subklasse (ab Stufe 2/3)</label>
              <select className="select" value={selectedSubclass} onChange={(e) => setSelectedSubclass(e.target.value)}>
                <option value="">— Beibehalten / Keine —</option>
                {lvlClassTpl.subclasses.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Trefferpunkte (Hit Die d{lvlClassTpl.hitDie})</label>
              <div className="segmented-control w-full">
                <button
                  type="button"
                  className={`segmented-btn w-full ${hpMethod === 'average' ? 'active' : ''}`}
                  onClick={() => setHpMethod('average')}
                >
                  Durchschnitt (+{Math.floor(lvlClassTpl.hitDie / 2) + 1}+KON)
                </button>
                <button
                  type="button"
                  className={`segmented-btn w-full ${hpMethod === 'roll' ? 'active-arcane' : ''}`}
                  onClick={() => setHpMethod('roll')}
                >
                  Würfeln (1d{lvlClassTpl.hitDie}+KON)
                </button>
              </div>
            </div>
          </div>

          {/* Live Multiclass Spell Slot Preview */}
          <div
            style={{
              padding: 12,
              borderRadius: 8,
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-xs font-display text-arcane" style={{ marginBottom: 6 }}>
              VORSCHAU MULTICLASS-ZAUBERPLÄTZE (5e-TABELLE, GETRENNT VON PAKTMAGIE)
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-mono">
              <span className="badge">Effektive Zauberwirker-Stufe: {projectedSlots.effectiveCasterLevel}</span>
              {Object.entries(projectedSlots.slotsByLevel)
                .filter(([, n]) => n > 0)
                .map(([lvl, n]) => (
                  <span key={lvl} className="badge badge-arcane">
                    Grad {lvl}: {n} Slots
                  </span>
                ))}
              {projectedSlots.pactSlots > 0 && (
                <span className="badge badge-pact">
                  Warlock Paktmagie: {projectedSlots.pactSlots}× Grad {projectedSlots.pactSlotLevel}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            {levelUpFeedback ? (
              <span className="text-sm text-success">{levelUpFeedback}</span>
            ) : (
              <span className="text-xs text-muted">
                Multiclassing berechnet kombinierte Zauberplätze strikt nach 5e-Regeln (Voll + ⌊Halb/2⌋ + ⌊Drittel/3⌋) und hält Warlock-Paktmagie separat.
              </span>
            )}
            <button type="button" className="btn btn-primary" onClick={handleApplyLevelUp}>
              <ArrowUpCircle size={15} /> Auf Stufe {getTotalLevel(projectedClasses)} aufsteigen
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
