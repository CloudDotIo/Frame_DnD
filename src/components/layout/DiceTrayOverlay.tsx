import React, { useEffect, useState } from 'react';
import { EyeOff, MessageSquare, Send, Sparkles, X } from 'lucide-react';
import { D20Icon } from '../../data/rpgIcons';
import { useCodexStore } from '../../store/useCodexStore';
import { SlideOverDrawer } from './SlideOverDrawer';

const QUICK_DICE = ['1d4', '1d6', '1d8', '1d10', '1d12', '1d20', '1d100'];

export const DiceTrayOverlay: React.FC = () => {
  const rollLog = useCodexStore((s) => s.rollLog);
  const role = useCodexStore((s) => s.role);
  const rollMode = useCodexStore((s) => s.rollMode);
  const blindRollEnabled = useCodexStore((s) => s.blindRollEnabled);
  const reduceMotion = useCodexStore((s) => s.reduceMotion);
  const diceDrawerOpen = useCodexStore((s) => s.diceDrawerOpen);
  const setRollMode = useCodexStore((s) => s.setRollMode);
  const setBlindRollEnabled = useCodexStore((s) => s.setBlindRollEnabled);
  const setDiceDrawerOpen = useCodexStore((s) => s.setDiceDrawerOpen);
  const performRoll = useCodexStore((s) => s.performRoll);
  const postChatMessage = useCodexStore((s) => s.postChatMessage);

  const [formulaInput, setFormulaInput] = useState('');
  const [formulaError, setFormulaError] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatStyle, setChatStyle] = useState<'ic' | 'ooc'>('ic');
  const [dismissedRollId, setDismissedRollId] = useState<string | null>(rollLog[0]?.id ?? null);

  const latestRoll = rollLog[0];
  const latestRollId = latestRoll?.chatType === 'roll' ? latestRoll.id : null;
  const showToast = Boolean(latestRollId && latestRollId !== dismissedRollId);

  useEffect(() => {
    if (!latestRollId || latestRollId === dismissedRollId) return;
    const t = setTimeout(() => setDismissedRollId(latestRollId), 5500);
    return () => clearTimeout(t);
  }, [latestRollId, dismissedRollId]);

  const handleFormulaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formulaInput.trim()) return;
    try {
      setFormulaError('');
      performRoll(formulaInput.trim(), { label: 'Freie Formel' });
      setFormulaInput('');
    } catch (err) {
      setFormulaError(err instanceof Error ? err.message : 'Ungültige Formel');
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    postChatMessage(chatInput, chatStyle);
    setChatInput('');
  };

  const canSeeRollDetails = (entry: (typeof rollLog)[number]) => {
    if (entry.visibility === 'blind' && role === 'player') return false;
    return true;
  };

  return (
    <>
      {/* Animated Floating Roll Toast with Nat 20 Golden Shimmer & Nat 1 Crimson Shake */}
      {showToast && latestRoll && (
        <div className="roll-toast-stack no-print" aria-live="polite">
          <div
            className={`roll-toast ${
              !reduceMotion && canSeeRollDetails(latestRoll) && latestRoll.isNat20
                ? 'anim-nat20'
                : !reduceMotion && canSeeRollDetails(latestRoll) && latestRoll.isNat1
                  ? 'anim-nat1'
                  : 'anim-fade-up'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className={!reduceMotion ? 'anim-tumble' : undefined}>
                  <D20Icon
                    size={22}
                    className={
                      canSeeRollDetails(latestRoll) && latestRoll.isNat20
                        ? 'text-brass'
                        : canSeeRollDetails(latestRoll) && latestRoll.isNat1
                          ? 'text-danger'
                          : 'text-arcane'
                    }
                  />
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{latestRoll.label}</div>
                  <div className="text-xs text-muted">
                    {latestRoll.rollerName} · <span className="font-mono">{latestRoll.formula}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setDismissedRollId(latestRoll.id)}
                aria-label="Toast schließen"
              >
                <X size={14} />
              </button>
            </div>

            {!canSeeRollDetails(latestRoll) ? (
              <div
                className="flex items-center gap-2 text-xs"
                style={{ marginTop: 8, padding: '6px 9px', borderRadius: 6, background: 'var(--bg-surface-inset)' }}
              >
                <EyeOff size={14} className="text-brass" />
                <span>Geheimer Wurf (Blind Roll) — nur der Dungeon Master sieht das Ergebnis.</span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3" style={{ marginTop: 10 }}>
                <div className="flex flex-wrap gap-1">
                  {latestRoll.terms.map((t, idx) => (
                    <span key={idx} className="badge font-mono">
                      {t.rolls.map((r, ri) => (
                        <span
                          key={ri}
                          style={{
                            opacity: r.kept ? 1 : 0.35,
                            textDecoration: r.kept ? 'none' : 'line-through',
                            marginRight: ri < t.rolls.length - 1 ? 4 : 0,
                            color: r.exploded ? 'var(--accent-brass)' : undefined,
                          }}
                        >
                          {r.value}
                        </span>
                      ))}
                    </span>
                  ))}
                  {latestRoll.flatBonus !== 0 && (
                    <span className="badge font-mono">
                      {latestRoll.flatBonus > 0 ? `+${latestRoll.flatBonus}` : latestRoll.flatBonus}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {latestRoll.isNat20 && (
                    <span className="badge badge-brass">
                      <Sparkles size={11} /> NAT 20!
                    </span>
                  )}
                  {latestRoll.isNat1 && <span className="badge badge-danger">PATZER 1</span>}
                  <span
                    className="font-mono"
                    style={{
                      fontSize: 24,
                      fontWeight: 800,
                      color: latestRoll.isNat20
                        ? 'var(--accent-brass-bright)'
                        : latestRoll.isNat1
                          ? 'var(--danger-bright)'
                          : 'var(--text-primary)',
                    }}
                  >
                    {latestRoll.total}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Persistent Floating Dice Dock */}
      <div className="dice-dock no-print" id="dice-dock" role="region" aria-label="Schnell-Würfelleiste">
        {/* Advantage / Normal / Disadvantage Selector */}
        <div className="segmented-control" style={{ padding: 2 }}>
          <button
            type="button"
            className={`segmented-btn ${rollMode === 'advantage' ? 'active-arcane' : ''}`}
            style={{ padding: '3px 7px', fontSize: 11.5 }}
            onClick={() => setRollMode(rollMode === 'advantage' ? 'normal' : 'advantage')}
            title="Vorteil (2d20kh1) für den nächsten Wurf"
          >
            Vorteil
          </button>
          <button
            type="button"
            className={`segmented-btn ${rollMode === 'disadvantage' ? 'active' : ''}`}
            style={{
              padding: '3px 7px',
              fontSize: 11.5,
              color: rollMode === 'disadvantage' ? 'var(--danger-bright)' : undefined,
            }}
            onClick={() => setRollMode(rollMode === 'disadvantage' ? 'normal' : 'disadvantage')}
            title="Nachteil (2d20kl1) für den nächsten Wurf"
          >
            Nachteil
          </button>
        </div>

        {QUICK_DICE.map((die) => (
          <button
            key={die}
            type="button"
            className="dice-chip"
            onClick={() => performRoll(die, { label: `Schnellwurf ${die.toUpperCase()}` })}
            title={`${die.toUpperCase()} würfeln`}
          >
            {die.slice(1)}
          </button>
        ))}

        <form onSubmit={handleFormulaSubmit} className="flex items-center gap-1">
          <input
            aria-label="Würfelformel"
            className="input font-mono"
            style={{ width: 118, padding: '4px 8px', fontSize: 12 }}
            placeholder="2d20kh1+5"
            value={formulaInput}
            onChange={(e) => setFormulaInput(e.target.value)}
            title={formulaError || 'Formel wie 4d6dl1, 8d6+3, 1d6!'}
          />
          <button type="submit" className="btn btn-primary btn-xs" title="Formel würfeln">
            <D20Icon size={13} />
          </button>
        </form>

        <button
          type="button"
          className={`btn btn-xs ${blindRollEnabled ? 'btn-arcane' : 'btn-ghost'}`}
          onClick={() => setBlindRollEnabled(!blindRollEnabled)}
          title="Blind Roll: Spieler würfelt verdeckt, nur DM sieht das Ergebnis"
        >
          <EyeOff size={13} />
          <span>{blindRollEnabled ? 'Blind' : 'Offen'}</span>
        </button>

        <button
          id="open-chat-log-btn"
          type="button"
          className="btn btn-xs"
          onClick={() => setDiceDrawerOpen(true)}
          title="Würfel- & Chat-Log öffnen"
        >
          <MessageSquare size={13} />
          <span>Log ({rollLog.length})</span>
        </button>
      </div>

      {/* Live Chat & Roll History Slide-Over Drawer */}
      <SlideOverDrawer
        open={diceDrawerOpen}
        onClose={() => setDiceDrawerOpen(false)}
        title="Würfel- & Aktivitäts-Log"
        subtitle="Kryptografische Würfe (crypto.getRandomValues), /w Flüstern & IC/OOC Chat"
      >
        <form onSubmit={handleChatSubmit} className="flex flex-col gap-2" style={{ marginBottom: 16 }}>
          <div className="flex items-center gap-2">
            <div className="segmented-control">
              <button
                type="button"
                className={`segmented-btn ${chatStyle === 'ic' ? 'active' : ''}`}
                onClick={() => setChatStyle('ic')}
              >
                In-Character
              </button>
              <button
                type="button"
                className={`segmented-btn ${chatStyle === 'ooc' ? 'active' : ''}`}
                onClick={() => setChatStyle('ooc')}
              >
                OOC
              </button>
            </div>
            <span className="text-xs text-muted">Tipps: <code>/r 2d6+3</code> oder <code>/w DM Text</code></span>
          </div>
          <div className="flex gap-2">
            <input
              className="input"
              placeholder="Nachricht, /r 1d20+5 oder /w Name Geheimnis..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">
              <Send size={14} />
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-2">
          {rollLog.map((entry) => {
            const visible = canSeeRollDetails(entry);
            return (
              <div
                key={entry.id}
                className="arcane-surface"
                style={{
                  padding: '10px 12px',
                  borderLeft:
                    entry.chatType === 'ic'
                      ? '3px solid var(--accent-brass)'
                      : entry.chatType === 'system'
                        ? '3px solid var(--accent-arcane)'
                        : entry.isNat20 && visible
                          ? '3px solid var(--accent-brass-bright)'
                          : entry.isNat1 && visible
                            ? '3px solid var(--danger)'
                            : undefined,
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>{entry.rollerName}</strong> · {entry.label}
                  </span>
                  <div className="flex items-center gap-1">
                    {entry.visibility === 'blind' && (
                      <span className="badge badge-arcane">
                        <EyeOff size={10} /> Blind
                      </span>
                    )}
                    {entry.visibility === 'whisper' && (
                      <span className="badge badge-pact">Flüstern → {entry.whisperTo}</span>
                    )}
                    <span>{new Date(entry.timestamp).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>

                {entry.chatType !== 'roll' ? (
                  <div
                    style={{
                      marginTop: 5,
                      fontStyle: entry.chatType === 'ic' ? 'italic' : 'normal',
                      fontSize: 13.5,
                    }}
                  >
                    {entry.chatType === 'ic' ? `„${entry.message}“` : entry.message}
                  </div>
                ) : !visible ? (
                  <div className="text-xs text-muted" style={{ marginTop: 6 }}>
                    [Verdeckter Wurf — nur für den Dungeon Master sichtbar]
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2" style={{ marginTop: 6 }}>
                    <div className="text-xs font-mono text-muted">
                      {entry.formula} →{' '}
                      {entry.terms
                        .map(
                          (t) =>
                            `[${t.rolls.map((r) => (r.kept ? r.value : `(${r.value})`)).join(', ')}]`
                        )
                        .join(' + ')}
                      {entry.flatBonus !== 0
                        ? ` ${entry.flatBonus > 0 ? `+ ${entry.flatBonus}` : `- ${Math.abs(entry.flatBonus)}`}`
                        : ''}
                    </div>
                    <div className="flex items-center gap-2">
                      {entry.isNat20 && <span className="badge badge-brass">NAT 20</span>}
                      {entry.isNat1 && <span className="badge badge-danger">NAT 1</span>}
                      <span className="font-mono" style={{ fontSize: 18, fontWeight: 700 }}>
                        {entry.total}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SlideOverDrawer>
    </>
  );
};
