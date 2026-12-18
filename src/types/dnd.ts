export type RulesetVersion = '2014' | '2024';
export type UserRole = 'player' | 'dm';
export type TableMode = 'table' | 'vtt';
export type ThemeMode = 'obsidian' | 'vellum';

export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export type SkillKey =
  | 'acrobatics'
  | 'animal_handling'
  | 'arcana'
  | 'athletics'
  | 'deception'
  | 'history'
  | 'insight'
  | 'intimidation'
  | 'investigation'
  | 'medicine'
  | 'nature'
  | 'perception'
  | 'performance'
  | 'persuasion'
  | 'religion'
  | 'sleight_of_hand'
  | 'stealth'
  | 'survival';

export type ProficiencyLevel = 'none' | 'half' | 'proficient' | 'expertise';

export type ModifierStage = 'base' | 'set' | 'passive' | 'buff' | 'override';

export interface StatModifier {
  id: string;
  target: string; // e.g. 'ac', 'str', 'save:con', 'skill:perception', 'speed:walk', 'init', 'spell_dc', 'spell_attack'
  stage: ModifierStage;
  value: number;
  label: string;
  sourceType: 'base' | 'item' | 'feat' | 'spell' | 'condition' | 'manual';
  enabled: boolean;
}

export interface StatBreakdownStep {
  label: string;
  stage: ModifierStage;
  value: number;
  formatted: string;
}

export interface ResolvedStat {
  value: number;
  hasOverride: boolean;
  breakdown: StatBreakdownStep[];
}

export type SpellcastingProgression = 'full' | 'half' | 'third' | 'pact' | 'none';

export interface CharacterClassEntry {
  name: string;
  subclass?: string;
  level: number;
  hitDie: number;
  spellcastingType: SpellcastingProgression;
}

export type ActionCategory = 'action' | 'bonus' | 'reaction' | 'other';

export interface CharacterAttack {
  id: string;
  name: string;
  actionType: ActionCategory;
  ability: AbilityKey;
  proficient: boolean;
  attackBonusExtra: number;
  damageFormula: string;
  damageType: string;
  range: string;
  properties: string[];
  critThreshold?: number; // default 20, e.g. 19 for Champion
  notes?: string;
}

export interface ClassResource {
  id: string;
  name: string;
  current: number;
  max: number;
  recharge: 'short' | 'long';
  actionType?: ActionCategory;
  description: string;
}

export interface ActiveCondition {
  conditionId: string;
  level?: number; // For Exhaustion 1..6
  note?: string;
}

export type ContainerType = 'equipped' | 'backpack' | 'mount' | 'extradimensional';

export interface InventoryItem {
  id: string;
  name: string;
  category: 'weapon' | 'armor' | 'gear' | 'magic' | 'consumable' | 'treasure';
  container: ContainerType;
  quantity: number;
  weightLb: number;
  valueGp: number;
  requiresAttunement?: boolean;
  attuned?: boolean;
  charges?: { current: number; max: number; rechargeNote?: string };
  description: string;
  modifiers?: Omit<StatModifier, 'id'>[];
}

export interface CurrencyPouch {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
}

export interface SessionNote {
  id: string;
  title: string;
  date: string;
  content: string;
  tags: string[];
}

export interface QuestEntry {
  id: string;
  title: string;
  giver: string;
  status: 'active' | 'completed' | 'failed';
  summary: string;
}

export interface NpcNote {
  id: string;
  name: string;
  faction: string;
  disposition: 'verbündet' | 'neutral' | 'misstrauisch' | 'feindlich';
  notes: string;
}

export interface Character {
  id: string;
  name: string;
  title: string;
  ruleset: RulesetVersion;
  species: string;
  background: string;
  alignment: string;
  portraitColor: string;
  portraitIcon: string;
  classes: CharacterClassEntry[];
  abilities: Record<AbilityKey, number>;
  savingThrowProficiencies: AbilityKey[];
  skillProficiencies: Record<SkillKey, ProficiencyLevel>;
  hp: {
    current: number;
    max: number;
    temp: number;
    massiveDamageWarning?: boolean;
  };
  hitDice: Record<number, { total: number; used: number }>;
  deathSaves: {
    successes: number;
    failures: number;
  };
  speeds: {
    walk: number;
    fly: number;
    swim: number;
    climb: number;
  };
  darkvisionFt: number;
  armorConfig: {
    baseAc: number;
    dexCap: number | null; // null = uncapped, 2 = medium, 0 = heavy
    label: string;
    hasShield: boolean;
    shieldBonus: number;
  };
  modifiers: StatModifier[];
  attacks: CharacterAttack[];
  classResources: ClassResource[];
  conditions: ActiveCondition[];
  spellcasting: {
    ability: AbilityKey | null;
    slotsUsed: Record<number, number>;
    pactSlotsUsed: number;
    knownSpellIds: string[];
    preparedSpellIds: string[];
    concentratingOnSpellId: string | null;
  };
  inventory: {
    items: InventoryItem[];
    currency: CurrencyPouch;
    encumbranceEnabled: boolean;
  };
  journal: {
    notes: SessionNote[];
    quests: QuestEntry[];
    npcNotes: NpcNote[];
    personality: {
      traits: string;
      ideals: string;
      bonds: string;
      flaws: string;
      backstory: string;
    };
  };
}

export type SpellSchool =
  | 'Abjuration'
  | 'Conjuration'
  | 'Divination'
  | 'Enchantment'
  | 'Evocation'
  | 'Illusion'
  | 'Necromancy'
  | 'Transmutation';

export interface Spell {
  id: string;
  name: string;
  nameDe: string;
  level: number; // 0 = Cantrip
  school: SpellSchool;
  castingTime: string;
  actionType: ActionCategory;
  range: string;
  components: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  classes: string[];
  description: string;
  damageFormula?: string;
  damageType?: string;
  upcastDicePerLevel?: string; // e.g. '1d6' or '1d8'
  saveAbility?: AbilityKey;
  attackRoll?: boolean;
  aoeShape?: 'circle' | 'cone' | 'line' | 'cube';
  aoeSizeFt?: number;
  source: string;
}

export interface MonsterAction {
  name: string;
  description: string;
  attackBonus?: number;
  damageFormula?: string;
  damageType?: string;
  saveDc?: number;
  saveAbility?: AbilityKey;
}

export interface Monster {
  id: string;
  name: string;
  nameDe: string;
  size: 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge' | 'Gargantuan';
  type: string;
  alignment: string;
  cr: number;
  xp: number;
  ac: number;
  acNote?: string;
  maxHp: number;
  hitDice: string;
  speed: string;
  abilities: Record<AbilityKey, number>;
  saves?: Partial<Record<AbilityKey, number>>;
  skills?: Record<string, number>;
  resistances?: string[];
  immunities?: string[];
  senses: string;
  languages: string;
  traits: Array<{ name: string; description: string }>;
  actions: MonsterAction[];
  legendaryActions?: Array<{ name: string; description: string }>;
  lairActions?: string[];
  tokenColor: string;
  source: string;
  isHomebrew?: boolean;
}

export interface ConditionDefinition {
  id: string;
  nameDe: string;
  nameEn: string;
  summary: string;
  bullets: string[];
  autoEffects: string[];
  hasLevels?: boolean;
  icon: string;
}

export interface Combatant {
  id: string;
  entityType: 'character' | 'monster' | 'lair';
  entityId: string;
  name: string;
  initiative: number;
  dexMod: number;
  hp: number;
  maxHp: number;
  tempHp: number;
  ac: number;
  conditions: ActiveCondition[];
  concentratingOn?: string | null;
  groupId?: string;
  isHidden?: boolean; // DM-only until revealed
  tokenColor: string;
}

export interface DiceTermBreakdown {
  raw: string;
  count: number;
  sides: number;
  rolls: Array<{ value: number; kept: boolean; exploded?: boolean }>;
  subtotal: number;
}

export interface DiceRollResult {
  id: string;
  timestamp: number;
  formula: string;
  label: string;
  rollerName: string;
  role: UserRole;
  total: number;
  terms: DiceTermBreakdown[];
  flatBonus: number;
  isNat20: boolean;
  isNat1: boolean;
  isCrit: boolean;
  mode: 'normal' | 'advantage' | 'disadvantage';
  visibility: 'public' | 'blind' | 'whisper';
  whisperTo?: string;
  chatType: 'roll' | 'ic' | 'ooc' | 'system';
  message?: string;
}

export type WikiCategory = 'Ort' | 'NPC' | 'Fraktion' | 'Quest' | 'Lore' | 'Gottheit' | 'Session';

export interface WikiEntry {
  id: string;
  title: string;
  category: WikiCategory;
  publicContent: string;
  dmSecrets: string; // Stripped for player projection
  dmOnly: boolean; // Entire article hidden from players
  tags: string[];
  updatedAt: number;
  mapPin?: { x: number; y: number; color: string };
}

export interface CalendarEvent {
  id: string;
  year: number;
  monthIndex: number;
  day: number;
  title: string;
  description: string;
  dmOnly: boolean;
}

export interface CampaignCalendar {
  name: string;
  year: number;
  era: string;
  monthIndex: number;
  day: number;
  months: Array<{ name: string; days: number }>;
  weather: string;
  moonPhaseIndex: number; // 0..7
  events: CalendarEvent[];
}

export interface Handout {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  style: 'parchment' | 'arcane' | 'blood' | 'map';
  imageDataUrl?: string;
  sentAt: number;
  targetPlayerIds: 'all' | string[];
}

export interface LightWall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'wall' | 'door' | 'window';
  isOpen?: boolean; // doors can open to let light through
}

export interface LightSource {
  id: string;
  x: number;
  y: number;
  brightRadiusFt: number;
  dimRadiusFt: number;
  color: string;
  flicker?: boolean;
  label?: string;
}

export interface MapToken {
  id: string;
  entityType: 'character' | 'monster' | 'npc';
  entityId: string;
  combatantId?: string;
  label: string;
  x: number; // world px center
  y: number; // world px center
  sizeCells: number; // 1 = Medium, 2 = Large, 3 = Huge
  color: string;
  icon: string;
  visionRadiusFt: number;
  darkvisionFt: number;
  lightRadiusFt: number;
  hiddenFromPlayers?: boolean;
  altitudeFt?: number;
}

export interface FogBrushAction {
  id: string;
  x: number;
  y: number;
  radius: number;
  mode: 'reveal' | 'hide';
}

export interface SpellTemplate {
  id: string;
  shape: 'circle' | 'cone' | 'line' | 'cube';
  x: number;
  y: number;
  angleRad: number;
  sizeFt: number;
  color: string;
  label: string;
}

export interface CanvasStroke {
  id: string;
  color: string;
  width: number;
  layer: 'map' | 'gm';
  points: Array<{ x: number; y: number }>;
}

export interface TerrainBrushStroke {
  id: string;
  terrainId: string;
  brushShape: 'circle' | 'square';
  radiusPx: number;
  points: Array<{ x: number; y: number }>;
}

export interface GridTilePlacement {
  id: string;
  assetId: string;
  col: number;
  row: number;
  rotationDeg: number;
}

export interface PropPlacement {
  id: string;
  assetId: string;
  x: number;
  y: number;
  rotationDeg: number;
  scale: number;
  zIndex: number;
  castsLightFt?: number;
}

export interface MapBuilderProject {
  cols: number;
  rows: number;
  gridSizePx: number;
  baseTerrainId: string;
  terrainStrokes: TerrainBrushStroke[];
  gridTiles: GridTilePlacement[];
  props: PropPlacement[];
}

export interface VttMapState {
  id: string;
  name: string;
  gridType: 'square' | 'hex' | 'gridless';
  gridSizePx: number;
  cols: number;
  rows: number;
  feetPerCell: number;
  diagonalRule: '5e' | '5-10-5';
  backgroundDataUrl: string | null;
  fogMode: 'simple' | 'dynamic' | 'off';
  fogActions: FogBrushAction[];
  walls: LightWall[];
  lightSources: LightSource[];
  tokens: MapToken[];
  drawings: CanvasStroke[];
  templates: SpellTemplate[];
}

export interface ConcentrationPrompt {
  id: string;
  characterId: string;
  characterName: string;
  spellId: string;
  spellName: string;
  damageTaken: number;
  dc: number;
}
