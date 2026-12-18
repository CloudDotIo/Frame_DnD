import type {
  AbilityKey,
  Character,
  CharacterClassEntry,
  InventoryItem,
  ResolvedStat,
  SkillKey,
  Spell,
  StatBreakdownStep,
  StatModifier,
} from '../types/dnd';
import { formatSigned, resolveStatPipeline } from './modifierPipeline';

export const ABILITY_LABELS: Record<AbilityKey, { short: string; de: string; en: string }> = {
  str: { short: 'STR', de: 'Stärke', en: 'Strength' },
  dex: { short: 'GES', de: 'Geschicklichkeit', en: 'Dexterity' },
  con: { short: 'KON', de: 'Konstitution', en: 'Constitution' },
  int: { short: 'INT', de: 'Intelligenz', en: 'Intelligence' },
  wis: { short: 'WEI', de: 'Weisheit', en: 'Wisdom' },
  cha: { short: 'CHA', de: 'Charisma', en: 'Charisma' },
};

export const SKILL_DEFINITIONS: Array<{ key: SkillKey; ability: AbilityKey; de: string; en: string }> = [
  { key: 'acrobatics', ability: 'dex', de: 'Akrobatik', en: 'Acrobatics' },
  { key: 'animal_handling', ability: 'wis', de: 'Mit Tieren umgehen', en: 'Animal Handling' },
  { key: 'arcana', ability: 'int', de: 'Arkane Kunde', en: 'Arcana' },
  { key: 'athletics', ability: 'str', de: 'Athletik', en: 'Athletics' },
  { key: 'deception', ability: 'cha', de: 'Täuschung', en: 'Deception' },
  { key: 'history', ability: 'int', de: 'Geschichte', en: 'History' },
  { key: 'insight', ability: 'wis', de: 'Motiv erkennen', en: 'Insight' },
  { key: 'intimidation', ability: 'cha', de: 'Einschüchtern', en: 'Intimidation' },
  { key: 'investigation', ability: 'int', de: 'Nachforschung', en: 'Investigation' },
  { key: 'medicine', ability: 'wis', de: 'Heilkunde', en: 'Medicine' },
  { key: 'nature', ability: 'int', de: 'Naturkunde', en: 'Nature' },
  { key: 'perception', ability: 'wis', de: 'Wahrnehmung', en: 'Perception' },
  { key: 'performance', ability: 'cha', de: 'Auftreten', en: 'Performance' },
  { key: 'persuasion', ability: 'cha', de: 'Überzeugen', en: 'Persuasion' },
  { key: 'religion', ability: 'int', de: 'Religion', en: 'Religion' },
  { key: 'sleight_of_hand', ability: 'dex', de: 'Fingerfertigkeit', en: 'Sleight of Hand' },
  { key: 'stealth', ability: 'dex', de: 'Heimlichkeit', en: 'Stealth' },
  { key: 'survival', ability: 'wis', de: 'Überlebenskunst', en: 'Survival' },
];

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

export const POINT_BUY_COSTS: Record<number, number> = {
  8: 0,
  9: 1,
  10: 2,
  11: 3,
  12: 4,
  13: 5,
  14: 7,
  15: 9,
};

export function calculatePointBuySpent(abilities: Record<AbilityKey, number>): { spent: number; valid: boolean } {
  let spent = 0;
  let valid = true;
  (Object.keys(abilities) as AbilityKey[]).forEach((k) => {
    const score = abilities[k];
    if (score < 8 || score > 15 || POINT_BUY_COSTS[score] === undefined) {
      valid = false;
    } else {
      spent += POINT_BUY_COSTS[score];
    }
  });
  return { spent, valid: valid && spent <= 27 };
}

export function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function getTotalLevel(classes: CharacterClassEntry[]): number {
  return Math.max(
    1,
    classes.reduce((sum, c) => sum + c.level, 0)
  );
}

export function getProficiencyBonus(totalLevel: number): number {
  return 2 + Math.floor((Math.max(1, totalLevel) - 1) / 4);
}

/**
 * Collects all effective modifiers from character.modifiers + equipped/attuned items.
 */
export function getAllActiveModifiers(char: Character): StatModifier[] {
  const list: StatModifier[] = [...char.modifiers];
  for (const item of char.inventory.items) {
    if (!item.modifiers || item.modifiers.length === 0) continue;
    const isEquipped = item.container === 'equipped';
    const attunementOk = !item.requiresAttunement || Boolean(item.attuned);
    if (isEquipped && attunementOk) {
      item.modifiers.forEach((mod, idx) => {
        list.push({
          ...mod,
          id: `item_${item.id}_${idx}`,
        });
      });
    }
  }
  return list;
}

export function resolveAbilityScore(char: Character, ability: AbilityKey): ResolvedStat {
  const base = char.abilities[ability];
  const baseSteps: StatBreakdownStep[] = [
    { label: 'Basis', stage: 'base', value: base, formatted: `${base}` },
  ];
  return resolveStatPipeline(base, baseSteps, getAllActiveModifiers(char), ability);
}

export function resolveAbilityModifier(char: Character, ability: AbilityKey): number {
  return getAbilityModifier(resolveAbilityScore(char, ability).value);
}

export function resolveArmorClass(char: Character): ResolvedStat {
  const dexMod = resolveAbilityModifier(char, 'dex');
  const effectiveDex =
    char.armorConfig.dexCap === null ? dexMod : Math.min(dexMod, char.armorConfig.dexCap);

  const baseSteps: StatBreakdownStep[] = [
    {
      label: char.armorConfig.label || 'Basis-RK',
      stage: 'base',
      value: char.armorConfig.baseAc,
      formatted: `${char.armorConfig.baseAc}`,
    },
  ];

  let runningBase = char.armorConfig.baseAc;

  if (char.armorConfig.dexCap !== 0) {
    runningBase += effectiveDex;
    baseSteps.push({
      label: char.armorConfig.dexCap !== null ? `GES (max +${char.armorConfig.dexCap})` : 'GES',
      stage: 'base',
      value: effectiveDex,
      formatted: formatSigned(effectiveDex),
    });
  }

  if (char.armorConfig.hasShield) {
    runningBase += char.armorConfig.shieldBonus;
    baseSteps.push({
      label: 'Schild',
      stage: 'passive',
      value: char.armorConfig.shieldBonus,
      formatted: formatSigned(char.armorConfig.shieldBonus),
    });
  }

  return resolveStatPipeline(runningBase, baseSteps, getAllActiveModifiers(char), 'ac');
}

export function resolveSavingThrow(char: Character, ability: AbilityKey): ResolvedStat {
  const mod = resolveAbilityModifier(char, ability);
  const pb = getProficiencyBonus(getTotalLevel(char.classes));
  const isProf = char.savingThrowProficiencies.includes(ability);
  const steps: StatBreakdownStep[] = [
    { label: ABILITY_LABELS[ability].short, stage: 'base', value: mod, formatted: formatSigned(mod) },
  ];
  let base = mod;
  if (isProf) {
    base += pb;
    steps.push({ label: 'Übungsbonus', stage: 'base', value: pb, formatted: formatSigned(pb) });
  }
  return resolveStatPipeline(base, steps, getAllActiveModifiers(char), `save:${ability}`);
}

export function resolveSkill(char: Character, skillKey: SkillKey): ResolvedStat {
  const def = SKILL_DEFINITIONS.find((s) => s.key === skillKey)!;
  const mod = resolveAbilityModifier(char, def.ability);
  const pb = getProficiencyBonus(getTotalLevel(char.classes));
  const prof = char.skillProficiencies[skillKey] ?? 'none';

  const steps: StatBreakdownStep[] = [
    { label: ABILITY_LABELS[def.ability].short, stage: 'base', value: mod, formatted: formatSigned(mod) },
  ];
  let base = mod;

  if (prof === 'half') {
    const half = Math.floor(pb / 2);
    base += half;
    steps.push({ label: 'Halbe Übung', stage: 'base', value: half, formatted: formatSigned(half) });
  } else if (prof === 'proficient') {
    base += pb;
    steps.push({ label: 'Übung', stage: 'base', value: pb, formatted: formatSigned(pb) });
  } else if (prof === 'expertise') {
    base += pb * 2;
    steps.push({ label: 'Expertise', stage: 'base', value: pb * 2, formatted: formatSigned(pb * 2) });
  }

  return resolveStatPipeline(base, steps, getAllActiveModifiers(char), `skill:${skillKey}`);
}

export function resolvePassiveSkill(char: Character, skillKey: SkillKey): number {
  return 10 + resolveSkill(char, skillKey).value;
}

export function resolveInitiative(char: Character): ResolvedStat {
  const dexMod = resolveAbilityModifier(char, 'dex');
  const steps: StatBreakdownStep[] = [
    { label: 'GES', stage: 'base', value: dexMod, formatted: formatSigned(dexMod) },
  ];
  return resolveStatPipeline(dexMod, steps, getAllActiveModifiers(char), 'init');
}

export function resolveSpeed(char: Character): ResolvedStat {
  const base = char.speeds.walk;
  const steps: StatBreakdownStep[] = [
    { label: 'Basis-Bewegung', stage: 'base', value: base, formatted: `${base} ft` },
  ];
  return resolveStatPipeline(base, steps, getAllActiveModifiers(char), 'speed:walk');
}

export function resolveSpellSaveDc(char: Character): ResolvedStat | null {
  if (!char.spellcasting.ability) return null;
  const mod = resolveAbilityModifier(char, char.spellcasting.ability);
  const pb = getProficiencyBonus(getTotalLevel(char.classes));
  const base = 8 + pb + mod;
  const steps: StatBreakdownStep[] = [
    { label: 'Basis', stage: 'base', value: 8, formatted: '8' },
    { label: 'Übung', stage: 'base', value: pb, formatted: formatSigned(pb) },
    { label: ABILITY_LABELS[char.spellcasting.ability].short, stage: 'base', value: mod, formatted: formatSigned(mod) },
  ];
  return resolveStatPipeline(base, steps, getAllActiveModifiers(char), 'spell_dc');
}

export function resolveSpellAttackBonus(char: Character): ResolvedStat | null {
  if (!char.spellcasting.ability) return null;
  const mod = resolveAbilityModifier(char, char.spellcasting.ability);
  const pb = getProficiencyBonus(getTotalLevel(char.classes));
  const base = pb + mod;
  const steps: StatBreakdownStep[] = [
    { label: 'Übung', stage: 'base', value: pb, formatted: formatSigned(pb) },
    { label: ABILITY_LABELS[char.spellcasting.ability].short, stage: 'base', value: mod, formatted: formatSigned(mod) },
  ];
  return resolveStatPipeline(base, steps, getAllActiveModifiers(char), 'spell_attack');
}

/**
 * Official 5e Multiclass Spellcaster Slot Table (Levels 1..20)
 */
const MULTICLASS_SLOT_TABLE: Record<number, number[]> = {
  1: [2, 0, 0, 0, 0, 0, 0, 0, 0],
  2: [3, 0, 0, 0, 0, 0, 0, 0, 0],
  3: [4, 2, 0, 0, 0, 0, 0, 0, 0],
  4: [4, 3, 0, 0, 0, 0, 0, 0, 0],
  5: [4, 3, 2, 0, 0, 0, 0, 0, 0],
  6: [4, 3, 3, 0, 0, 0, 0, 0, 0],
  7: [4, 3, 3, 1, 0, 0, 0, 0, 0],
  8: [4, 3, 3, 2, 0, 0, 0, 0, 0],
  9: [4, 3, 3, 3, 1, 0, 0, 0, 0],
  10: [4, 3, 3, 3, 2, 0, 0, 0, 0],
  11: [4, 3, 3, 3, 2, 1, 0, 0, 0],
  12: [4, 3, 3, 3, 2, 1, 0, 0, 0],
  13: [4, 3, 3, 3, 2, 1, 1, 0, 0],
  14: [4, 3, 3, 3, 2, 1, 1, 0, 0],
  15: [4, 3, 3, 3, 2, 1, 1, 1, 0],
  16: [4, 3, 3, 3, 2, 1, 1, 1, 0],
  17: [4, 3, 3, 3, 2, 1, 1, 1, 1],
  18: [4, 3, 3, 3, 3, 1, 1, 1, 1],
  19: [4, 3, 3, 3, 3, 2, 1, 1, 1],
  20: [4, 3, 3, 3, 3, 2, 2, 1, 1],
};

/**
 * Official 5e Warlock Pact Magic Table (kept strictly separate from Multiclass Spell Slots!)
 */
const WARLOCK_PACT_TABLE: Record<number, { slots: number; slotLevel: number }> = {
  1: { slots: 1, slotLevel: 1 },
  2: { slots: 2, slotLevel: 1 },
  3: { slots: 2, slotLevel: 2 },
  4: { slots: 2, slotLevel: 2 },
  5: { slots: 2, slotLevel: 3 },
  6: { slots: 2, slotLevel: 3 },
  7: { slots: 2, slotLevel: 4 },
  8: { slots: 2, slotLevel: 4 },
  9: { slots: 2, slotLevel: 5 },
  10: { slots: 2, slotLevel: 5 },
  11: { slots: 3, slotLevel: 5 },
  12: { slots: 3, slotLevel: 5 },
  13: { slots: 3, slotLevel: 5 },
  14: { slots: 3, slotLevel: 5 },
  15: { slots: 3, slotLevel: 5 },
  16: { slots: 3, slotLevel: 5 },
  17: { slots: 4, slotLevel: 5 },
  18: { slots: 4, slotLevel: 5 },
  19: { slots: 4, slotLevel: 5 },
  20: { slots: 4, slotLevel: 5 },
};

export interface ComputedSpellSlots {
  effectiveCasterLevel: number;
  slotsByLevel: Record<number, number>; // levels 1..9
  pactSlots: number;
  pactSlotLevel: number;
}

/**
 * Computes combined 5e Multiclass Spell Slots AND separate Warlock Pact Magic.
 */
export function computeMulticlassSpellSlots(classes: CharacterClassEntry[]): ComputedSpellSlots {
  const nonPactCasters = classes.filter(
    (c) => c.spellcastingType === 'full' || c.spellcastingType === 'half' || c.spellcastingType === 'third'
  );

  let effectiveCasterLevel = 0;

  if (nonPactCasters.length === 1) {
    // Single caster class: half-casters start at level 2 (e.g. Paladin/Ranger level 2 => 2 level-1 slots)
    const single = nonPactCasters[0];
    if (single.spellcastingType === 'full') {
      effectiveCasterLevel = single.level;
    } else if (single.spellcastingType === 'half') {
      effectiveCasterLevel = single.level >= 2 ? Math.ceil(single.level / 2) : 0;
    } else if (single.spellcastingType === 'third') {
      effectiveCasterLevel = single.level >= 3 ? Math.ceil(single.level / 3) : 0;
    }
  } else {
    // Multiclass formula: sum(full) + floor(half / 2) + floor(third / 3)
    for (const c of nonPactCasters) {
      if (c.spellcastingType === 'full') effectiveCasterLevel += c.level;
      else if (c.spellcastingType === 'half') effectiveCasterLevel += Math.floor(c.level / 2);
      else if (c.spellcastingType === 'third') effectiveCasterLevel += Math.floor(c.level / 3);
    }
  }

  effectiveCasterLevel = Math.min(20, effectiveCasterLevel);

  const slotsByLevel: Record<number, number> = {};
  const row = effectiveCasterLevel > 0 ? MULTICLASS_SLOT_TABLE[effectiveCasterLevel] : [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let lvl = 1; lvl <= 9; lvl++) {
    slotsByLevel[lvl] = row[lvl - 1] ?? 0;
  }

  const pactLevel = Math.min(
    20,
    classes.filter((c) => c.spellcastingType === 'pact').reduce((s, c) => s + c.level, 0)
  );
  const pact = pactLevel > 0 ? WARLOCK_PACT_TABLE[pactLevel] : { slots: 0, slotLevel: 0 };

  return {
    effectiveCasterLevel,
    slotsByLevel,
    pactSlots: pact.slots,
    pactSlotLevel: pact.slotLevel,
  };
}

/**
 * Computes scaled spell damage formula when upcast to a higher spell slot level.
 */
export function getUpcastDamageFormula(spell: Spell, castLevel: number): string | undefined {
  if (!spell.damageFormula) return undefined;
  const levelsAbove = Math.max(0, castLevel - spell.level);
  if (levelsAbove === 0 || !spell.upcastDicePerLevel) {
    return spell.damageFormula;
  }

  const baseMatch = /^(\d+)d(\d+)(.*)$/i.exec(spell.damageFormula.trim());
  const upMatch = /^(\d+)d(\d+)$/i.exec(spell.upcastDicePerLevel.trim());
  if (baseMatch && upMatch && baseMatch[2] === upMatch[2]) {
    const newCount = parseInt(baseMatch[1], 10) + parseInt(upMatch[1], 10) * levelsAbove;
    return `${newCount}d${baseMatch[2]}${baseMatch[3]}`;
  }

  // Fallback concatenation for mixed dice types
  const extraParts = Array.from({ length: levelsAbove }, () => spell.upcastDicePerLevel).join('+');
  return `${spell.damageFormula}+${extraParts}`;
}

export interface HpDeltaOutcome {
  current: number;
  temp: number;
  damageApplied: number;
  absorbedByTemp: number;
  massiveDamageInstantDeath: boolean;
  concentrationCheckDc: number | null;
}

/**
 * Delta-based HP adjustment (Race-Condition Safe!).
 * Negative delta = damage (absorbs Temp HP first, checks Massive Damage / Instant Death, calculates Concentration DC).
 * Positive delta = healing (clamped to maxHp).
 */
export function calculateHpDelta(
  currentHp: number,
  maxHp: number,
  tempHp: number,
  delta: number,
  isConcentrating: boolean
): HpDeltaOutcome {
  if (delta >= 0) {
    return {
      current: Math.min(maxHp, currentHp + delta),
      temp: tempHp,
      damageApplied: 0,
      absorbedByTemp: 0,
      massiveDamageInstantDeath: false,
      concentrationCheckDc: null,
    };
  }

  const incoming = Math.abs(delta);
  const absorbedByTemp = Math.min(tempHp, incoming);
  const nextTemp = tempHp - absorbedByTemp;
  const remainingDamage = incoming - absorbedByTemp;
  const rawAfterHp = currentHp - remainingDamage;
  const overflow = rawAfterHp < 0 ? Math.abs(rawAfterHp) : 0;
  const nextCurrent = Math.max(0, rawAfterHp);
  const massiveDamageInstantDeath = overflow >= maxHp && maxHp > 0;

  // Per 5e PHB: Concentration DC is max(10, floor(damage / 2)). Even damage absorbed by temp HP counts as taking damage in 5e.
  const concentrationCheckDc =
    isConcentrating && incoming > 0 ? Math.max(10, Math.floor(incoming / 2)) : null;

  return {
    current: nextCurrent,
    temp: nextTemp,
    damageApplied: incoming,
    absorbedByTemp,
    massiveDamageInstantDeath,
    concentrationCheckDc,
  };
}

/**
 * Short Rest rule processor: resets Short Rest resources & Warlock Pact Magic slots.
 */
export function applyShortRestToCharacter(char: Character, hpHealedFromHitDice = 0): Character {
  return {
    ...char,
    hp: {
      ...char.hp,
      current: Math.min(char.hp.max, char.hp.current + hpHealedFromHitDice),
      massiveDamageWarning: false,
    },
    classResources: char.classResources.map((r) =>
      r.recharge === 'short' ? { ...r, current: r.max } : r
    ),
    spellcasting: {
      ...char.spellcasting,
      pactSlotsUsed: 0,
    },
  };
}

/**
 * Long Rest rule processor: restores full HP, all spell & pact slots, all short/long resources,
 * recovers half total Hit Dice (min 1), clears death saves, reduces Exhaustion by 1.
 */
export function applyLongRestToCharacter(char: Character): Character {
  const nextHitDice: Character['hitDice'] = {};
  Object.entries(char.hitDice).forEach(([dieStr, info]) => {
    const die = Number(dieStr);
    const recover = Math.max(1, Math.floor(info.total / 2));
    nextHitDice[die] = {
      total: info.total,
      used: Math.max(0, info.used - recover),
    };
  });

  const nextConditions = char.conditions
    .map((c) => {
      if (c.conditionId === 'exhaustion' && c.level && c.level > 1) {
        return { ...c, level: c.level - 1 };
      }
      if (c.conditionId === 'exhaustion') {
        return null;
      }
      return c;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    ...char,
    hp: {
      ...char.hp,
      current: char.hp.max,
      temp: 0,
      massiveDamageWarning: false,
    },
    deathSaves: { successes: 0, failures: 0 },
    hitDice: nextHitDice,
    classResources: char.classResources.map((r) => ({ ...r, current: r.max })),
    conditions: nextConditions,
    spellcasting: {
      ...char.spellcasting,
      slotsUsed: {},
      pactSlotsUsed: 0,
      concentratingOnSpellId: null,
    },
  };
}

/**
 * Computes total carried weight (excluding extradimensional containers like Bag of Holding!)
 */
export function calculateEncumbrance(
  items: InventoryItem[],
  strScore: number
): { carriedLb: number; capacityLb: number; status: 'normal' | 'encumbered' | 'overloaded' } {
  const carriedLb = items.reduce((sum, item) => {
    if (item.container === 'extradimensional' || item.container === 'mount') return sum;
    return sum + item.weightLb * item.quantity;
  }, 0);
  const capacityLb = strScore * 15;
  const status =
    carriedLb > capacityLb ? 'overloaded' : carriedLb > strScore * 10 ? 'encumbered' : 'normal';
  return {
    carriedLb: Math.round(carriedLb * 10) / 10,
    capacityLb,
    status,
  };
}

/**
 * 5e Encounter XP Thresholds per Character Level (SRD 5.1)
 */
const XP_THRESHOLDS: Record<number, [number, number, number, number]> = {
  1: [25, 50, 75, 100],
  2: [50, 100, 150, 200],
  3: [75, 150, 225, 400],
  4: [125, 250, 375, 500],
  5: [250, 500, 750, 1100],
  6: [300, 600, 900, 1400],
  7: [350, 750, 1100, 1700],
  8: [450, 900, 1400, 2100],
  9: [550, 1100, 1600, 2400],
  10: [600, 1200, 1900, 2800],
  11: [800, 1600, 2400, 3600],
  12: [1000, 2000, 3000, 4500],
  13: [1100, 2200, 3400, 5100],
  14: [1250, 2500, 3800, 5700],
  15: [1400, 2800, 4300, 6400],
  16: [1600, 3200, 4800, 7200],
  17: [2000, 3900, 5900, 8800],
  18: [2100, 4200, 6300, 9500],
  19: [2400, 4900, 7300, 10900],
  20: [2800, 5700, 8500, 12700],
};

export interface EncounterBalanceResult {
  rawXp: number;
  adjustedXp: number;
  multiplier: number;
  thresholds: { easy: number; medium: number; hard: number; deadly: number };
  difficulty: 'Trivial' | 'Leicht' | 'Mittel' | 'Schwer' | 'Tödlich';
  xpPerPlayer: number;
}

export function evaluateEncounterBalance(
  partyLevels: number[],
  monsterXpList: number[]
): EncounterBalanceResult {
  const levels = partyLevels.length > 0 ? partyLevels : [5, 5, 5, 5];
  const thresholds = { easy: 0, medium: 0, hard: 0, deadly: 0 };
  for (const lvl of levels) {
    const clamped = Math.max(1, Math.min(20, lvl));
    const [e, m, h, d] = XP_THRESHOLDS[clamped];
    thresholds.easy += e;
    thresholds.medium += m;
    thresholds.hard += h;
    thresholds.deadly += d;
  }

  const rawXp = monsterXpList.reduce((s, x) => s + x, 0);
  const count = monsterXpList.length;

  let multiplier = 1;
  if (count === 2) multiplier = 1.5;
  else if (count >= 3 && count <= 6) multiplier = 2;
  else if (count >= 7 && count <= 10) multiplier = 2.5;
  else if (count >= 11 && count <= 14) multiplier = 3;
  else if (count >= 15) multiplier = 4;

  const adjustedXp = Math.round(rawXp * multiplier);

  let difficulty: EncounterBalanceResult['difficulty'] = 'Trivial';
  if (adjustedXp >= thresholds.deadly) difficulty = 'Tödlich';
  else if (adjustedXp >= thresholds.hard) difficulty = 'Schwer';
  else if (adjustedXp >= thresholds.medium) difficulty = 'Mittel';
  else if (adjustedXp >= thresholds.easy) difficulty = 'Leicht';

  return {
    rawXp,
    adjustedXp,
    multiplier,
    thresholds,
    difficulty,
    xpPerPlayer: Math.round(rawXp / levels.length),
  };
}

/**
 * Tactical Grid Distance Calculation: supports 5e standard (Chebyshev) and DMG 5-10-5 alternating diagonals.
 */
export function calculateGridDistanceFt(
  dxCells: number,
  dyCells: number,
  feetPerCell: number,
  rule: '5e' | '5-10-5'
): number {
  const ax = Math.abs(dxCells);
  const ay = Math.abs(dyCells);
  if (rule === '5e') {
    return Math.round(Math.max(ax, ay) * feetPerCell);
  }
  const diag = Math.min(ax, ay);
  const straight = Math.max(ax, ay) - diag;
  const diagCost = Math.floor(diag / 2) * 3 + (diag % 2); // 1, 3, 4, 6... cells (5, 15, 20, 30 ft)
  return Math.round((straight + diagCost) * feetPerCell);
}

/**
 * Maximum prepared spells helper (e.g. Wizard/Cleric/Druid = Class Level + Spell Mod, min 1).
 */
export function calculatePreparedSpellLimit(char: Character): number {
  if (!char.spellcasting.ability) return 0;
  const mod = resolveAbilityModifier(char, char.spellcasting.ability);
  const casterLevels = char.classes
    .filter((c) => c.spellcastingType !== 'none' && c.spellcastingType !== 'pact')
    .reduce((sum, c) => sum + (c.spellcastingType === 'half' ? Math.floor(c.level / 2) : c.level), 0);
  return Math.max(1, casterLevels + mod);
}
