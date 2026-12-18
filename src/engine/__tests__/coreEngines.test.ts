import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTERS, DEFAULT_WIKI_ENTRIES } from '../../data/defaultCampaign';
import { SRD_SPELLS } from '../../data/srdData';
import {
  cryptoRandomInt,
  doubleFormulaForCrit,
  evaluateDiceRoll,
  parseDiceFormula,
} from '../diceEngine';
import { computeVisibilityPolygon, WallQuadtree } from '../lightingEngine';
import { resolveStatPipeline } from '../modifierPipeline';
import {
  applyLongRestToCharacter,
  applyShortRestToCharacter,
  calculateEncumbrance,
  calculateGridDistanceFt,
  calculateHpDelta,
  calculatePointBuySpent,
  computeMulticlassSpellSlots,
  evaluateEncounterBalance,
  getUpcastDamageFormula,
  resolveArmorClass,
} from '../rulesEngine';
import {
  computeBacklinks,
  extractWikiLinks,
  filterWikiEntriesForRole,
} from '../wikiParser';
import {
  applyRoomRectangleToProject,
  eraseAtPosition,
  MAP_PRESETS,
  placeStructureTileAt,
} from '../mapBuilderTools';
import type { LightWall, StatModifier } from '../../types/dnd';

describe('Dice Engine (Cryptographic RNG & Complex Parser)', () => {
  it('parses complex keep/drop formulas accurately', () => {
    const fixedSeq = [4, 6, 2, 5];
    let i = 0;
    const roll = evaluateDiceRoll('4d6dl1', { rng: () => fixedSeq[i++] });
    expect(roll.total).toBe(15); // drops 2, keeps 6+5+4
    expect(roll.terms[0].rolls.filter((r) => r.kept)).toHaveLength(3);
  });

  it('applies advantage automatically on 1d20 checks and detects Nat 20', () => {
    const seq = [7, 20];
    let i = 0;
    const roll = evaluateDiceRoll('1d20+5', { mode: 'advantage', rng: () => seq[i++] });
    expect(roll.formula).toBe('2d20kh1+5');
    expect(roll.total).toBe(25);
    expect(roll.isNat20).toBe(true);
    expect(roll.isCrit).toBe(true);
    expect(roll.isNat1).toBe(false);
  });

  it('doubles dice counts on crit without doubling flat modifier', () => {
    expect(doubleFormulaForCrit('1d8+4+3d6')).toBe('2d8+6d6+4');
    expect(doubleFormulaForCrit('2d6+3')).toBe('4d6+3');
  });

  it('rejects malformed dice formulas cleanly', () => {
    expect(() => parseDiceFormula('2d20+foo')).toThrow();
  });

  it('keeps cryptoRandomInt strictly within bounds', () => {
    for (let n = 0; n < 200; n++) {
      const v = cryptoRandomInt(1, 20);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(20);
    }
  });
});

describe('Modifier Pipeline (Specific Beats General)', () => {
  it('resolves Base -> Set -> Passive -> Buff and yields full breakdown', () => {
    const mods: StatModifier[] = [
      { id: '1', target: 'ac', stage: 'passive', value: 2, label: 'Schild', sourceType: 'item', enabled: true },
      { id: '2', target: 'ac', stage: 'buff', value: 2, label: 'Schild des Glaubens', sourceType: 'spell', enabled: true },
    ];
    const res = resolveStatPipeline(
      14,
      [{ label: 'Schuppenpanzer', stage: 'base', value: 14, formatted: '14' }],
      mods,
      'ac'
    );
    expect(res.value).toBe(18);
    expect(res.hasOverride).toBe(false);
    expect(res.breakdown).toHaveLength(3);
  });

  it('guarantees Manual Override ALWAYS has the final word', () => {
    const mods: StatModifier[] = [
      { id: '1', target: 'ac', stage: 'passive', value: 5, label: 'Bonus', sourceType: 'item', enabled: true },
      { id: '2', target: 'ac', stage: 'override', value: 22, label: 'DM Hausregel', sourceType: 'manual', enabled: true },
    ];
    const res = resolveStatPipeline(14, [], mods, 'ac');
    expect(res.value).toBe(22);
    expect(res.hasOverride).toBe(true);
  });
});

describe('5e Rules Engine (Multiclass, Delta HP, Concentration, Rests, Distance)', () => {
  it('computes combined 5e Multiclass spell slots separately from Warlock Pact Magic', () => {
    // Wizard 3 (full=3) + Paladin 4 (floor(4/2)=2) => effective caster level 5 -> [4,3,2]
    // Plus Warlock 2 => 2x Level 1 Pact Slots completely separate!
    const slots = computeMulticlassSpellSlots([
      { name: 'Wizard', level: 3, hitDie: 6, spellcastingType: 'full' },
      { name: 'Paladin', level: 4, hitDie: 10, spellcastingType: 'half' },
      { name: 'Warlock', level: 2, hitDie: 8, spellcastingType: 'pact' },
    ]);
    expect(slots.effectiveCasterLevel).toBe(5);
    expect(slots.slotsByLevel[1]).toBe(4);
    expect(slots.slotsByLevel[2]).toBe(3);
    expect(slots.slotsByLevel[3]).toBe(2);
    expect(slots.pactSlots).toBe(2);
    expect(slots.pactSlotLevel).toBe(1);
  });

  it('absorbs Temp HP first, checks Massive Damage Instant Death, and computes Concentration DC', () => {
    // 20 HP, 30 Max HP, 5 Temp HP, takes 28 damage while concentrating
    const hit = calculateHpDelta(20, 30, 5, -28, true);
    expect(hit.absorbedByTemp).toBe(5);
    expect(hit.temp).toBe(0);
    expect(hit.current).toBe(0); // 20 - 23 = -3 -> 0
    expect(hit.massiveDamageInstantDeath).toBe(false);
    expect(hit.concentrationCheckDc).toBe(14); // max(10, floor(28/2))

    // Massive Damage check: 10 HP / 30 Max HP takes 45 damage => overflow 35 >= 30 -> Instant Death!
    const massive = calculateHpDelta(10, 30, 0, -45, false);
    expect(massive.current).toBe(0);
    expect(massive.massiveDamageInstantDeath).toBe(true);
  });

  it('scales Upcast spell damage dice accurately', () => {
    const fireball = SRD_SPELLS.find((s) => s.id === 'fireball')!;
    expect(getUpcastDamageFormula(fireball, 3)).toBe('8d6');
    expect(getUpcastDamageFormula(fireball, 5)).toBe('10d6');
  });

  it('ignores extradimensional containers (Bag of Holding) in Encumbrance', () => {
    const elara = DEFAULT_CHARACTERS[0];
    const enc = calculateEncumbrance(elara.inventory.items, elara.abilities.str);
    // 18lb × 3 Astrolabien inside Bag of Holding must NOT count!
    expect(enc.carriedLb).toBeLessThan(15);
    expect(enc.status).toBe('normal');
  });

  it('recovers Warlock Pact Slots on Short Rest and full resources + exhaustion -1 on Long Rest', () => {
    const thorin = {
      ...DEFAULT_CHARACTERS[1],
      hp: { current: 20, max: 47, temp: 0 },
      conditions: [{ conditionId: 'exhaustion', level: 2 }],
      spellcasting: { ...DEFAULT_CHARACTERS[1].spellcasting, pactSlotsUsed: 2 },
    };
    const afterShort = applyShortRestToCharacter(thorin, 10);
    expect(afterShort.spellcasting.pactSlotsUsed).toBe(0);
    expect(afterShort.hp.current).toBe(30);

    const afterLong = applyLongRestToCharacter(afterShort);
    expect(afterLong.hp.current).toBe(47);
    expect(afterLong.conditions[0].level).toBe(1);
  });

  it('validates Point Buy, Encounter XP difficulty, AC pipeline, and 5-10-5 diagonals', () => {
    expect(calculatePointBuySpent({ str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 })).toEqual({
      spent: 27,
      valid: true,
    });
    expect(resolveArmorClass(DEFAULT_CHARACTERS[0]).value).toBe(16); // 13 Mage Armor + 2 DEX + 1 Cloak
    expect(calculateGridDistanceFt(2, 2, 5, '5e')).toBe(10);
    expect(calculateGridDistanceFt(2, 2, 5, '5-10-5')).toBe(15);

    const enc = evaluateEncounterBalance([5, 5, 5], [700, 50, 50]); // Wight + 2 Skeletons
    expect(enc.rawXp).toBe(800);
    expect(enc.multiplier).toBe(2);
    expect(enc.adjustedXp).toBe(1600);
  });
});

describe('Quadtree Dynamic Lighting Engine', () => {
  it('blocks rays on closed doors/walls and opens visibility when doors open', () => {
    const closedDoor: LightWall = { id: 'd1', x1: 100, y1: 0, x2: 100, y2: 200, kind: 'door', isOpen: false };
    const polyClosed = computeVisibilityPolygon({ x: 50, y: 100 }, 200, [closedDoor], 400, 400);
    // Rays directed toward the closed door span (y in [10..190], right of origin) must stop at x <= 100.1
    const raysTowardDoor = polyClosed.filter((p) => p.x > 50 && p.y >= 10 && p.y <= 190);
    expect(raysTowardDoor.length).toBeGreaterThan(5);
    expect(Math.max(...raysTowardDoor.map((p) => p.x))).toBeLessThanOrEqual(100.1);

    const openDoor: LightWall = { ...closedDoor, isOpen: true };
    const polyOpen = computeVisibilityPolygon({ x: 50, y: 100 }, 200, [openDoor], 400, 400);
    const openRightRays = polyOpen.filter((p) => p.x > 50 && Math.abs(p.y - 100) < 25);
    expect(Math.max(...openRightRays.map((p) => p.x))).toBeGreaterThan(240);

    const qt = new WallQuadtree({ x: 0, y: 0, w: 400, h: 400 });
    qt.insert(closedDoor);
    expect(qt.query({ x: 80, y: 80, w: 40, h: 40 })).toHaveLength(1);
    expect(qt.query({ x: 300, y: 300, w: 40, h: 40 })).toHaveLength(0);
  });
});

describe('Wiki Parser & Strict RLS Visibility Isolation', () => {
  it('extracts [[Wiki-Links]], computes backlinks, and strips DM secrets for Players', () => {
    expect(extractWikiLinks('Siehe [[Aethelgard]] und [[Hohe Bibliothek]].')).toEqual([
      'Aethelgard',
      'Hohe Bibliothek',
    ]);

    const playerView = filterWikiEntriesForRole(DEFAULT_WIKI_ENTRIES, 'player');
    expect(playerView.some((w) => w.dmOnly)).toBe(false);
    expect(playerView.every((w) => w.dmSecrets === '')).toBe(true);

    const aethelgard = DEFAULT_WIKI_ENTRIES.find((w) => w.id === 'wiki_aethelgard')!;
    const dmBacklinks = computeBacklinks(aethelgard, DEFAULT_WIKI_ENTRIES, 'dm');
    const playerBacklinks = computeBacklinks(aethelgard, DEFAULT_WIKI_ENTRIES, 'player');
    // Kult der Asche (dmOnly) links to Aethelgard -> visible to DM, hidden from Player!
    expect(dmBacklinks.length).toBeGreaterThan(playerBacklinks.length);
  });
});

describe('Map-Builder Studio Tools (Room Rectangle, Drag Walls, Eraser, Presets)', () => {
  it('carves a complete room with floor, perimeter walls, and automatic centered door', () => {
    const empty = MAP_PRESETS.find((p) => p.id === 'leer')!.build();
    const withRoom = applyRoomRectangleToProject(empty, 2, 2, 6, 6, {
      floorTerrainId: 'terrain_tavern_wood',
      wallAssetId: 'wall_timber',
      autoDoor: true,
    });
    // 5x5 perimeter = 16 border cells (15 walls + 1 door)
    expect(withRoom.gridTiles).toHaveLength(16);
    expect(withRoom.gridTiles.filter((t) => t.assetId === 'wall_door_wood')).toHaveLength(1);
    expect(withRoom.terrainStrokes).toHaveLength(1);
    expect(withRoom.terrainStrokes[0].points).toHaveLength(9); // 3x3 interior cells
  });

  it('deduplicates continuous drag-wall placement and erases cleanly', () => {
    const empty = MAP_PRESETS.find((p) => p.id === 'leer')!.build();
    const once = placeStructureTileAt(empty, 4, 4, 'wall_dungeon_stone', 0);
    const twice = placeStructureTileAt(once, 4, 4, 'wall_dungeon_stone', 0);
    expect(twice).toBe(once); // no redundant history push when dragging over same cell!

    const erased = eraseAtPosition(once, 4.5 * empty.gridSizePx, 4.5 * empty.gridSizePx);
    expect(erased.gridTiles).toHaveLength(0);
  });

  it('generates all 5 starter presets cleanly', () => {
    expect(MAP_PRESETS).toHaveLength(5);
    MAP_PRESETS.forEach((preset) => {
      const built = preset.build();
      expect(built.cols).toBeGreaterThanOrEqual(8);
      expect(built.rows).toBeGreaterThanOrEqual(8);
    });
  });
});

