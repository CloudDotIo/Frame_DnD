import React, { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  Plus,
  RotateCcw,
  ScrollText,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trash2,
} from 'lucide-react';
import { QUICK_RULES_REFERENCE } from '../../data/srdData';
import {
  generateLoot,
  generateNpc,
  generateRumor,
  generateTavern,
  generateWeather,
} from '../../engine/generators';
import {
  ABILITY_LABELS,
  resolveArmorClass,
  resolvePassiveSkill,
} from '../../engine/rulesEngine';
import { useCodexStore } from '../../store/useCodexStore';
import type { AbilityKey } from '../../types/dnd';

export const DmScreenCockpit: React.FC = () => {
  const characters = useCodexStore((s) => s.characters);
  const combatants = useCodexStore((s) => s.combatants);
  const combatRound = useCodexStore((s) => s.combatRound);
  const activeTurnIndex = useCodexStore((s) => s.activeTurnIndex);
  const applyCombatantHpDelta = useCodexStore((s) => s.applyCombatantHpDelta);
  const applyAoEDamage = useCodexStore((s) => s.applyAoEDamage);
  const addCombatant = useCodexStore((s) => s.addCombatant);
  const removeCombatant = useCodexStore((s) => s.removeCombatant);
  const updateCombatant = useCodexStore((s) => s.updateCombatant);
  const sortCombatants = useCodexStore((s) => s.sortCombatants);
  const nextTurn = useCodexStore((s) => s.nextTurn);
  const prevTurn = useCodexStore((s) => s.prevTurn);
  const resetCombat = useCodexStore((s) => s.resetCombat);
  const pushHandout = useCodexStore((s) => s.pushHandout);
  const postChatMessage = useCodexStore((s) => s.postChatMessage);
  const upsertWikiEntry = useCodexStore((s) => s.upsertWikiEntry);

  const [selectedAoEIds, setSelectedAoEIds] = useState<string[]>([]);
  const [aoeDamage, setAoeDamage] = useState('28');
  const [aoeDc, setAoeDc] = useState('15');
  const [aoeSave, setAoeSave] = useState<AbilityKey>('dex');
  const [aoeLabel, setAoeLabel] = useState('Feuerball');

  const [hpInputs, setHpInputs] = useState<Record<string, string>>({});
  const [improvResult, setImprovResult] = useState<{ title: string; lines: string[]; rawNpc?: ReturnType<typeof generateNpc> } | null>(null);
  const [lootTier, setLootTier] = useState<1 | 2 | 3 | 4>(2);

  // Handout Studio
  const [handoutTitle, setHandoutTitle] = useState('Versiegelter Brief des Sternenordens');
  const [handoutStyle, setHandoutStyle] = useState<'parchment' | 'arcane' | 'blood'>('parchment');
  const [handoutBody, setHandoutBody] = useState(
    '„An die Sucher der Wahrheit:\nBetretet das Gewölbe nicht ohne Licht. Die Türen der Ostkammer reagieren nur auf den Klang von Messing und Wahrheit.“\n— E. V.'
  );

  // Keyboard Shortcut: Space = Next Turn when not typing in a form field (Blueprint 4.3.3)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
      e.preventDefault();
      nextTurn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextTurn]);

  const toggleAoESelect = (id: string) => {
    setSelectedAoEIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleApplyAoE = () => {
    const dmg = parseInt(aoeDamage, 10);
    const dc = parseInt(aoeDc, 10);
    if (selectedAoEIds.length === 0 || Number.isNaN(dmg) || Number.isNaN(dc)) return;
    applyAoEDamage(selectedAoEIds, dmg, aoeSave, dc, aoeLabel || 'AoE-Effekt');
    setSelectedAoEIds([]);
  };

  const addLairAction = () => {
    addCombatant({
      entityType: 'lair',
      entityId: 'lair_action',
      name: 'Hort-Aktion (Lair Action)',
      initiative: 20,
      dexMod: -99, // Loses ties per 5e rules!
      hp: 1,
      maxHp: 1,
      tempHp: 0,
      ac: 0,
      conditions: [],
      tokenColor: '#d4af37',
    });
    sortCombatants();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Party At-a-Glance Live Bar (B.3.2) */}
      <section className="arcane-surface">
        <div className="panel-header">
          <h2 className="panel-title">
            <Shield size={14} /> Party-Überblick (Live At-a-Glance)
          </h2>
          <span className="text-xs text-muted">Synchronisiert in Echtzeit mit Charakterbögen &amp; Tokens</span>
        </div>
        <div className="panel-body grid-3">
          {characters.map((ch) => {
            const ac = resolveArmorClass(ch).value;
            const pp = resolvePassiveSkill(ch, 'perception');
            const pi = resolvePassiveSkill(ch, 'investigation');
            const pIns = resolvePassiveSkill(ch, 'insight');
            const pct = Math.round((ch.hp.current / Math.max(1, ch.hp.max)) * 100);
            return (
              <div
                key={ch.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--bg-surface-inset)',
                  border: `1px solid ${pct <= 25 ? 'var(--danger)' : 'var(--border-subtle)'}`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong style={{ fontSize: 14 }}>{ch.name}</strong>
                  <span className="badge badge-brass font-mono">RK {ac}</span>
                </div>
                <div className="flex items-center justify-between font-mono text-xs" style={{ marginTop: 6 }}>
                  <span className={pct <= 25 ? 'text-danger' : 'text-success'}>
                    TP {ch.hp.current}/{ch.hp.max}
                    {ch.hp.temp > 0 ? ` (+${ch.hp.temp})` : ''}
                  </span>
                  <span className="text-muted">
                    PW {pp} · NF {pi} · MT {pIns}
                  </span>
                </div>
                <div className="hp-bar-track" style={{ height: 6, marginTop: 6 }}>
                  <div
                    className="hp-bar-fill"
                    style={{
                      width: `${pct}%`,
                      background: pct > 50 ? 'var(--success)' : pct > 25 ? 'var(--warning)' : 'var(--danger)',
                    }}
                  />
                </div>
                {(ch.conditions.length > 0 || ch.spellcasting.concentratingOnSpellId) && (
                  <div className="flex flex-wrap gap-1" style={{ marginTop: 6 }}>
                    {ch.spellcasting.concentratingOnSpellId && (
                      <span className="badge badge-arcane">Konzentration</span>
                    )}
                    {ch.conditions.map((c) => (
                      <span key={c.conditionId} className="badge badge-danger">
                        {c.conditionId}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* LEFT: MASTER INITIATIVE & COMBAT TRACKER (B.3.1) */}
        <section className="arcane-surface">
          <div className="panel-header flex-wrap">
            <div className="panel-title">
              <Swords size={15} /> Master-Initiative-Tracker · Runde {combatRound}
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              <button type="button" className="btn btn-xs" onClick={sortCombatants} title="Sortieren inkl. GES-Tiebreaker">
                <ArrowUpDown size={12} /> Sortieren
              </button>
              <button type="button" className="btn btn-xs" onClick={addLairAction} title="Hort-Aktion auf Initiative 20 hinzufügen">
                <Plus size={12} /> Lair (20)
              </button>
              <button type="button" className="btn btn-xs" onClick={prevTurn} aria-label="Vorheriger Zug">
                <ChevronLeft size={13} />
              </button>
              <button
                id="next-turn-btn"
                type="button"
                className="btn btn-xs btn-primary"
                onClick={nextTurn}
                title="Nächster Zug (Shortcut: Leertaste)"
              >
                Nächster Zug <kbd style={{ marginLeft: 3 }}>Space</kbd> <ChevronRight size={13} />
              </button>
              <button type="button" className="btn btn-xs btn-ghost" onClick={resetCombat} title="Runde zurücksetzen">
                <RotateCcw size={12} />
              </button>
            </div>
          </div>

          <div className="panel-body flex flex-col gap-2">
            {/* AoE Multi-Target Group Damage Panel */}
            {selectedAoEIds.length > 0 && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--danger-soft)',
                  border: '1px solid var(--danger)',
                  marginBottom: 6,
                }}
              >
                <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
                  <strong className="text-xs text-danger">
                    <Flame size={13} style={{ verticalAlign: 'middle' }} /> AoE-Gruppenschaden auf{' '}
                    {selectedAoEIds.length} ausgewählte Ziele (würfelt Saves automatisch!)
                  </strong>
                  <button type="button" className="btn btn-xs btn-ghost" onClick={() => setSelectedAoEIds([])}>
                    Abbrechen
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    className="input"
                    style={{ width: 115, padding: '4px 8px', fontSize: 12 }}
                    value={aoeLabel}
                    onChange={(e) => setAoeLabel(e.target.value)}
                    placeholder="Zauber"
                  />
                  <input
                    type="number"
                    className="input font-mono"
                    style={{ width: 74, padding: '4px 8px', fontSize: 12 }}
                    value={aoeDamage}
                    onChange={(e) => setAoeDamage(e.target.value)}
                    title="Basisschaden"
                  />
                  <select
                    className="select"
                    style={{ width: 78, padding: '4px 6px', fontSize: 12 }}
                    value={aoeSave}
                    onChange={(e) => setAoeSave(e.target.value as AbilityKey)}
                  >
                    {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((k) => (
                      <option key={k} value={k}>
                        {ABILITY_LABELS[k].short}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs">SG</span>
                  <input
                    type="number"
                    className="input font-mono"
                    style={{ width: 62, padding: '4px 6px', fontSize: 12 }}
                    value={aoeDc}
                    onChange={(e) => setAoeDc(e.target.value)}
                  />
                  <button type="button" className="btn btn-xs btn-danger" onClick={handleApplyAoE}>
                    AoE auslösen
                  </button>
                </div>
              </div>
            )}

            {combatants.map((cb, idx) => {
              const isActive = idx === activeTurnIndex;
              const isSelectedAoE = selectedAoEIds.includes(cb.id);
              const hpDeltaStr = hpInputs[cb.id] ?? '';

              return (
                <div
                  key={cb.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 9,
                    background: isActive ? 'var(--bg-active)' : 'var(--bg-surface-inset)',
                    border: `1.5px solid ${
                      isActive ? 'var(--accent-brass)' : isSelectedAoE ? 'var(--danger)' : 'var(--border-subtle)'
                    }`,
                    opacity: cb.hp <= 0 && cb.entityType !== 'lair' ? 0.55 : 1,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      {cb.entityType !== 'lair' && (
                        <input
                          type="checkbox"
                          checked={isSelectedAoE}
                          onChange={() => toggleAoESelect(cb.id)}
                          title="Für AoE-Gruppenschaden auswählen"
                        />
                      )}
                      <input
                        type="number"
                        aria-label={`Initiative für ${cb.name}`}
                        className="input font-mono text-brass"
                        style={{ width: 52, padding: '3px 5px', textAlign: 'center', fontWeight: 700 }}
                        value={cb.initiative}
                        onChange={(e) =>
                          updateCombatant(cb.id, { initiative: parseInt(e.target.value, 10) || 0 })
                        }
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <strong style={{ fontSize: 14 }}>
                            {isActive ? '▶ ' : ''}
                            {cb.name}
                          </strong>
                          {cb.entityType !== 'lair' && (
                            <span className="badge font-mono">RK {cb.ac}</span>
                          )}
                          {cb.concentratingOn && (
                            <span className="badge badge-arcane">K: {cb.concentratingOn}</span>
                          )}
                          {cb.isHidden && <span className="badge badge-warning">Versteckt</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {cb.entityType !== 'lair' && (
                        <>
                          <span
                            className="font-mono text-sm"
                            style={{
                              minWidth: 68,
                              textAlign: 'right',
                              fontWeight: 700,
                              color: cb.hp <= 0 ? 'var(--danger-bright)' : 'var(--text-primary)',
                            }}
                          >
                            {cb.hp}/{cb.maxHp}
                          </span>
                          <input
                            className="input font-mono"
                            style={{ width: 64, padding: '3px 6px', fontSize: 12 }}
                            placeholder="-8/+5"
                            value={hpDeltaStr}
                            onChange={(e) => setHpInputs((p) => ({ ...p, [cb.id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                const val = parseInt(hpDeltaStr, 10);
                                if (!Number.isNaN(val) && val !== 0) {
                                  applyCombatantHpDelta(cb.id, val, 'DM-Tracker');
                                  setHpInputs((p) => ({ ...p, [cb.id]: '' }));
                                }
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-xs btn-danger"
                            onClick={() => {
                              const raw = parseInt(hpDeltaStr, 10);
                              const amt = Number.isNaN(raw) ? 5 : Math.abs(raw);
                              applyCombatantHpDelta(cb.id, -amt, 'DM-Schaden');
                              setHpInputs((p) => ({ ...p, [cb.id]: '' }));
                            }}
                            title="Schaden abziehen (Standard -5)"
                          >
                            −
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs btn-arcane"
                            onClick={() => {
                              const raw = parseInt(hpDeltaStr, 10);
                              const amt = Number.isNaN(raw) ? 5 : Math.abs(raw);
                              applyCombatantHpDelta(cb.id, amt, 'DM-Heilung');
                              setHpInputs((p) => ({ ...p, [cb.id]: '' }));
                            }}
                            title="Heilen (Standard +5)"
                          >
                            +
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => updateCombatant(cb.id, { isHidden: !cb.isHidden })}
                        title="Vor Spielern verbergen / enthüllen"
                      >
                        {cb.isHidden ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs text-danger"
                        onClick={() => removeCombatant(cb.id)}
                        aria-label={`${cb.name} entfernen`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* RIGHT: IMPROVISATION GENERATORS, HANDOUT PUSH & QUICK RULES (B.3.3 & B.3.4) */}
        <div className="flex flex-col gap-4">
          {/* Improv Toolkit */}
          <section className="arcane-surface">
            <div className="panel-header">
              <h2 className="panel-title">
                <Sparkles size={14} /> Improvisations-Werkzeugkasten (1-Klick)
              </h2>
            </div>
            <div className="panel-body flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const npc = generateNpc();
                    setImprovResult({
                      title: `NSC: ${npc.name} (${npc.species} · ${npc.role})`,
                      lines: [
                        `Merkmal: ${npc.trait}`,
                        `Stimme: ${npc.voice}`,
                        `DM-Geheimnis: ${npc.secret}`,
                      ],
                      rawNpc: npc,
                    });
                  }}
                >
                  Zufalls-NSC
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const t = generateTavern();
                    setImprovResult({
                      title: `Taverne „${t.name}“`,
                      lines: [
                        `Wirt: ${t.keeper}`,
                        `Atmosphäre: ${t.atmosphere}`,
                        `Spezialität: ${t.specialty}`,
                        `Aufgeschnapptes Gerücht: ${t.rumor}`,
                      ],
                    });
                  }}
                >
                  Taverne
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const w = generateWeather();
                    setImprovResult({
                      title: `Wetter: ${w.weather}`,
                      lines: [`Reise- & Kampfeffekt: ${w.travelEffect}`],
                    });
                  }}
                >
                  Wetter
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setImprovResult({
                      title: 'Tavernen-Gerücht / Plot-Hook',
                      lines: [generateRumor()],
                    });
                  }}
                >
                  Gerücht
                </button>
                <div className="flex items-center gap-1">
                  <select
                    className="select text-xs"
                    style={{ width: 'auto', padding: '4px 7px' }}
                    value={lootTier}
                    onChange={(e) => setLootTier(Number(e.target.value) as 1 | 2 | 3 | 4)}
                  >
                    <option value={1}>Loot CR 0–4</option>
                    <option value={2}>Loot CR 5–10</option>
                    <option value={3}>Loot CR 11–16</option>
                    <option value={4}>Loot CR 17+</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      const loot = generateLoot(lootTier);
                      setImprovResult({
                        title: `Schatzhort · ${loot.tierLabel}`,
                        lines: [
                          `Münzen: ${loot.coins.pp} PM · ${loot.coins.gp} GM · ${loot.coins.sp} SM · ${loot.coins.cp} KM`,
                          `Wertgegenstände: ${loot.valuables.join(' | ')}`,
                          `Magische Gegenstände: ${loot.magicItems.join(' | ')}`,
                        ],
                      });
                    }}
                  >
                    Loot würfeln
                  </button>
                </div>
              </div>

              {improvResult && (
                <div
                  className="anim-fade-up"
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--bg-surface-inset)',
                    border: '1px solid var(--border-hover)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-brass">{improvResult.title}</strong>
                    <div className="flex gap-1">
                      {improvResult.rawNpc && (
                        <button
                          type="button"
                          className="btn btn-xs btn-arcane"
                          onClick={() => {
                            const npc = improvResult.rawNpc!;
                            upsertWikiEntry({
                              id: `wiki_npc_${Date.now()}`,
                              title: npc.name,
                              category: 'NPC',
                              publicContent: `**${npc.species} · ${npc.role}**\n${npc.trait}. Stimme: *${npc.voice}*.`,
                              dmSecrets: npc.secret,
                              dmOnly: false,
                              tags: ['Impro-NSC', npc.role],
                              updatedAt: Date.now(),
                            });
                            postChatMessage(`📖 ${npc.name} im World Codex Wiki gespeichert!`, 'system');
                          }}
                        >
                          Ins Wiki
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() =>
                          postChatMessage(`${improvResult.title} — ${improvResult.lines[0]}`, 'system')
                        }
                      >
                        In Log
                      </button>
                    </div>
                  </div>
                  <ul className="text-xs" style={{ margin: '8px 0 0', paddingLeft: 16 }}>
                    {improvResult.lines.map((l, i) => (
                      <li key={i} style={{ marginBottom: 3 }}>
                        {l}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>

          {/* Handout Push Studio (B.3.4) */}
          <section className="arcane-surface">
            <div className="panel-header">
              <h2 className="panel-title">
                <ScrollText size={14} /> Handout-Push an Spieler
              </h2>
              <select
                className="select text-xs"
                style={{ width: 'auto', padding: '4px 8px' }}
                value={handoutStyle}
                onChange={(e) => setHandoutStyle(e.target.value as 'parchment' | 'arcane' | 'blood')}
              >
                <option value="parchment">Pergament-Brief</option>
                <option value="arcane">Arkane Inschrift</option>
                <option value="blood">Warnung / Siegel</option>
              </select>
            </div>
            <div className="panel-body flex flex-col gap-2">
              <input
                className="input"
                value={handoutTitle}
                onChange={(e) => setHandoutTitle(e.target.value)}
                placeholder="Titel des Handouts..."
              />
              <textarea
                className="textarea"
                style={{ minHeight: 74 }}
                value={handoutBody}
                onChange={(e) => setHandoutBody(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-sm btn-primary"
                style={{ alignSelf: 'flex-end' }}
                onClick={() =>
                  pushHandout({
                    title: handoutTitle || 'Geheimes Dokument',
                    subtitle: 'Vom Dungeon Master geteilt',
                    body: handoutBody,
                    style: handoutStyle,
                    targetPlayerIds: 'all',
                  })
                }
              >
                <Send size={13} /> Handout an alle Spieler senden
              </button>
            </div>
          </section>

          {/* Quick Rules Reference */}
          <section className="arcane-surface">
            <div className="panel-header">
              <h2 className="panel-title">Schnell-Nachschlagewerk (5e Regeln)</h2>
            </div>
            <div className="panel-body flex flex-col gap-2" style={{ maxHeight: 290, overflowY: 'auto' }}>
              {QUICK_RULES_REFERENCE.map((sec) => (
                <details
                  key={sec.title}
                  style={{
                    padding: '7px 10px',
                    borderRadius: 6,
                    background: 'var(--bg-surface-inset)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13 }} className="text-brass">
                    {sec.title}
                  </summary>
                  <ul className="text-xs text-muted" style={{ margin: '6px 0 0', paddingLeft: 16 }}>
                    {sec.entries.map((entry, i) => (
                      <li key={i} style={{ marginBottom: 3 }}>
                        {entry}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
