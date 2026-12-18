import { create } from 'zustand';
import {
  createDefaultMapBuilderProject,
  createDefaultVttMap,
  DEFAULT_CALENDAR,
  DEFAULT_CHARACTERS,
  DEFAULT_COMBATANTS,
  DEFAULT_WIKI_ENTRIES,
} from '../data/defaultCampaign';
import { SRD_MONSTERS, SRD_SPELLS } from '../data/srdData';
import { audioEngine } from '../engine/audioEngine';
import { evaluateDiceRoll, type RollOptions } from '../engine/diceEngine';
import {
  applyLongRestToCharacter,
  applyShortRestToCharacter,
  calculateHpDelta,
  computeMulticlassSpellSlots,
  resolveArmorClass,
  resolveInitiative,
  resolveSavingThrow,
} from '../engine/rulesEngine';
import type {
  CampaignCalendar,
  Character,
  Combatant,
  ConcentrationPrompt,
  DiceRollResult,
  Handout,
  InventoryItem,
  LightSource,
  LightWall,
  MapBuilderProject,
  MapToken,
  Monster,
  Spell,
  SpellTemplate,
  StatModifier,
  TableMode,
  ThemeMode,
  UserRole,
  VttMapState,
  WikiEntry,
} from '../types/dnd';
import {
  broadcastStateSync,
  clearOfflineSnapshot,
  createDebouncedSaver,
  loadSnapshotOffline,
  subscribeStateSync,
} from './persistence';

export type PlayerTab = 'combat' | 'grimoire' | 'inventory' | 'journal' | 'builder';
export type DmTab = 'screen' | 'encounters' | 'wiki' | 'worldmap' | 'audio';
export type VttSubMode = 'battlemap' | 'builder';

export interface PersistedCampaignData {
  campaignName: string;
  characters: Character[];
  activeCharacterId: string;
  spells: Spell[];
  monsters: Monster[];
  combatants: Combatant[];
  combatRound: number;
  activeTurnIndex: number;
  wikiEntries: WikiEntry[];
  calendar: CampaignCalendar;
  regionalMapDataUrl: string | null;
  vttMap: VttMapState;
  mapBuilder: MapBuilderProject;
  rollLog: DiceRollResult[];
  handouts: Handout[];
}

export interface CodexStoreState extends PersistedCampaignData {
  // UI & Session State (Per-tab so Tab 1 can be DM & Tab 2 can be Player!)
  role: UserRole;
  tableMode: TableMode;
  theme: ThemeMode;
  playerTab: PlayerTab;
  dmTab: DmTab;
  vttSubMode: VttSubMode;
  rollMode: 'normal' | 'advantage' | 'disadvantage';
  blindRollEnabled: boolean;
  reduceMotion: boolean;
  commandPaletteOpen: boolean;
  creditsDrawerOpen: boolean;
  diceDrawerOpen: boolean;
  activeHandout: Handout | null;
  concentrationPrompt: ConcentrationPrompt | null;
  lastSavedAt: number | null;
  hydrated: boolean;

  // Navigation & UI Controls
  setRole: (role: UserRole) => void;
  setTableMode: (mode: TableMode) => void;
  setTheme: (theme: ThemeMode) => void;
  setPlayerTab: (tab: PlayerTab) => void;
  setDmTab: (tab: DmTab) => void;
  setVttSubMode: (mode: VttSubMode) => void;
  setActiveCharacterId: (id: string) => void;
  setRollMode: (mode: 'normal' | 'advantage' | 'disadvantage') => void;
  setBlindRollEnabled: (enabled: boolean) => void;
  setReduceMotion: (reduced: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setCreditsDrawerOpen: (open: boolean) => void;
  setDiceDrawerOpen: (open: boolean) => void;
  dismissHandout: () => void;
  dismissConcentrationPrompt: () => void;

  // Dice & Chat Log
  performRoll: (formula: string, options?: RollOptions) => DiceRollResult;
  postChatMessage: (text: string, chatType: 'ic' | 'ooc' | 'system', whisperTo?: string) => void;

  // Delta-based Single Source of Truth HP & Combat Sync (Sheet <-> Initiative <-> VTT Token)
  applyCharacterHpDelta: (characterId: string, delta: number, reason?: string) => void;
  setCharacterTempHp: (characterId: string, tempHp: number) => void;
  applyCombatantHpDelta: (combatantId: string, delta: number, reason?: string) => void;
  applyAoEDamage: (combatantIds: string[], totalDamage: number, saveAbility: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', dc: number, label: string) => void;

  // Character Actions
  updateCharacter: (characterId: string, updater: (c: Character) => Character) => void;
  addCharacter: (char: Character) => void;
  addCharacterModifier: (characterId: string, mod: Omit<StatModifier, 'id'>) => void;
  toggleCharacterModifier: (characterId: string, modId: string) => void;
  removeCharacterModifier: (characterId: string, modId: string) => void;
  toggleCondition: (characterId: string, conditionId: string, level?: number) => void;
  spendSpellSlot: (characterId: string, level: number, usePact?: boolean) => void;
  toggleSpellSlot: (characterId: string, level: number, slotIndex: number, isPact?: boolean) => void;
  setConcentration: (characterId: string, spellId: string | null) => void;
  togglePreparedSpell: (characterId: string, spellId: string) => void;
  shortRestCharacter: (characterId: string, hitDieHeal?: number) => void;
  longRestCharacter: (characterId: string) => void;
  rollDeathSave: (characterId: string) => void;
  resolveConcentrationCheck: (characterId: string, dc: number) => void;
  addInventoryItem: (characterId: string, item: Omit<InventoryItem, 'id'>) => void;
  updateInventoryItem: (characterId: string, itemId: string, patch: Partial<InventoryItem>) => void;
  removeInventoryItem: (characterId: string, itemId: string) => void;

  // Combat & Initiative Tracker
  addCombatant: (combatant: Omit<Combatant, 'id'>) => void;
  removeCombatant: (id: string) => void;
  updateCombatant: (id: string, patch: Partial<Combatant>) => void;
  sortCombatants: () => void;
  nextTurn: () => void;
  prevTurn: () => void;
  resetCombat: () => void;
  launchEncounter: (monsters: Array<{ monster: Monster; count: number }>, spawnOnMap: boolean) => void;

  // Compendium & Homebrew
  mergeCompendium: (spells: Spell[], monsters: Monster[]) => void;
  addHomebrewMonster: (monster: Monster) => void;
  addHomebrewSpell: (spell: Spell) => void;

  // World Codex Wiki & Calendar & Handouts
  upsertWikiEntry: (entry: WikiEntry) => void;
  deleteWikiEntry: (id: string) => void;
  updateCalendar: (patch: Partial<CampaignCalendar>) => void;
  advanceCalendarDay: (days?: number) => void;
  setRegionalMapDataUrl: (dataUrl: string | null) => void;
  pushHandout: (handout: Omit<Handout, 'id' | 'sentAt'>) => void;

  // VTT & Map-Builder Studio
  updateVttMap: (updater: (map: VttMapState) => VttMapState) => void;
  moveToken: (tokenId: string, x: number, y: number) => void;
  addTokenToMap: (token: Omit<MapToken, 'id'>) => void;
  removeTokenFromMap: (tokenId: string) => void;
  toggleDoorWall: (wallId: string) => void;
  addWall: (wall: Omit<LightWall, 'id'>) => void;
  addLightSource: (light: Omit<LightSource, 'id'>) => void;
  addSpellTemplate: (tpl: Omit<SpellTemplate, 'id'>) => void;
  clearSpellTemplates: () => void;
  updateMapBuilder: (updater: (proj: MapBuilderProject) => MapBuilderProject) => void;
  mapBuilderPast: MapBuilderProject[];
  mapBuilderFuture: MapBuilderProject[];
  undoMapBuilder: () => void;
  redoMapBuilder: () => void;
  applyBakedMapToVtt: (bakedDataUrl: string, walls: LightWall[], lightSources: LightSource[]) => void;

  // Persistence & Backup
  hydrateFromStorage: () => Promise<void>;
  exportCampaignJson: () => PersistedCampaignData;
  importCampaignJson: (data: Partial<PersistedCampaignData>) => void;
  resetDemoCampaign: () => Promise<void>;
}

const debouncedSave = createDebouncedSaver(500);

function extractPersisted(state: CodexStoreState): PersistedCampaignData {
  return {
    campaignName: state.campaignName,
    characters: state.characters,
    activeCharacterId: state.activeCharacterId,
    spells: state.spells,
    monsters: state.monsters,
    combatants: state.combatants,
    combatRound: state.combatRound,
    activeTurnIndex: state.activeTurnIndex,
    wikiEntries: state.wikiEntries,
    calendar: state.calendar,
    regionalMapDataUrl: state.regionalMapDataUrl,
    vttMap: state.vttMap,
    mapBuilder: state.mapBuilder,
    rollLog: state.rollLog.slice(0, 120),
    handouts: state.handouts.slice(0, 30),
  };
}

function buildInitialData(): PersistedCampaignData {
  const mapBuilder = createDefaultMapBuilderProject();
  const vttMap = createDefaultVttMap(mapBuilder);
  return {
    campaignName: 'Die Chroniken von Aethelgard',
    characters: DEFAULT_CHARACTERS,
    activeCharacterId: DEFAULT_CHARACTERS[0].id,
    spells: SRD_SPELLS,
    monsters: SRD_MONSTERS,
    combatants: DEFAULT_COMBATANTS,
    combatRound: 1,
    activeTurnIndex: 0,
    wikiEntries: DEFAULT_WIKI_ENTRIES,
    calendar: DEFAULT_CALENDAR,
    regionalMapDataUrl: null,
    vttMap,
    mapBuilder,
    rollLog: [
      {
        id: 'roll_welcome',
        timestamp: Date.now() - 60000,
        formula: '1d20+6',
        label: 'Arkane Kunde — Sterneninschrift',
        rollerName: 'Elara Silbersang',
        role: 'player',
        total: 23,
        terms: [{ raw: '1d20', count: 1, sides: 20, rolls: [{ value: 17, kept: true }], subtotal: 17 }],
        flatBonus: 6,
        isNat20: false,
        isNat1: false,
        isCrit: false,
        mode: 'normal',
        visibility: 'public',
        chatType: 'roll',
      },
    ],
    handouts: [],
  };
}

let isApplyingExternalSync = false;

export const useCodexStore = create<CodexStoreState>((set, get) => {
  const persistAndBroadcast = () => {
    if (isApplyingExternalSync) return;
    const snap = extractPersisted(get());
    debouncedSave(snap, () => {
      set({ lastSavedAt: Date.now() });
    });
    broadcastStateSync(snap);
  };

  const mutate = (updater: (s: CodexStoreState) => Partial<CodexStoreState>) => {
    set((s) => updater(s));
    persistAndBroadcast();
  };

  return {
    ...buildInitialData(),

    role: 'player',
    tableMode: 'table',
    theme: 'obsidian',
    playerTab: 'combat',
    dmTab: 'screen',
    vttSubMode: 'battlemap',
    rollMode: 'normal',
    blindRollEnabled: false,
    reduceMotion: false,
    commandPaletteOpen: false,
    creditsDrawerOpen: false,
    diceDrawerOpen: false,
    activeHandout: null,
    concentrationPrompt: null,
    lastSavedAt: null,
    hydrated: false,
    mapBuilderPast: [],
    mapBuilderFuture: [],

    setRole: (role) => set({ role }),
    setTableMode: (tableMode) => set({ tableMode }),
    setTheme: (theme) => {
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', theme);
      }
      set({ theme });
    },
    setPlayerTab: (playerTab) => set({ playerTab }),
    setDmTab: (dmTab) => set({ dmTab }),
    setVttSubMode: (vttSubMode) => set({ vttSubMode }),
    setActiveCharacterId: (activeCharacterId) => set({ activeCharacterId }),
    setRollMode: (rollMode) => set({ rollMode }),
    setBlindRollEnabled: (blindRollEnabled) => set({ blindRollEnabled }),
    setReduceMotion: (reduceMotion) => set({ reduceMotion }),
    setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
    setCreditsDrawerOpen: (creditsDrawerOpen) => set({ creditsDrawerOpen }),
    setDiceDrawerOpen: (diceDrawerOpen) => set({ diceDrawerOpen }),
    dismissHandout: () => set({ activeHandout: null }),
    dismissConcentrationPrompt: () => set({ concentrationPrompt: null }),

    performRoll: (formula, options = {}) => {
      const state = get();
      const activeChar = state.characters.find((c) => c.id === state.activeCharacterId);
      const visibility =
        options.visibility ?? (state.blindRollEnabled && state.role === 'player' ? 'blind' : 'public');

      const result = evaluateDiceRoll(formula, {
        rollerName: options.rollerName ?? (state.role === 'dm' ? 'Dungeon Master' : activeChar?.name ?? 'Abenteurer'),
        role: options.role ?? state.role,
        mode: options.mode ?? state.rollMode,
        visibility,
        ...options,
      });

      // Audio Micro-Interaction
      if (result.isNat20) {
        void audioEngine.playSfx('nat20');
      } else if (result.isNat1) {
        void audioEngine.playSfx('nat1');
      } else {
        void audioEngine.playSfx('dice');
      }

      mutate((s) => ({
        rollLog: [result, ...s.rollLog].slice(0, 120),
        // Reset one-shot adv/dis back to normal after rolling for low friction
        rollMode: 'normal',
      }));

      return result;
    },

    postChatMessage: (text, chatType, whisperTo) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      // Support slash commands: /r <formula> and /w <target> <msg>
      if (trimmed.startsWith('/r ') || trimmed.startsWith('/roll ')) {
        const formula = trimmed.replace(/^\/(r|roll)\s+/i, '');
        try {
          get().performRoll(formula, { label: 'Chat-Wurf' });
          return;
        } catch {
          // fall through as system notice
        }
      }

      let finalWhisper = whisperTo;
      let finalMsg = trimmed;
      let visibility: DiceRollResult['visibility'] = 'public';
      if (trimmed.startsWith('/w ')) {
        const parts = trimmed.slice(3).trim().split(/\s+/);
        if (parts.length >= 2) {
          finalWhisper = parts[0];
          finalMsg = parts.slice(1).join(' ');
          visibility = 'whisper';
        }
      } else if (finalWhisper) {
        visibility = 'whisper';
      }

      const state = get();
      const activeChar = state.characters.find((c) => c.id === state.activeCharacterId);
      const entry: DiceRollResult = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        formula: '',
        label: chatType === 'ic' ? 'In-Character' : chatType === 'ooc' ? 'OOC' : 'System',
        rollerName: state.role === 'dm' ? 'Dungeon Master' : activeChar?.name ?? 'Spieler',
        role: state.role,
        total: 0,
        terms: [],
        flatBonus: 0,
        isNat20: false,
        isNat1: false,
        isCrit: false,
        mode: 'normal',
        visibility,
        whisperTo: finalWhisper,
        chatType,
        message: finalMsg,
      };

      mutate((s) => ({
        rollLog: [entry, ...s.rollLog].slice(0, 120),
      }));
    },

    /**
     * Delta-based HP synchronization (SSOT across Sheet, Initiative Tracker & Battlemap Tokens!).
     */
    applyCharacterHpDelta: (characterId, delta, reason) => {
      const state = get();
      const target = state.characters.find((c) => c.id === characterId);
      if (!target || delta === 0) return;

      const isConc = Boolean(target.spellcasting.concentratingOnSpellId);
      const outcome = calculateHpDelta(target.hp.current, target.hp.max, target.hp.temp, delta, isConc);
      const concSpell = state.spells.find((sp) => sp.id === target.spellcasting.concentratingOnSpellId);

      const nextPrompt: ConcentrationPrompt | null =
        outcome.concentrationCheckDc !== null && concSpell
          ? {
              id: `conc_${Date.now()}`,
              characterId: target.id,
              characterName: target.name,
              spellId: concSpell.id,
              spellName: concSpell.nameDe,
              damageTaken: outcome.damageApplied,
              dc: outcome.concentrationCheckDc,
            }
          : state.concentrationPrompt;

      mutate((s) => ({
        characters: s.characters.map((c) =>
          c.id === characterId
            ? {
                ...c,
                hp: {
                  ...c.hp,
                  current: outcome.current,
                  temp: outcome.temp,
                  massiveDamageWarning: outcome.massiveDamageInstantDeath,
                },
                deathSaves: outcome.current > 0 ? { successes: 0, failures: 0 } : c.deathSaves,
              }
            : c
        ),
        combatants: s.combatants.map((cb) =>
          cb.entityType === 'character' && cb.entityId === characterId
            ? { ...cb, hp: outcome.current, tempHp: outcome.temp }
            : cb
        ),
        concentrationPrompt: nextPrompt,
      }));

      if (reason) {
        const signStr = delta > 0 ? `+${delta} TP Heilung` : `${delta} TP Schaden`;
        const extra = outcome.massiveDamageInstantDeath
          ? ' ⚠️ MASSIVER SCHADEN (SOFORTTOD-SCHWELLE!)'
          : outcome.absorbedByTemp > 0
            ? ` (${outcome.absorbedByTemp} durch Temp-TP absorbiert)`
            : '';
        get().postChatMessage(`${target.name}: ${signStr} (${reason})${extra}`, 'system');
      }
    },

    setCharacterTempHp: (characterId, tempHp) => {
      const safeTemp = Math.max(0, tempHp);
      mutate((s) => ({
        characters: s.characters.map((c) =>
          c.id === characterId ? { ...c, hp: { ...c.hp, temp: safeTemp } } : c
        ),
        combatants: s.combatants.map((cb) =>
          cb.entityType === 'character' && cb.entityId === characterId ? { ...cb, tempHp: safeTemp } : cb
        ),
      }));
    },

    applyCombatantHpDelta: (combatantId, delta, reason) => {
      const state = get();
      const cb = state.combatants.find((c) => c.id === combatantId);
      if (!cb || delta === 0) return;

      // Delegate character HP deltas to SSOT character pipeline so Sheet + Concentration + Combatant stay 100% synced!
      if (cb.entityType === 'character') {
        state.applyCharacterHpDelta(cb.entityId, delta, reason);
        return;
      }

      const outcome = calculateHpDelta(cb.hp, cb.maxHp, cb.tempHp, delta, Boolean(cb.concentratingOn));
      mutate((s) => ({
        combatants: s.combatants.map((c) =>
          c.id === combatantId ? { ...c, hp: outcome.current, tempHp: outcome.temp } : c
        ),
      }));

      if (reason) {
        get().postChatMessage(
          `${cb.name}: ${delta > 0 ? `+${delta}` : delta} TP (${reason}) → ${outcome.current}/${cb.maxHp} TP`,
          'system'
        );
      }
    },

    applyAoEDamage: (combatantIds, totalDamage, saveAbility, dc, label) => {
      const state = get();
      const summaryLines: string[] = [];

      for (const cid of combatantIds) {
        const cb = state.combatants.find((c) => c.id === cid);
        if (!cb) continue;

        let saveMod = 0;
        if (cb.entityType === 'character') {
          const ch = state.characters.find((c) => c.id === cb.entityId);
          if (ch) saveMod = resolveSavingThrow(ch, saveAbility).value;
        } else {
          const mon = state.monsters.find((m) => m.id === cb.entityId);
          if (mon) {
            saveMod = mon.saves?.[saveAbility] ?? Math.floor((mon.abilities[saveAbility] - 10) / 2);
          }
        }

        const saveRoll = evaluateDiceRoll(`1d20${saveMod >= 0 ? `+${saveMod}` : saveMod}`);
        const passed = saveRoll.total >= dc;
        const dmg = passed ? Math.floor(totalDamage / 2) : totalDamage;
        get().applyCombatantHpDelta(cid, -dmg);
        summaryLines.push(
          `${cb.name}: Save ${saveRoll.total} vs SG ${dc} (${passed ? 'Erfolg → ½' : 'Fehlschlag'}) = -${dmg} TP`
        );
      }

      if (summaryLines.length > 0) {
        get().postChatMessage(`AoE „${label}“ (${totalDamage} Basis): ${summaryLines.join(' | ')}`, 'system');
      }
    },

    updateCharacter: (characterId, updater) => {
      mutate((s) => {
        const nextChars = s.characters.map((c) => (c.id === characterId ? updater(c) : c));
        const updated = nextChars.find((c) => c.id === characterId);
        return {
          characters: nextChars,
          combatants: updated
            ? s.combatants.map((cb) =>
                cb.entityType === 'character' && cb.entityId === characterId
                  ? {
                      ...cb,
                      name: updated.name,
                      hp: updated.hp.current,
                      maxHp: updated.hp.max,
                      tempHp: updated.hp.temp,
                      ac: resolveArmorClass(updated).value,
                      conditions: updated.conditions,
                      concentratingOn: updated.spellcasting.concentratingOnSpellId
                        ? s.spells.find((sp) => sp.id === updated.spellcasting.concentratingOnSpellId)?.nameDe ?? null
                        : null,
                    }
                  : cb
              )
            : s.combatants,
        };
      });
    },

    addCharacter: (char) => {
      mutate((s) => ({
        characters: [...s.characters, char],
        activeCharacterId: char.id,
      }));
    },

    addCharacterModifier: (characterId, mod) => {
      get().updateCharacter(characterId, (c) => ({
        ...c,
        modifiers: [
          ...c.modifiers,
          { ...mod, id: `mod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` },
        ],
      }));
    },

    toggleCharacterModifier: (characterId, modId) => {
      get().updateCharacter(characterId, (c) => ({
        ...c,
        modifiers: c.modifiers.map((m) => (m.id === modId ? { ...m, enabled: !m.enabled } : m)),
      }));
    },

    removeCharacterModifier: (characterId, modId) => {
      get().updateCharacter(characterId, (c) => ({
        ...c,
        modifiers: c.modifiers.filter((m) => m.id !== modId),
      }));
    },

    toggleCondition: (characterId, conditionId, level) => {
      get().updateCharacter(characterId, (c) => {
        const exists = c.conditions.find((cond) => cond.conditionId === conditionId);
        if (exists && level === undefined) {
          return { ...c, conditions: c.conditions.filter((cond) => cond.conditionId !== conditionId) };
        }
        if (exists && level !== undefined) {
          return {
            ...c,
            conditions:
              level <= 0
                ? c.conditions.filter((cond) => cond.conditionId !== conditionId)
                : c.conditions.map((cond) => (cond.conditionId === conditionId ? { ...cond, level } : cond)),
          };
        }
        return {
          ...c,
          conditions: [...c.conditions, { conditionId, level: conditionId === 'exhaustion' ? level ?? 1 : undefined }],
        };
      });
    },

    spendSpellSlot: (characterId, level, usePact = false) => {
      const char = get().characters.find((c) => c.id === characterId);
      if (!char || level === 0) return;
      const computed = computeMulticlassSpellSlots(char.classes);
      void audioEngine.playSfx('spell');

      get().updateCharacter(characterId, (c) => {
        if (usePact && computed.pactSlots > 0) {
          return {
            ...c,
            spellcasting: {
              ...c.spellcasting,
              pactSlotsUsed: Math.min(computed.pactSlots, c.spellcasting.pactSlotsUsed + 1),
            },
          };
        }
        const maxSlots = computed.slotsByLevel[level] ?? 0;
        const used = c.spellcasting.slotsUsed[level] ?? 0;
        return {
          ...c,
          spellcasting: {
            ...c.spellcasting,
            slotsUsed: { ...c.spellcasting.slotsUsed, [level]: Math.min(maxSlots, used + 1) },
          },
        };
      });
    },

    toggleSpellSlot: (characterId, level, slotIndex, isPact = false) => {
      const char = get().characters.find((c) => c.id === characterId);
      if (!char) return;
      const computed = computeMulticlassSpellSlots(char.classes);

      get().updateCharacter(characterId, (c) => {
        if (isPact) {
          const remaining = computed.pactSlots - c.spellcasting.pactSlotsUsed;
          const isFilled = slotIndex < remaining;
          const nextUsed = isFilled
            ? Math.min(computed.pactSlots, c.spellcasting.pactSlotsUsed + 1)
            : Math.max(0, c.spellcasting.pactSlotsUsed - 1);
          return { ...c, spellcasting: { ...c.spellcasting, pactSlotsUsed: nextUsed } };
        }
        const maxSlots = computed.slotsByLevel[level] ?? 0;
        const used = c.spellcasting.slotsUsed[level] ?? 0;
        const remaining = maxSlots - used;
        const isFilled = slotIndex < remaining;
        const nextUsed = isFilled ? Math.min(maxSlots, used + 1) : Math.max(0, used - 1);
        return {
          ...c,
          spellcasting: {
            ...c.spellcasting,
            slotsUsed: { ...c.spellcasting.slotsUsed, [level]: nextUsed },
          },
        };
      });
    },

    setConcentration: (characterId, spellId) => {
      get().updateCharacter(characterId, (c) => ({
        ...c,
        spellcasting: { ...c.spellcasting, concentratingOnSpellId: spellId },
      }));
    },

    togglePreparedSpell: (characterId, spellId) => {
      get().updateCharacter(characterId, (c) => {
        const has = c.spellcasting.preparedSpellIds.includes(spellId);
        return {
          ...c,
          spellcasting: {
            ...c.spellcasting,
            preparedSpellIds: has
              ? c.spellcasting.preparedSpellIds.filter((id) => id !== spellId)
              : [...c.spellcasting.preparedSpellIds, spellId],
          },
        };
      });
    },

    shortRestCharacter: (characterId, hitDieHeal = 0) => {
      const char = get().characters.find((c) => c.id === characterId);
      if (!char) return;
      get().updateCharacter(characterId, (c) => applyShortRestToCharacter(c, hitDieHeal));
      get().postChatMessage(
        `${char.name} schließt eine Kurze Rast ab (Paktmagie & Kurze-Rast-Ressourcen regeneriert${hitDieHeal > 0 ? `, +${hitDieHeal} TP` : ''}).`,
        'system'
      );
    },

    longRestCharacter: (characterId) => {
      const char = get().characters.find((c) => c.id === characterId);
      if (!char) return;
      get().updateCharacter(characterId, (c) => applyLongRestToCharacter(c));
      get().postChatMessage(
        `${char.name} beendet eine Lange Rast — volle TP, alle Zauberplätze, Ressourcen & Trefferwürfel erholt.`,
        'system'
      );
    },

    rollDeathSave: (characterId) => {
      const char = get().characters.find((c) => c.id === characterId);
      if (!char) return;
      const roll = get().performRoll('1d20', { label: 'Todesrettungswurf', rollerName: char.name });

      get().updateCharacter(characterId, (c) => {
        if (roll.isNat20) {
          return {
            ...c,
            hp: { ...c.hp, current: 1 },
            deathSaves: { successes: 0, failures: 0 },
          };
        }
        if (roll.isNat1) {
          return {
            ...c,
            deathSaves: { ...c.deathSaves, failures: Math.min(3, c.deathSaves.failures + 2) },
          };
        }
        if (roll.total >= 10) {
          return {
            ...c,
            deathSaves: { ...c.deathSaves, successes: Math.min(3, c.deathSaves.successes + 1) },
          };
        }
        return {
          ...c,
          deathSaves: { ...c.deathSaves, failures: Math.min(3, c.deathSaves.failures + 1) },
        };
      });
    },

    resolveConcentrationCheck: (characterId, dc) => {
      const char = get().characters.find((c) => c.id === characterId);
      if (!char) return;
      const conSave = resolveSavingThrow(char, 'con').value;
      const roll = get().performRoll(`1d20${conSave >= 0 ? `+${conSave}` : conSave}`, {
        label: `Konzentrationsprobe (SG ${dc})`,
        rollerName: char.name,
      });

      if (roll.total < dc) {
        get().setConcentration(characterId, null);
        get().postChatMessage(`⚠️ ${char.name} verliert die Konzentration (${roll.total} < SG ${dc})!`, 'system');
      } else {
        get().postChatMessage(`✓ ${char.name} hält die Konzentration (${roll.total} ≥ SG ${dc})!`, 'system');
      }
      set({ concentrationPrompt: null });
    },

    addInventoryItem: (characterId, item) => {
      get().updateCharacter(characterId, (c) => ({
        ...c,
        inventory: {
          ...c.inventory,
          items: [
            ...c.inventory.items,
            { ...item, id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` },
          ],
        },
      }));
    },

    updateInventoryItem: (characterId, itemId, patch) => {
      get().updateCharacter(characterId, (c) => ({
        ...c,
        inventory: {
          ...c.inventory,
          items: c.inventory.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
        },
      }));
    },

    removeInventoryItem: (characterId, itemId) => {
      get().updateCharacter(characterId, (c) => ({
        ...c,
        inventory: {
          ...c.inventory,
          items: c.inventory.items.filter((it) => it.id !== itemId),
        },
      }));
    },

    addCombatant: (combatant) => {
      mutate((s) => ({
        combatants: [
          ...s.combatants,
          { ...combatant, id: `comb_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` },
        ],
      }));
    },

    removeCombatant: (id) => {
      mutate((s) => {
        const next = s.combatants.filter((c) => c.id !== id);
        return {
          combatants: next,
          activeTurnIndex: Math.min(s.activeTurnIndex, Math.max(0, next.length - 1)),
        };
      });
    },

    updateCombatant: (id, patch) => {
      mutate((s) => ({
        combatants: s.combatants.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
    },

    sortCombatants: () => {
      mutate((s) => ({
        combatants: [...s.combatants].sort((a, b) =>
          b.initiative !== a.initiative ? b.initiative - a.initiative : b.dexMod - a.dexMod
        ),
        activeTurnIndex: 0,
      }));
    },

    nextTurn: () => {
      const s = get();
      if (s.combatants.length === 0) return;
      void audioEngine.playSfx('turn');
      const nextIdx = (s.activeTurnIndex + 1) % s.combatants.length;
      const nextRound = nextIdx === 0 ? s.combatRound + 1 : s.combatRound;
      mutate(() => ({
        activeTurnIndex: nextIdx,
        combatRound: nextRound,
      }));
    },

    prevTurn: () => {
      const s = get();
      if (s.combatants.length === 0) return;
      const prevIdx = (s.activeTurnIndex - 1 + s.combatants.length) % s.combatants.length;
      const prevRound =
        s.activeTurnIndex === 0 && s.combatRound > 1 ? s.combatRound - 1 : s.combatRound;
      mutate(() => ({
        activeTurnIndex: prevIdx,
        combatRound: prevRound,
      }));
    },

    resetCombat: () => {
      mutate(() => ({
        combatRound: 1,
        activeTurnIndex: 0,
      }));
    },

    launchEncounter: (entries, spawnOnMap) => {
      const s = get();
      // Keep party characters, roll initiative for new monsters (grouped by monster type for fast mob handling!)
      const partyCombatants: Combatant[] = s.characters.map((ch) => {
        const initMod = resolveInitiative(ch).value;
        const rolled = evaluateDiceRoll(`1d20${initMod >= 0 ? `+${initMod}` : initMod}`).total;
        return {
          id: `comb_${ch.id}`,
          entityType: 'character',
          entityId: ch.id,
          name: ch.name,
          initiative: rolled,
          dexMod: initMod,
          hp: ch.hp.current,
          maxHp: ch.hp.max,
          tempHp: ch.hp.temp,
          ac: resolveArmorClass(ch).value,
          conditions: ch.conditions,
          concentratingOn: ch.spellcasting.concentratingOnSpellId
            ? s.spells.find((sp) => sp.id === ch.spellcasting.concentratingOnSpellId)?.nameDe ?? null
            : null,
          tokenColor: ch.portraitColor,
        };
      });

      const monsterCombatants: Combatant[] = [];
      const newTokens: MapToken[] = [];
      const gs = s.vttMap.gridSizePx;
      let spawnIdx = 0;

      for (const { monster, count } of entries) {
        const dexMod = Math.floor((monster.abilities.dex - 10) / 2);
        // Group Initiative for identical mobs
        const groupInit = evaluateDiceRoll(`1d20${dexMod >= 0 ? `+${dexMod}` : dexMod}`).total;
        const groupId = count > 1 ? `grp_${monster.id}_${Date.now()}` : undefined;

        for (let i = 0; i < count; i++) {
          const cid = `comb_${monster.id}_${Date.now()}_${i}`;
          const label = count > 1 ? `${monster.nameDe} #${i + 1}` : monster.nameDe;
          monsterCombatants.push({
            id: cid,
            entityType: 'monster',
            entityId: monster.id,
            name: label,
            initiative: groupInit,
            dexMod,
            hp: monster.maxHp,
            maxHp: monster.maxHp,
            tempHp: 0,
            ac: monster.ac,
            conditions: [],
            groupId,
            tokenColor: monster.tokenColor,
          });

          if (spawnOnMap) {
            const col = 10 + (spawnIdx % 5);
            const row = 3 + Math.floor(spawnIdx / 5);
            const sizeCells = monster.size === 'Large' ? 2 : monster.size === 'Huge' ? 3 : 1;
            newTokens.push({
              id: `tok_${cid}`,
              entityType: 'monster',
              entityId: monster.id,
              combatantId: cid,
              label,
              x: (col + 0.5) * gs,
              y: (row + 0.5) * gs,
              sizeCells,
              color: monster.tokenColor,
              icon: monster.nameDe.slice(0, 2).toUpperCase(),
              visionRadiusFt: 60,
              darkvisionFt: 60,
              lightRadiusFt: 0,
            });
            spawnIdx++;
          }
        }
      }

      const sorted = [...partyCombatants, ...monsterCombatants].sort((a, b) =>
        b.initiative !== a.initiative ? b.initiative - a.initiative : b.dexMod - a.dexMod
      );

      mutate((prev) => ({
        combatants: sorted,
        combatRound: 1,
        activeTurnIndex: 0,
        dmTab: 'screen',
        vttMap: spawnOnMap
          ? {
              ...prev.vttMap,
              tokens: [
                ...prev.vttMap.tokens.filter((t) => t.entityType === 'character'),
                ...newTokens,
              ],
            }
          : prev.vttMap,
      }));

      void audioEngine.playSfx('horn');
      get().postChatMessage(
        `⚔️ Neuer Kampf gestartet! ${monsterCombatants.length} Gegner in den Initiative-Tracker übernommen.`,
        'system'
      );
    },

    mergeCompendium: (incomingSpells, incomingMonsters) => {
      mutate((s) => {
        const spellIds = new Set(s.spells.map((sp) => sp.name.toLowerCase()));
        const monsterIds = new Set(s.monsters.map((m) => m.name.toLowerCase()));
        return {
          spells: [
            ...s.spells,
            ...incomingSpells.filter((sp) => !spellIds.has(sp.name.toLowerCase())),
          ],
          monsters: [
            ...s.monsters,
            ...incomingMonsters.filter((m) => !monsterIds.has(m.name.toLowerCase())),
          ],
        };
      });
    },

    addHomebrewMonster: (monster) => {
      mutate((s) => ({
        monsters: [{ ...monster, isHomebrew: true }, ...s.monsters],
      }));
    },

    addHomebrewSpell: (spell) => {
      mutate((s) => ({
        spells: [spell, ...s.spells],
      }));
    },

    upsertWikiEntry: (entry) => {
      mutate((s) => {
        const exists = s.wikiEntries.some((w) => w.id === entry.id);
        return {
          wikiEntries: exists
            ? s.wikiEntries.map((w) => (w.id === entry.id ? { ...entry, updatedAt: Date.now() } : w))
            : [{ ...entry, updatedAt: Date.now() }, ...s.wikiEntries],
        };
      });
    },

    deleteWikiEntry: (id) => {
      mutate((s) => ({
        wikiEntries: s.wikiEntries.filter((w) => w.id !== id),
      }));
    },

    updateCalendar: (patch) => {
      mutate((s) => ({
        calendar: { ...s.calendar, ...patch },
      }));
    },

    advanceCalendarDay: (days = 1) => {
      mutate((s) => {
        let { year, monthIndex, day, moonPhaseIndex } = s.calendar;
        const months = s.calendar.months;
        day += days;
        moonPhaseIndex = (moonPhaseIndex + days) % 8;
        while (day > (months[monthIndex]?.days ?? 30)) {
          day -= months[monthIndex]?.days ?? 30;
          monthIndex++;
          if (monthIndex >= months.length) {
            monthIndex = 0;
            year++;
          }
        }
        return {
          calendar: { ...s.calendar, year, monthIndex, day, moonPhaseIndex },
        };
      });
    },

    setRegionalMapDataUrl: (regionalMapDataUrl) => {
      mutate(() => ({ regionalMapDataUrl }));
    },

    pushHandout: (handoutData) => {
      const handout: Handout = {
        ...handoutData,
        id: `handout_${Date.now()}`,
        sentAt: Date.now(),
      };
      void audioEngine.playSfx('spell');
      mutate((s) => ({
        handouts: [handout, ...s.handouts].slice(0, 30),
        activeHandout: handout,
      }));
    },

    updateVttMap: (updater) => {
      mutate((s) => ({ vttMap: updater(s.vttMap) }));
    },

    moveToken: (tokenId, x, y) => {
      mutate((s) => ({
        vttMap: {
          ...s.vttMap,
          tokens: s.vttMap.tokens.map((t) => (t.id === tokenId ? { ...t, x, y } : t)),
        },
      }));
    },

    addTokenToMap: (token) => {
      mutate((s) => ({
        vttMap: {
          ...s.vttMap,
          tokens: [
            ...s.vttMap.tokens,
            { ...token, id: `tok_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` },
          ],
        },
      }));
    },

    removeTokenFromMap: (tokenId) => {
      mutate((s) => ({
        vttMap: {
          ...s.vttMap,
          tokens: s.vttMap.tokens.filter((t) => t.id !== tokenId),
        },
      }));
    },

    toggleDoorWall: (wallId) => {
      void audioEngine.playSfx('door');
      mutate((s) => ({
        vttMap: {
          ...s.vttMap,
          walls: s.vttMap.walls.map((w) =>
            w.id === wallId && w.kind === 'door' ? { ...w, isOpen: !w.isOpen } : w
          ),
        },
      }));
    },

    addWall: (wall) => {
      mutate((s) => ({
        vttMap: {
          ...s.vttMap,
          walls: [...s.vttMap.walls, { ...wall, id: `wall_${Date.now()}` }],
        },
      }));
    },

    addLightSource: (light) => {
      mutate((s) => ({
        vttMap: {
          ...s.vttMap,
          lightSources: [...s.vttMap.lightSources, { ...light, id: `light_${Date.now()}` }],
        },
      }));
    },

    addSpellTemplate: (tpl) => {
      mutate((s) => ({
        vttMap: {
          ...s.vttMap,
          templates: [...s.vttMap.templates, { ...tpl, id: `tpl_${Date.now()}` }],
        },
      }));
    },

    clearSpellTemplates: () => {
      mutate((s) => ({
        vttMap: { ...s.vttMap, templates: [] },
      }));
    },

    updateMapBuilder: (updater) => {
      mutate((s) => {
        const next = updater(s.mapBuilder);
        if (next === s.mapBuilder) return {};
        return {
          mapBuilderPast: [...s.mapBuilderPast.slice(-34), s.mapBuilder],
          mapBuilderFuture: [],
          mapBuilder: next,
        };
      });
    },

    undoMapBuilder: () => {
      mutate((s) => {
        if (s.mapBuilderPast.length === 0) return {};
        const prev = s.mapBuilderPast[s.mapBuilderPast.length - 1];
        return {
          mapBuilder: prev,
          mapBuilderPast: s.mapBuilderPast.slice(0, -1),
          mapBuilderFuture: [s.mapBuilder, ...s.mapBuilderFuture.slice(0, 34)],
        };
      });
    },

    redoMapBuilder: () => {
      mutate((s) => {
        if (s.mapBuilderFuture.length === 0) return {};
        const next = s.mapBuilderFuture[0];
        return {
          mapBuilder: next,
          mapBuilderPast: [...s.mapBuilderPast.slice(-34), s.mapBuilder],
          mapBuilderFuture: s.mapBuilderFuture.slice(1),
        };
      });
    },

    applyBakedMapToVtt: (bakedDataUrl, walls, lightSources) => {
      mutate((s) => ({
        vttMap: {
          ...s.vttMap,
          cols: s.mapBuilder.cols,
          rows: s.mapBuilder.rows,
          gridSizePx: s.mapBuilder.gridSizePx,
          backgroundDataUrl: bakedDataUrl,
          walls,
          lightSources,
        },
        vttSubMode: 'battlemap',
      }));
      void audioEngine.playSfx('spell');
    },

    hydrateFromStorage: async () => {
      const saved = await loadSnapshotOffline<Partial<PersistedCampaignData>>();
      if (saved && Array.isArray(saved.characters) && saved.characters.length > 0) {
        set((s) => ({
          ...s,
          ...saved,
          hydrated: true,
        }));
      } else {
        set({ hydrated: true });
      }

      // Subscribe to cross-tab live delta sync!
      subscribeStateSync((incoming) => {
        if (!incoming || typeof incoming !== 'object') return;
        const data = incoming as Partial<PersistedCampaignData>;
        const prevHandoutId = get().handouts[0]?.id;
        const nextHandout = data.handouts?.[0];
        isApplyingExternalSync = true;
        set((s) => ({
          ...s,
          ...data,
          activeHandout:
            nextHandout && nextHandout.id !== prevHandoutId ? nextHandout : s.activeHandout,
        }));
        isApplyingExternalSync = false;
      });
    },

    exportCampaignJson: () => extractPersisted(get()),

    importCampaignJson: (data) => {
      mutate((s) => ({
        ...s,
        ...data,
      }));
    },

    resetDemoCampaign: async () => {
      await clearOfflineSnapshot();
      const fresh = buildInitialData();
      set((s) => ({
        ...s,
        ...fresh,
        activeHandout: null,
        concentrationPrompt: null,
      }));
      persistAndBroadcast();
    },
  };
});
