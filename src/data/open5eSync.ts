import type { Monster, Spell, SpellSchool } from '../types/dnd';

/**
 * Live SRD Hydration from Open5e API (CC-BY-4.0) with strict timeout & graceful offline fallback.
 * Blueprint Section 5.1 & 6.5.
 */
interface Open5eSpellRaw {
  slug: string;
  name: string;
  level_int: number;
  school: string;
  casting_time: string;
  range: string;
  components: string;
  duration: string;
  requires_concentration: boolean;
  requires_ritual: boolean;
  dnd_class: string;
  desc: string;
}

interface Open5eMonsterRaw {
  slug: string;
  name: string;
  size: string;
  type: string;
  alignment: string;
  cr: number;
  armor_class: number;
  armor_desc?: string;
  hit_points: number;
  hit_dice: string;
  speed: Record<string, number>;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  senses: string;
  languages: string;
  special_abilities?: Array<{ name: string; desc: string }>;
  actions?: Array<{ name: string; desc: string; attack_bonus?: number; damage_dice?: string }>;
}

const VALID_SCHOOLS: SpellSchool[] = [
  'Abjuration', 'Conjuration', 'Divination', 'Enchantment',
  'Evocation', 'Illusion', 'Necromancy', 'Transmutation',
];

function crToXp(cr: number): number {
  const table: Record<number, number> = {
    0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100,
    5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400,
    13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000,
  };
  return table[cr] ?? Math.max(100, Math.round(cr * 1200));
}

export async function syncCompendiumFromOpen5e(): Promise<{
  spells: Spell[];
  monsters: Monster[];
  error?: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const [spellRes, monsterRes] = await Promise.all([
      fetch('https://api.open5e.com/v1/spells/?document__slug=wotc-srd&limit=45', {
        signal: controller.signal,
      }),
      fetch('https://api.open5e.com/v1/monsters/?document__slug=wotc-srd&limit=35', {
        signal: controller.signal,
      }),
    ]);

    if (!spellRes.ok || !monsterRes.ok) {
      throw new Error(`Open5e HTTP ${spellRes.status} / ${monsterRes.status}`);
    }

    const spellJson = (await spellRes.json()) as { results: Open5eSpellRaw[] };
    const monsterJson = (await monsterRes.json()) as { results: Open5eMonsterRaw[] };

    const spells: Spell[] = (spellJson.results ?? []).map((raw) => {
      const normalizedSchool = (VALID_SCHOOLS.find(
        (s) => s.toLowerCase() === (raw.school ?? '').toLowerCase()
      ) ?? 'Evocation') as SpellSchool;
      const lowerCast = (raw.casting_time ?? '').toLowerCase();
      const actionType = lowerCast.includes('bonus')
        ? 'bonus'
        : lowerCast.includes('reaction')
          ? 'reaction'
          : 'action';
      return {
        id: `open5e_${raw.slug}`,
        name: raw.name,
        nameDe: raw.name,
        level: raw.level_int ?? 0,
        school: normalizedSchool,
        castingTime: raw.casting_time || '1 Aktion',
        actionType,
        range: raw.range || 'Selbst',
        components: raw.components || 'V, G',
        duration: raw.duration || 'Augenblicklich',
        concentration: Boolean(raw.requires_concentration),
        ritual: Boolean(raw.requires_ritual),
        classes: (raw.dnd_class || '')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        description: raw.desc || '',
        source: 'Open5e SRD (CC-BY-4.0)',
      };
    });

    const monsters: Monster[] = (monsterJson.results ?? []).map((raw) => ({
      id: `open5e_${raw.slug}`,
      name: raw.name,
      nameDe: raw.name,
      size: (['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'].includes(raw.size)
        ? raw.size
        : 'Medium') as Monster['size'],
      type: raw.type || 'Kreatur',
      alignment: raw.alignment || 'Neutral',
      cr: Number(raw.cr) || 0,
      xp: crToXp(Number(raw.cr) || 0),
      ac: raw.armor_class || 10,
      acNote: raw.armor_desc || undefined,
      maxHp: raw.hit_points || 10,
      hitDice: raw.hit_dice || '2d8',
      speed: Object.entries(raw.speed ?? { walk: 30 })
        .map(([k, v]) => `${k} ${v} ft`)
        .join(', '),
      abilities: {
        str: raw.strength ?? 10,
        dex: raw.dexterity ?? 10,
        con: raw.constitution ?? 10,
        int: raw.intelligence ?? 10,
        wis: raw.wisdom ?? 10,
        cha: raw.charisma ?? 10,
      },
      senses: raw.senses || 'Pass. Wahrn. 10',
      languages: raw.languages || '—',
      traits: (raw.special_abilities ?? []).map((t) => ({ name: t.name, description: t.desc })),
      actions: (raw.actions ?? []).map((a) => ({
        name: a.name,
        description: a.desc,
        attackBonus: a.attack_bonus,
        damageFormula: a.damage_dice,
      })),
      tokenColor: '#7c2d12',
      source: 'Open5e SRD (CC-BY-4.0)',
    }));

    return { spells, monsters };
  } catch (err) {
    return {
      spells: [],
      monsters: [],
      error:
        err instanceof Error
          ? `Offline-Fallback aktiv (${err.message}). Lokales SRD-Kompendium bleibt vollständig nutzbar.`
          : 'Offline-Fallback aktiv.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
