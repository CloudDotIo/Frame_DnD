import type { ResolvedStat, StatBreakdownStep, StatModifier } from '../types/dnd';

/**
 * Transparent "Specific Beats General" Modifier Pipeline.
 * Resolution order:
 *   1. [Base Value] (e.g. Base AC 14 + Dex +2)
 *   2. [Set Modifiers] (e.g. "Gauntlets of Ogre Power sets STR to 19" — highest wins if higher than base)
 *   3. [Passive Modifiers] (Items, Feats, Class Features)
 *   4. [Active Buffs / Conditions] (Shield of Faith +2, Bless, Bane, Cover)
 *   5. [Manual Override] (User/DM always has the last word!)
 */
export function resolveStatPipeline(
  baseValue: number,
  baseSteps: StatBreakdownStep[],
  modifiers: StatModifier[],
  target: string
): ResolvedStat {
  const active = modifiers.filter((m) => m.enabled && m.target === target);
  const breakdown: StatBreakdownStep[] = [...baseSteps];

  // 1. Check for manual override first — Specific Beats General: Manual Override ALWAYS wins.
  const overrides = active.filter((m) => m.stage === 'override');
  if (overrides.length > 0) {
    const winningOverride = overrides[overrides.length - 1];
    breakdown.push({
      label: `${winningOverride.label} (Override)`,
      stage: 'override',
      value: winningOverride.value,
      formatted: `= ${winningOverride.value}`,
    });
    return {
      value: winningOverride.value,
      hasOverride: true,
      breakdown,
    };
  }

  let running = baseValue;

  // 2. 'set' stage (e.g., Amulet of Health sets CON to 19, Barkskin sets AC to 16)
  const setMods = active.filter((m) => m.stage === 'set');
  if (setMods.length > 0) {
    const highestSet = setMods.reduce((best, cur) => (cur.value > best.value ? cur : best), setMods[0]);
    if (highestSet.value > running) {
      running = highestSet.value;
      breakdown.push({
        label: highestSet.label,
        stage: 'set',
        value: highestSet.value,
        formatted: `Set → ${highestSet.value}`,
      });
    }
  }

  // 3. 'passive' stage (Items, Feats, Fighting Styles)
  const passiveMods = active.filter((m) => m.stage === 'passive');
  for (const mod of passiveMods) {
    running += mod.value;
    breakdown.push({
      label: mod.label,
      stage: 'passive',
      value: mod.value,
      formatted: formatSigned(mod.value),
    });
  }

  // 4. 'buff' stage (Spells, Aura, Tactical Cover, Conditions)
  const buffMods = active.filter((m) => m.stage === 'buff');
  for (const mod of buffMods) {
    running += mod.value;
    breakdown.push({
      label: mod.label,
      stage: 'buff',
      value: mod.value,
      formatted: formatSigned(mod.value),
    });
  }

  return {
    value: running,
    hasOverride: false,
    breakdown,
  };
}

export function formatSigned(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

export function formatBreakdownSummary(resolved: ResolvedStat, statLabel: string): string {
  if (resolved.breakdown.length === 0) {
    return `${statLabel} ${resolved.value}`;
  }
  const parts = resolved.breakdown.map((step, idx) => {
    if (idx === 0) return `${step.value} ${step.label}`;
    return `${step.formatted} ${step.label}`;
  });
  return `${statLabel} ${resolved.value} = ${parts.join(' ')}`;
}
