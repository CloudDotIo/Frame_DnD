import React, { useMemo, useState } from 'react';
import { Crosshair, Play, Plus, Search, Skull, Trash2, Upload } from 'lucide-react';
import { formatSigned } from '../../engine/modifierPipeline';
import { ABILITY_LABELS, evaluateEncounterBalance, getAbilityModifier, getTotalLevel } from '../../engine/rulesEngine';
import { useCodexStore } from '../../store/useCodexStore';
import type { AbilityKey, Monster } from '../../types/dnd';
import { SlideOverDrawer } from '../layout/SlideOverDrawer';

export const EncounterCompendium: React.FC = () => {
  const monsters = useCodexStore((s) => s.monsters);
  const characters = useCodexStore((s) => s.characters);
  const performRoll = useCodexStore((s) => s.performRoll);
  const launchEncounter = useCodexStore((s) => s.launchEncounter);
  const addHomebrewMonster = useCodexStore((s) => s.addHomebrewMonster);

  const [search, setSearch] = useState('');
  const [selectedMonsterId, setSelectedMonsterId] = useState<string>(monsters[0]?.id ?? '');
  const [encounterCounts, setEncounterCounts] = useState<Record<string, number>>({
    wight: 1,
    skeleton: 2,
  });
  const [spawnOnMap, setSpawnOnMap] = useState(true);
  const [homebrewOpen, setHomebrewOpen] = useState(false);

  // Homebrew Monster Form
  const [hbName, setHbName] = useState('');
  const [hbCr, setHbCr] = useState('4');
  const [hbAc, setHbAc] = useState('15');
  const [hbHp, setHbHp] = useState('68');
  const [hbAtkName, setHbAtkName] = useState('Schattenklinge');
  const [hbAtkBonus, setHbAtkBonus] = useState('6');
  const [hbAtkDmg, setHbAtkDmg] = useState('2d6+4');
  const [hbJsonError, setHbJsonError] = useState('');

  const filteredMonsters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monsters
      .filter(
        (m) =>
          !q ||
          m.nameDe.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.type.toLowerCase().includes(q)
      )
      .sort((a, b) => a.cr - b.cr || a.nameDe.localeCompare(b.nameDe));
  }, [monsters, search]);

  const activeMonster = monsters.find((m) => m.id === selectedMonsterId) ?? filteredMonsters[0];

  const encounterList = useMemo(() => {
    return Object.entries(encounterCounts)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => ({
        monster: monsters.find((m) => m.id === id)!,
        count,
      }))
      .filter((e) => Boolean(e.monster));
  }, [encounterCounts, monsters]);

  const partyLevels = characters.map((c) => getTotalLevel(c.classes));
  const monsterXpFlat = encounterList.flatMap((e) => Array.from({ length: e.count }, () => e.monster.xp));
  const balance = evaluateEncounterBalance(partyLevels, monsterXpFlat);

  const adjustEncounter = (monsterId: string, delta: number) => {
    setEncounterCounts((prev) => {
      const next = Math.max(0, (prev[monsterId] ?? 0) + delta);
      return { ...prev, [monsterId]: next };
    });
  };

  const handleSaveHomebrew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hbName.trim()) return;
    const crVal = parseFloat(hbCr) || 1;
    const newMon: Monster = {
      id: `hb_${Date.now()}`,
      name: hbName.trim(),
      nameDe: hbName.trim(),
      size: 'Medium',
      type: 'Homebrew-Kreatur',
      alignment: 'Neutral Böse',
      cr: crVal,
      xp: Math.max(100, Math.round(crVal * 450)),
      ac: parseInt(hbAc, 10) || 14,
      maxHp: parseInt(hbHp, 10) || 45,
      hitDice: '8d8+16',
      speed: '30 ft',
      abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 12 },
      senses: 'Dunkelsicht 60 ft, Pass. Wahrn. 11',
      languages: 'Gemeinsprache',
      traits: [{ name: 'Eigenkreation', description: 'Im lokalen Homebrew-Editor von Codex Arcanum erstellt.' }],
      actions: [
        {
          name: hbAtkName || 'Angriff',
          description: `Nahkampf-Angriff: +${hbAtkBonus}, ${hbAtkDmg} Schaden.`,
          attackBonus: parseInt(hbAtkBonus, 10) || 5,
          damageFormula: hbAtkDmg || '1d8+3',
          damageType: 'Hieb',
        },
      ],
      tokenColor: '#be123c',
      source: 'Lokales Homebrew',
      isHomebrew: true,
    };
    addHomebrewMonster(newMon);
    setSelectedMonsterId(newMon.id);
    setHbName('');
    setHomebrewOpen(false);
  };

  const handleJsonMonsterImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<Monster>;
        if (!parsed.name && !parsed.nameDe) throw new Error('Feld "name" fehlt.');
        const imported: Monster = {
          id: `hb_imp_${Date.now()}`,
          name: parsed.name ?? parsed.nameDe ?? 'Importiertes Monster',
          nameDe: parsed.nameDe ?? parsed.name ?? 'Importiertes Monster',
          size: parsed.size ?? 'Medium',
          type: parsed.type ?? 'Homebrew',
          alignment: parsed.alignment ?? 'Neutral',
          cr: parsed.cr ?? 1,
          xp: parsed.xp ?? 200,
          ac: parsed.ac ?? 13,
          maxHp: parsed.maxHp ?? 30,
          hitDice: parsed.hitDice ?? '4d8+8',
          speed: parsed.speed ?? '30 ft',
          abilities: parsed.abilities ?? { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
          senses: parsed.senses ?? 'Pass. Wahrn. 10',
          languages: parsed.languages ?? '—',
          traits: parsed.traits ?? [],
          actions: parsed.actions ?? [],
          tokenColor: parsed.tokenColor ?? '#991b1b',
          source: 'JSON-Import',
          isHomebrew: true,
        };
        addHomebrewMonster(imported);
        setSelectedMonsterId(imported.id);
        setHbJsonError('');
        setHomebrewOpen(false);
      } catch (err) {
        setHbJsonError(err instanceof Error ? err.message : 'Ungültiges Monster-JSON');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(270px, 340px) 1fr minmax(280px, 340px)', gap: 16, alignItems: 'start' }}>
      {/* LEFT: SEARCHABLE MONSTER COMPENDIUM */}
      <section className="arcane-surface">
        <div className="panel-header">
          <h2 className="panel-title">
            <Skull size={14} /> Monster-Kompendium ({filteredMonsters.length})
          </h2>
          <button type="button" className="btn btn-xs btn-primary" onClick={() => setHomebrewOpen(true)}>
            <Plus size={12} /> Homebrew
          </button>
        </div>
        <div className="panel-body flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Search size={14} className="text-muted" />
            <input
              className="input"
              placeholder="Monster oder Typ suchen..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1" style={{ maxHeight: 540, overflowY: 'auto' }}>
            {filteredMonsters.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2"
                style={{
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: activeMonster?.id === m.id ? 'var(--bg-active)' : 'var(--bg-surface-inset)',
                  border: `1px solid ${activeMonster?.id === m.id ? 'var(--accent-brass)' : 'var(--border-subtle)'}`,
                  cursor: 'pointer',
                }}
                onClick={() => setSelectedMonsterId(m.id)}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{m.nameDe}</div>
                  <div className="text-xs text-muted">
                    HG {m.cr} · RK {m.ac} · {m.maxHp} TP
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-xs btn-arcane"
                  onClick={(e) => {
                    e.stopPropagation();
                    adjustEncounter(m.id, 1);
                  }}
                  title="Zum Encounter hinzufügen"
                >
                  <Plus size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CENTER: INTERACTIVE CLICKABLE STATBLOCK (B.2.1) */}
      <section className="arcane-surface">
        {activeMonster ? (
          <div className="panel-body flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div>
                <h2 style={{ fontSize: 22, color: 'var(--accent-brass)' }}>{activeMonster.nameDe}</h2>
                <div className="text-xs text-muted" style={{ fontStyle: 'italic' }}>
                  {activeMonster.size} {activeMonster.type}, {activeMonster.alignment} · {activeMonster.source}
                </div>
              </div>
              <span className="badge badge-danger font-mono">
                HG {activeMonster.cr} ({activeMonster.xp} EP)
              </span>
            </div>

            <div className="statblock-divider" />

            <div className="grid-3 text-xs">
              <div>
                <span className="text-muted">Rüstungsklasse:</span>{' '}
                <strong className="font-mono">{activeMonster.ac}</strong>{' '}
                {activeMonster.acNote && <span className="text-muted">({activeMonster.acNote})</span>}
              </div>
              <div>
                <span className="text-muted">Trefferpunkte:</span>{' '}
                <strong className="font-mono">{activeMonster.maxHp}</strong>{' '}
                <span className="text-muted">({activeMonster.hitDice})</span>
              </div>
              <div>
                <span className="text-muted">Bewegung:</span> <strong>{activeMonster.speed}</strong>
              </div>
            </div>

            {/* Clickable Ability Saves / Checks */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
              {(Object.keys(ABILITY_LABELS) as AbilityKey[]).map((k) => {
                const score = activeMonster.abilities[k];
                const mod = activeMonster.saves?.[k] ?? getAbilityModifier(score);
                return (
                  <button
                    key={k}
                    type="button"
                    className="ability-tile"
                    style={{ padding: '6px 4px' }}
                    onClick={() =>
                      performRoll(`1d20${formatSigned(mod)}`, {
                        label: `${activeMonster.nameDe}: ${ABILITY_LABELS[k].short}-Save/Probe`,
                        rollerName: activeMonster.nameDe,
                        role: 'dm',
                      })
                    }
                    title={`Klick würfelt ${ABILITY_LABELS[k].short} für ${activeMonster.nameDe}`}
                  >
                    <span className="ability-label">{ABILITY_LABELS[k].short}</span>
                    <span className="font-mono" style={{ fontSize: 15, fontWeight: 700 }}>
                      {formatSigned(mod)}
                    </span>
                    <span className="text-xs text-muted font-mono">{score}</span>
                  </button>
                );
              })}
            </div>

            <div className="text-xs text-muted flex flex-col gap-1">
              {activeMonster.resistances && (
                <div>
                  <strong>Resistenzen:</strong> {activeMonster.resistances.join(', ')}
                </div>
              )}
              {activeMonster.immunities && (
                <div>
                  <strong>Immunitäten:</strong> {activeMonster.immunities.join(', ')}
                </div>
              )}
              <div>
                <strong>Sinne:</strong> {activeMonster.senses} · <strong>Sprachen:</strong> {activeMonster.languages}
              </div>
            </div>

            <div className="statblock-divider" />

            {activeMonster.traits.length > 0 && (
              <div className="flex flex-col gap-2">
                {activeMonster.traits.map((t, i) => (
                  <div key={i} className="text-xs">
                    <strong className="text-brass">{t.name}.</strong> {t.description}
                  </div>
                ))}
              </div>
            )}

            <div>
              <h3 className="panel-title" style={{ marginBottom: 8 }}>
                Aktionen (Klick würfelt sofort!)
              </h3>
              <div className="flex flex-col gap-2">
                {activeMonster.actions.map((act, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '9px 11px',
                      borderRadius: 8,
                      background: 'var(--bg-surface-inset)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <strong>{act.name}</strong>
                      <div className="flex items-center gap-1">
                        {act.attackBonus !== undefined && (
                          <button
                            type="button"
                            className="btn btn-xs btn-primary font-mono"
                            onClick={() =>
                              performRoll(`1d20${formatSigned(act.attackBonus!)}`, {
                                label: `${activeMonster.nameDe}: ${act.name} (Treffer)`,
                                rollerName: activeMonster.nameDe,
                                role: 'dm',
                              })
                            }
                          >
                            <Crosshair size={11} /> {formatSigned(act.attackBonus)}
                          </button>
                        )}
                        {act.damageFormula && (
                          <button
                            type="button"
                            className="btn btn-xs btn-danger font-mono"
                            onClick={() =>
                              performRoll(act.damageFormula!, {
                                label: `${activeMonster.nameDe}: ${act.name} (${act.damageType ?? 'Schaden'})`,
                                rollerName: activeMonster.nameDe,
                                role: 'dm',
                              })
                            }
                          >
                            {act.damageFormula} {act.damageType}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                      {act.description}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {activeMonster.lairActions && activeMonster.lairActions.length > 0 && (
              <div>
                <h3 className="panel-title" style={{ marginBottom: 6 }}>
                  Hort-Aktionen (Initiative 20)
                </h3>
                <ul className="text-xs text-muted" style={{ margin: 0, paddingLeft: 16 }}>
                  {activeMonster.lairActions.map((la, i) => (
                    <li key={i}>{la}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* RIGHT: ENCOUNTER BALANCER & 1-CLICK COMBAT LAUNCHER (B.2.2) */}
      <section className="arcane-surface">
        <div className="panel-header">
          <h2 className="panel-title">Encounter-Balancer</h2>
          <span
            className={`badge ${
              balance.difficulty === 'Tödlich'
                ? 'badge-danger'
                : balance.difficulty === 'Schwer'
                  ? 'badge-warning'
                  : balance.difficulty === 'Mittel'
                    ? 'badge-brass'
                    : 'badge-success'
            }`}
          >
            {balance.difficulty}
          </span>
        </div>
        <div className="panel-body flex flex-col gap-3">
          <div className="text-xs text-muted">
            Party: <strong>{partyLevels.length} Helden</strong> (Stufen: {partyLevels.join(', ')})
          </div>

          {encounterList.length === 0 ? (
            <div className="text-xs text-muted" style={{ padding: 12, textAlign: 'center' }}>
              Klicke links auf <strong>+</strong>, um Monster zum Encounter hinzuzufügen.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {encounterList.map(({ monster, count }) => (
                <div
                  key={monster.id}
                  className="flex items-center justify-between gap-2"
                  style={{
                    padding: '7px 10px',
                    borderRadius: 6,
                    background: 'var(--bg-surface-inset)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{monster.nameDe}</div>
                    <div className="text-xs text-muted font-mono">
                      HG {monster.cr} · {monster.xp * count} EP
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" className="btn btn-xs" onClick={() => adjustEncounter(monster.id, -1)}>
                      −
                    </button>
                    <span className="font-mono" style={{ minWidth: 22, textAlign: 'center', fontWeight: 700 }}>
                      {count}
                    </span>
                    <button type="button" className="btn btn-xs" onClick={() => adjustEncounter(monster.id, 1)}>
                      +
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs text-danger"
                      onClick={() => adjustEncounter(monster.id, -count)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Budget Breakdown */}
          <div
            style={{
              padding: 10,
              borderRadius: 8,
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-subtle)',
            }}
            className="text-xs flex flex-col gap-1 font-mono"
          >
            <div className="flex justify-between">
              <span className="text-muted">Roh-EP:</span>
              <strong>{balance.rawXp} EP</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Angepasst (×{balance.multiplier}):</span>
              <strong className="text-brass">{balance.adjustedXp} EP</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">EP pro Spieler:</span>
              <span>{balance.xpPerPlayer} EP</span>
            </div>
            <div className="statblock-divider" style={{ margin: '6px 0' }} />
            <div className="flex justify-between text-muted">
              <span>Leicht: {balance.thresholds.easy}</span>
              <span>Mittel: {balance.thresholds.medium}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Schwer: {balance.thresholds.hard}</span>
              <span className="text-danger">Tödlich: {balance.thresholds.deadly}</span>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={spawnOnMap} onChange={(e) => setSpawnOnMap(e.target.checked)} />
            Monster-Tokens direkt auf Battlemap platzieren
          </label>

          <button
            type="button"
            className="btn btn-primary w-full"
            disabled={encounterList.length === 0}
            onClick={() => launchEncounter(encounterList, spawnOnMap)}
          >
            <Play size={14} /> 1-Klick-Start in den Kampf-Tracker
          </button>
        </div>
      </section>

      {/* Homebrew Monster Editor & JSON Importer Drawer */}
      <SlideOverDrawer
        open={homebrewOpen}
        onClose={() => setHomebrewOpen(false)}
        title="Homebrew-Monster & JSON-Importer"
        subtitle="Füge eigene Kampagnen-Monster rechtssicher lokal hinzu"
      >
        <div className="flex flex-col gap-4">
          <div className="arcane-surface" style={{ padding: 12 }}>
            <div className="field-label">Komfortabler JSON-Import</div>
            <label className="btn btn-sm btn-arcane" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> Monster-JSON laden
              <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleJsonMonsterImport} />
            </label>
            {hbJsonError && <div className="text-xs text-danger" style={{ marginTop: 6 }}>{hbJsonError}</div>}
          </div>

          <form onSubmit={handleSaveHomebrew} className="flex flex-col gap-3">
            <div>
              <label className="field-label">Monster-Name</label>
              <input className="input" required placeholder="z. B. Asche-Kultist der Tiefe" value={hbName} onChange={(e) => setHbName(e.target.value)} />
            </div>
            <div className="grid-3">
              <div>
                <label className="field-label">HG (CR)</label>
                <input className="input font-mono" value={hbCr} onChange={(e) => setHbCr(e.target.value)} />
              </div>
              <div>
                <label className="field-label">RK (AC)</label>
                <input className="input font-mono" value={hbAc} onChange={(e) => setHbAc(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Max TP</label>
                <input className="input font-mono" value={hbHp} onChange={(e) => setHbHp(e.target.value)} />
              </div>
            </div>
            <div className="grid-3">
              <div>
                <label className="field-label">Hauptangriff</label>
                <input className="input" value={hbAtkName} onChange={(e) => setHbAtkName(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Trefferbonus</label>
                <input className="input font-mono" value={hbAtkBonus} onChange={(e) => setHbAtkBonus(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Schadensformel</label>
                <input className="input font-mono" value={hbAtkDmg} onChange={(e) => setHbAtkDmg(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              <Plus size={14} /> Homebrew-Monster speichern
            </button>
          </form>
        </div>
      </SlideOverDrawer>
    </div>
  );
};
