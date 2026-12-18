import type { DiceRollResult, DiceTermBreakdown, UserRole } from '../types/dnd';

export type RandomIntFn = (minInclusive: number, maxInclusive: number) => number;

/**
 * Cryptographically fair integer RNG using rejection sampling to eliminate modulo bias.
 */
export function cryptoRandomInt(minInclusive: number, maxInclusive: number): number {
  const min = Math.ceil(minInclusive);
  const max = Math.floor(maxInclusive);
  if (max <= min) return min;
  const range = max - min + 1;

  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const maxUint32 = 0xffffffff;
    const limit = maxUint32 - ((maxUint32 + 1) % range);
    const buf = new Uint32Array(1);
    let sample = 0;
    do {
      globalThis.crypto.getRandomValues(buf);
      sample = buf[0];
    } while (sample > limit);
    return min + (sample % range);
  }

  return min + Math.floor(Math.random() * range);
}

interface ParsedDiceTerm {
  sign: 1 | -1;
  count: number;
  sides: number;
  keepType?: 'kh' | 'kl' | 'dh' | 'dl';
  keepCount?: number;
  exploding?: boolean;
  raw: string;
}

interface ParsedFormula {
  diceTerms: ParsedDiceTerm[];
  flatBonus: number;
  normalized: string;
}

/**
 * Parses standard & advanced 5e dice expressions:
 * Examples: "1d20+5", "2d20kh1+7", "4d6dl1", "8d6", "2d8+1d6+4", "1d6!+2", "d20-1"
 */
export function parseDiceFormula(rawFormula: string): ParsedFormula {
  const cleaned = rawFormula.replace(/\s+/g, '').toLowerCase();
  if (!cleaned) {
    throw new Error('Leere Würfelformel.');
  }

  const tokenRegex = /([+-]?)(\d*d\d+(?:(?:kh|kl|dh|dl)\d+)?!?|\d+)/g;
  const diceTerms: ParsedDiceTerm[] = [];
  let flatBonus = 0;
  let matchedLength = 0;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index !== matchedLength) {
      throw new Error(`Ungültiges Formel-Segment bei "${cleaned.slice(matchedLength)}"`);
    }
    matchedLength += match[0].length;

    const sign: 1 | -1 = match[1] === '-' ? -1 : 1;
    const body = match[2];

    if (body.includes('d')) {
      const diceMatch = /^(\d*)d(\d+)(?:(kh|kl|dh|dl)(\d+))?(!)?$/.exec(body);
      if (!diceMatch) {
        throw new Error(`Ungültiger Würfelterm: "${body}"`);
      }
      const count = diceMatch[1] ? parseInt(diceMatch[1], 10) : 1;
      const sides = parseInt(diceMatch[2], 10);
      const keepType = diceMatch[3] as ParsedDiceTerm['keepType'];
      const keepCount = diceMatch[4] ? parseInt(diceMatch[4], 10) : undefined;
      const exploding = Boolean(diceMatch[5]);

      if (count < 1 || count > 200) {
        throw new Error(`Würfelanzahl muss zwischen 1 und 200 liegen (erhalten: ${count}).`);
      }
      if (sides < 2 || sides > 1000) {
        throw new Error(`Würfelseiten müssen zwischen 2 und 1000 liegen (erhalten: d${sides}).`);
      }

      diceTerms.push({
        sign,
        count,
        sides,
        keepType,
        keepCount,
        exploding,
        raw: `${sign < 0 ? '-' : ''}${body}`,
      });
    } else {
      flatBonus += sign * parseInt(body, 10);
    }
  }

  if (matchedLength !== cleaned.length) {
    throw new Error(`Formel konnte nicht vollständig geparst werden: "${rawFormula}"`);
  }

  return {
    diceTerms,
    flatBonus,
    normalized: cleaned,
  };
}

/**
 * Doubles dice counts in a damage formula for 5e Critical Hits (flat bonus stays constant).
 */
export function doubleFormulaForCrit(formula: string): string {
  const parsed = parseDiceFormula(formula);
  const parts: string[] = [];
  for (const t of parsed.diceTerms) {
    const signStr = t.sign < 0 ? '-' : parts.length > 0 ? '+' : '';
    const keepStr = t.keepType && t.keepCount !== undefined ? `${t.keepType}${t.keepCount}` : '';
    const expStr = t.exploding ? '!' : '';
    parts.push(`${signStr}${t.count * 2}d${t.sides}${keepStr}${expStr}`);
  }
  if (parsed.flatBonus !== 0) {
    parts.push(parsed.flatBonus > 0 ? `+${parsed.flatBonus}` : `${parsed.flatBonus}`);
  }
  return parts.join('') || '0';
}

export interface RollOptions {
  label?: string;
  rollerName?: string;
  role?: UserRole;
  mode?: 'normal' | 'advantage' | 'disadvantage';
  visibility?: 'public' | 'blind' | 'whisper';
  whisperTo?: string;
  critThreshold?: number;
  rng?: RandomIntFn;
}

/**
 * Evaluates a dice expression with Advantage/Disadvantage support and full breakdown.
 */
export function evaluateDiceRoll(formula: string, options: RollOptions = {}): DiceRollResult {
  const mode = options.mode ?? 'normal';
  const rng = options.rng ?? cryptoRandomInt;
  const critThreshold = options.critThreshold ?? 20;

  // Apply Advantage / Disadvantage automatically on single d20 checks when no explicit keep/drop exists
  let effectiveFormula = formula.trim();
  const parsedInitial = parseDiceFormula(effectiveFormula);
  if (
    mode !== 'normal' &&
    parsedInitial.diceTerms.length === 1 &&
    parsedInitial.diceTerms[0].count === 1 &&
    parsedInitial.diceTerms[0].sides === 20 &&
    !parsedInitial.diceTerms[0].keepType
  ) {
    const bonusPart =
      parsedInitial.flatBonus > 0
        ? `+${parsedInitial.flatBonus}`
        : parsedInitial.flatBonus < 0
          ? `${parsedInitial.flatBonus}`
          : '';
    effectiveFormula = `2d20${mode === 'advantage' ? 'kh1' : 'kl1'}${bonusPart}`;
  }

  const parsed = parseDiceFormula(effectiveFormula);
  const terms: DiceTermBreakdown[] = [];
  let total = parsed.flatBonus;
  let isNat20 = false;
  let isNat1 = false;
  let isCrit = false;

  for (const term of parsed.diceTerms) {
    const rawRolls: Array<{ value: number; kept: boolean; exploded?: boolean }> = [];

    for (let i = 0; i < term.count; i++) {
      let value = rng(1, term.sides);
      rawRolls.push({ value, kept: true });

      // Exploding dice safety cap at 12 cascades
      if (term.exploding && term.sides > 1) {
        let cascades = 0;
        while (value === term.sides && cascades < 12) {
          value = rng(1, term.sides);
          rawRolls.push({ value, kept: true, exploded: true });
          cascades++;
        }
      }
    }

    if (term.keepType && term.keepCount !== undefined) {
      const indexed = rawRolls.map((r, idx) => ({ idx, value: r.value }));
      indexed.sort((a, b) => b.value - a.value); // descending
      const keepIndices = new Set<number>();

      if (term.keepType === 'kh') {
        indexed.slice(0, term.keepCount).forEach((item) => keepIndices.add(item.idx));
      } else if (term.keepType === 'kl') {
        indexed.slice(Math.max(0, indexed.length - term.keepCount)).forEach((item) => keepIndices.add(item.idx));
      } else if (term.keepType === 'dh') {
        indexed.slice(term.keepCount).forEach((item) => keepIndices.add(item.idx));
      } else if (term.keepType === 'dl') {
        indexed.slice(0, Math.max(0, indexed.length - term.keepCount)).forEach((item) => keepIndices.add(item.idx));
      }

      rawRolls.forEach((r, idx) => {
        r.kept = keepIndices.has(idx);
      });
    }

    const subtotal =
      term.sign *
      rawRolls.reduce((sum, roll) => (roll.kept ? sum + roll.value : sum), 0);

    // Detect Nat 20 / Nat 1 on primary d20 check rolls
    if (term.sides === 20 && term.sign > 0) {
      const keptD20 = rawRolls.filter((r) => r.kept);
      if (keptD20.length === 1) {
        if (keptD20[0].value === 20) isNat20 = true;
        if (keptD20[0].value >= critThreshold) isCrit = true;
        if (keptD20[0].value === 1) isNat1 = true;
      }
    }

    total += subtotal;
    terms.push({
      raw: term.raw,
      count: term.count,
      sides: term.sides,
      rolls: rawRolls,
      subtotal,
    });
  }

  return {
    id: `roll_${Date.now()}_${cryptoRandomInt(1000, 9999)}`,
    timestamp: Date.now(),
    formula: effectiveFormula,
    label: options.label ?? 'Freier Wurf',
    rollerName: options.rollerName ?? 'Abenteurer',
    role: options.role ?? 'player',
    total,
    terms,
    flatBonus: parsed.flatBonus,
    isNat20,
    isNat1,
    isCrit,
    mode,
    visibility: options.visibility ?? 'public',
    whisperTo: options.whisperTo,
    chatType: 'roll',
  };
}

/**
 * Generates 6 ability scores using 4d6 drop lowest.
 */
export function rollAbilityArray4d6dl1(rng: RandomIntFn = cryptoRandomInt): number[] {
  return Array.from({ length: 6 }, () => evaluateDiceRoll('4d6dl1', { rng }).total).sort((a, b) => b - a);
}
