import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, Flame, Search, Skull, Sparkles, Wand2 } from 'lucide-react';
import { D20Icon } from '../../data/rpgIcons';
import { SRD_CONDITIONS } from '../../data/srdData';
import { generateNpc, generateTavern } from '../../engine/generators';
import { filterWikiEntriesForRole } from '../../engine/wikiParser';
import { useCodexStore } from '../../store/useCodexStore';

interface PaletteAction {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const open = useCodexStore((s) => s.commandPaletteOpen);
  const setOpen = useCodexStore((s) => s.setCommandPaletteOpen);
  const role = useCodexStore((s) => s.role);
  const spells = useCodexStore((s) => s.spells);
  const monsters = useCodexStore((s) => s.monsters);
  const wikiEntries = useCodexStore((s) => s.wikiEntries);
  const activeCharacterId = useCodexStore((s) => s.activeCharacterId);
  const performRoll = useCodexStore((s) => s.performRoll);
  const postChatMessage = useCodexStore((s) => s.postChatMessage);
  const shortRestCharacter = useCodexStore((s) => s.shortRestCharacter);
  const longRestCharacter = useCodexStore((s) => s.longRestCharacter);
  const setTableMode = useCodexStore((s) => s.setTableMode);
  const setRole = useCodexStore((s) => s.setRole);
  const setDmTab = useCodexStore((s) => s.setDmTab);
  const setPlayerTab = useCodexStore((s) => s.setPlayerTab);
  const toggleCondition = useCodexStore((s) => s.toggleCondition);
  const addCombatant = useCodexStore((s) => s.addCombatant);

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const closePalette = () => {
    setQuery('');
    setSelectedIdx(0);
    setOpen(false);
  };

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useCodexStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(id);
    }
  }, [open]);

  const items = useMemo<PaletteAction[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteAction[] = [];

    // Direct dice formula execution (e.g. "/r 2d20kh1+5" or "4d6dl1")
    const diceCandidate = q.replace(/^\/r(oll)?\s+/, '');
    if (/^\d*d\d+/i.test(diceCandidate)) {
      list.push({
        id: 'act_roll_expr',
        category: 'Würfeln',
        title: `Würfeln: ${diceCandidate}`,
        subtitle: 'Sofort kryptografisch fair ausführen',
        run: () => {
          performRoll(diceCandidate, { label: 'Command-Palette-Wurf' });
          setOpen(false);
        },
      });
    }

    // Quick Commands
    const quickCommands: PaletteAction[] = [
      {
        id: 'cmd_short_rest',
        category: 'Aktion',
        title: 'Kurze Rast (Aktiver Charakter)',
        subtitle: 'Regeneriert Paktmagie & Kurze-Rast-Ressourcen',
        run: () => {
          shortRestCharacter(activeCharacterId);
          setOpen(false);
        },
      },
      {
        id: 'cmd_long_rest',
        category: 'Aktion',
        title: 'Lange Rast (Aktiver Charakter)',
        subtitle: 'Volle TP, alle Zauberplätze & Trefferwürfel',
        run: () => {
          longRestCharacter(activeCharacterId);
          setOpen(false);
        },
      },
      {
        id: 'cmd_vtt',
        category: 'Ansicht',
        title: 'Full-VTT Battlemap & Map-Builder öffnen',
        subtitle: 'Wechselt in die taktische Kartenansicht',
        run: () => {
          setTableMode('vtt');
          setOpen(false);
        },
      },
      {
        id: 'cmd_gen_npc',
        category: 'DM-Impro',
        title: '1-Klick Zufalls-NSC generieren',
        subtitle: 'Erzeugt Name, Volk, Eigenart & Geheimnis im Log',
        run: () => {
          const npc = generateNpc();
          postChatMessage(
            `NSC: ${npc.name} (${npc.species}, ${npc.role}) — ${npc.trait}. Stimme: ${npc.voice}`,
            'system'
          );
          setOpen(false);
        },
      },
      {
        id: 'cmd_gen_tavern',
        category: 'DM-Impro',
        title: '1-Klick Taverne generieren',
        subtitle: 'Name, Wirt, Atmosphäre, Spezialität & Gerücht',
        run: () => {
          const t = generateTavern();
          postChatMessage(`Taverne „${t.name}“ — Wirt: ${t.keeper}. Gerücht: ${t.rumor}`, 'system');
          setOpen(false);
        },
      },
    ];

    quickCommands.forEach((cmd) => {
      if (!q || cmd.title.toLowerCase().includes(q) || cmd.subtitle.toLowerCase().includes(q)) {
        list.push(cmd);
      }
    });

    // Spells
    spells.forEach((sp) => {
      if (
        !q ||
        sp.nameDe.toLowerCase().includes(q) ||
        sp.name.toLowerCase().includes(q) ||
        sp.school.toLowerCase().includes(q)
      ) {
        list.push({
          id: `sp_${sp.id}`,
          category: `Zauber (Grad ${sp.level})`,
          title: `${sp.nameDe} (${sp.name})`,
          subtitle: `${sp.castingTime} · ${sp.range}${sp.damageFormula ? ` · ${sp.damageFormula} ${sp.damageType}` : ''}`,
          run: () => {
            if (sp.damageFormula) {
              performRoll(sp.damageFormula, { label: `${sp.nameDe} (${sp.damageType ?? 'Schaden'})` });
            } else {
              postChatMessage(`✨ Zauber: ${sp.nameDe} — ${sp.description}`, 'system');
            }
            setRole('player');
            setTableMode('table');
            setPlayerTab('grimoire');
            setOpen(false);
          },
        });
      }
    });

    // Monsters
    monsters.forEach((m) => {
      if (!q || m.nameDe.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.type.toLowerCase().includes(q)) {
        list.push({
          id: `mon_${m.id}`,
          category: `Monster (HG ${m.cr})`,
          title: `${m.nameDe} (${m.name})`,
          subtitle: `RK ${m.ac} · ${m.maxHp} TP · ${m.xp} EP — Klick fügt zum Kampf-Tracker hinzu`,
          run: () => {
            const dexMod = Math.floor((m.abilities.dex - 10) / 2);
            const init = performRoll(`1d20${dexMod >= 0 ? `+${dexMod}` : dexMod}`, {
              label: `Initiative: ${m.nameDe}`,
            }).total;
            addCombatant({
              entityType: 'monster',
              entityId: m.id,
              name: m.nameDe,
              initiative: init,
              dexMod,
              hp: m.maxHp,
              maxHp: m.maxHp,
              tempHp: 0,
              ac: m.ac,
              conditions: [],
              tokenColor: m.tokenColor,
            });
            setRole('dm');
            setTableMode('table');
            setDmTab('screen');
            setOpen(false);
          },
        });
      }
    });

    // Conditions
    SRD_CONDITIONS.forEach((cond) => {
      if (!q || cond.nameDe.toLowerCase().includes(q) || cond.nameEn.toLowerCase().includes(q)) {
        list.push({
          id: `cond_${cond.id}`,
          category: 'Zustand',
          title: `${cond.nameDe} (${cond.nameEn})`,
          subtitle: `${cond.summary} (Klick schaltet bei aktivem Charakter um)`,
          run: () => {
            toggleCondition(activeCharacterId, cond.id);
            setOpen(false);
          },
        });
      }
    });

    // Wiki Entries (strictly filtered by RLS visibility!)
    const visibleWiki = filterWikiEntriesForRole(wikiEntries, role);
    visibleWiki.forEach((w) => {
      if (!q || w.title.toLowerCase().includes(q) || w.category.toLowerCase().includes(q)) {
        list.push({
          id: `wiki_${w.id}`,
          category: `Wiki · ${w.category}`,
          title: w.title,
          subtitle: w.publicContent.slice(0, 88),
          run: () => {
            setRole('dm');
            setTableMode('table');
            setDmTab('wiki');
            setOpen(false);
          },
        });
      }
    });

    return list.slice(0, 26);
  }, [
    query,
    spells,
    monsters,
    wikiEntries,
    role,
    activeCharacterId,
    performRoll,
    postChatMessage,
    shortRestCharacter,
    longRestCharacter,
    setTableMode,
    setRole,
    setDmTab,
    setPlayerTab,
    toggleCondition,
    addCombatant,
    setOpen,
  ]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      closePalette();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[selectedIdx]) {
      e.preventDefault();
      items[selectedIdx].run();
      setQuery('');
      setSelectedIdx(0);
    }
  };

  return (
    <div
      className="palette-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePalette();
      }}
    >
      <div className="palette-box">
        <div className="palette-input-row">
          <Search size={18} className="text-brass" />
          <input
            ref={inputRef}
            id="command-palette-input"
            className="palette-input"
            placeholder="Suche Zauber, Monster, Zustände, Wiki oder tippe z. B. 2d20kh1+5 ..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={handleKeyDown}
          />
          <kbd>ESC</kbd>
        </div>

        <div className="palette-results">
          {items.length === 0 ? (
            <div className="text-muted text-sm" style={{ padding: 20, textAlign: 'center' }}>
              Keine Einträge gefunden. Tipp: Gib direkt eine Würfelformel wie <code>4d6dl1</code> ein.
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`palette-item ${idx === selectedIdx ? 'selected' : ''}`}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={item.run}
              >
                <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
                  {item.category.startsWith('Würfel') ? (
                    <D20Icon size={16} className="text-brass" />
                  ) : item.category.startsWith('Zauber') ? (
                    <Wand2 size={15} className="text-arcane" />
                  ) : item.category.startsWith('Monster') ? (
                    <Skull size={15} className="text-danger" />
                  ) : item.category.startsWith('Wiki') ? (
                    <BookMarked size={15} className="text-brass" />
                  ) : item.category === 'Zustand' ? (
                    <Flame size={15} className="text-danger" />
                  ) : (
                    <Sparkles size={15} className="text-brass" />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{item.title}</div>
                    <div
                      className="text-xs text-muted"
                      style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 420 }}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                </div>
                <span className="badge">{item.category}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
