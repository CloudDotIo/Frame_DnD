import React, { useMemo, useState } from 'react';
import { BookMarked, Eye, EyeOff, Link2, Lock, Plus, Trash2 } from 'lucide-react';
import {
  computeBacklinks,
  filterWikiEntriesForRole,
  tokenizeInlineMarkdown,
} from '../../engine/wikiParser';
import { useCodexStore } from '../../store/useCodexStore';
import type { WikiCategory, WikiEntry } from '../../types/dnd';

const CATEGORIES: WikiCategory[] = ['Ort', 'NPC', 'Fraktion', 'Quest', 'Lore', 'Gottheit', 'Session'];

function createWikiEntryDraft(presetTitle?: string): WikiEntry {
  const now = Date.now();
  return {
    id: `wiki_${now}`,
    title: presetTitle || 'Neuer Codex-Eintrag',
    category: 'Lore',
    publicContent: 'Beschreibe hier das Spieler-Wissen. Verlinke andere Einträge einfach via [[Aethelgard]].',
    dmSecrets: 'Hier stehen streng geheime DM-Notizen, die per RLS niemals an Spieler übertragen werden.',
    dmOnly: false,
    tags: [],
    updatedAt: now,
  };
}

export const WorldCodexView: React.FC = () => {
  const wikiEntries = useCodexStore((s) => s.wikiEntries);
  const upsertWikiEntry = useCodexStore((s) => s.upsertWikiEntry);
  const deleteWikiEntry = useCodexStore((s) => s.deleteWikiEntry);

  const [categoryFilter, setCategoryFilter] = useState<'all' | WikiCategory>('all');
  const [search, setSearch] = useState('');
  const [playerPreviewMode, setPlayerPreviewMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(wikiEntries[0]?.id ?? '');
  const [isEditing, setIsEditing] = useState(false);

  const effectiveRole = playerPreviewMode ? 'player' : 'dm';
  // Strict RLS Visibility Filter: when Player Preview is active, DM-only articles & dmSecrets are completely stripped!
  const visibleEntries = useMemo(
    () => filterWikiEntriesForRole(wikiEntries, effectiveRole),
    [wikiEntries, effectiveRole]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleEntries.filter((w) => {
      if (categoryFilter !== 'all' && w.category !== categoryFilter) return false;
      if (q && !w.title.toLowerCase().includes(q) && !w.publicContent.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [visibleEntries, categoryFilter, search]);

  const activeEntry = visibleEntries.find((w) => w.id === selectedId) ?? filtered[0] ?? null;

  const backlinks = useMemo(
    () => (activeEntry ? computeBacklinks(activeEntry, wikiEntries, effectiveRole) : []),
    [activeEntry, wikiEntries, effectiveRole]
  );

  const createNewEntry = (presetTitle?: string) => {
    const created = createWikiEntryDraft(presetTitle);
    upsertWikiEntry(created);
    setSelectedId(created.id);
    setPlayerPreviewMode(false);
    setIsEditing(true);
  };

  const navigateWikiLink = (title: string) => {
    const match = visibleEntries.find((w) => w.title.toLowerCase() === title.toLowerCase());
    if (match) {
      setSelectedId(match.id);
      setIsEditing(false);
    } else if (!playerPreviewMode) {
      createNewEntry(title);
    }
  };

  const renderMarkdownWithLinks = (text: string) => {
    return text.split('\n').map((line, lineIdx) => (
      <p key={lineIdx} style={{ margin: '0 0 8px', lineHeight: 1.65 }}>
        {tokenizeInlineMarkdown(line).map((seg, i) => {
          if (seg.type === 'bold') return <strong key={i}>{seg.content}</strong>;
          if (seg.type === 'italic') return <em key={i}>{seg.content}</em>;
          if (seg.type === 'code') return <code key={i}>{seg.content}</code>;
          if (seg.type === 'wikilink') {
            const exists = visibleEntries.some(
              (w) => w.title.toLowerCase() === seg.content.toLowerCase()
            );
            return (
              <button
                key={i}
                type="button"
                className={`wiki-link ${exists ? '' : 'missing'}`}
                onClick={() => navigateWikiLink(seg.content)}
                title={exists ? `Zu „${seg.content}“ springen` : `Neuen Eintrag „${seg.content}“ anlegen`}
              >
                <Link2 size={11} />
                {seg.content}
              </button>
            );
          }
          return <React.Fragment key={i}>{seg.content}</React.Fragment>;
        })}
      </p>
    ));
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 310px) 1fr', gap: 16, alignItems: 'start' }}>
      {/* LEFT: WIKI SIDEBAR & CATEGORIES */}
      <section className="arcane-surface">
        <div className="panel-header">
          <h2 className="panel-title">
            <BookMarked size={14} /> World Codex ({filtered.length})
          </h2>
          {!playerPreviewMode && (
            <button type="button" className="btn btn-xs btn-primary" onClick={() => createNewEntry()}>
              <Plus size={12} /> Neu
            </button>
          )}
        </div>
        <div className="panel-body flex flex-col gap-2">
          <input
            className="input"
            placeholder="Wiki durchsuchen..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className={`btn btn-xs ${categoryFilter === 'all' ? 'btn-primary' : ''}`}
              onClick={() => setCategoryFilter('all')}
            >
              Alle
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`btn btn-xs ${categoryFilter === cat ? 'btn-primary' : ''}`}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1" style={{ marginTop: 4, maxHeight: 480, overflowY: 'auto' }}>
            {filtered.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="roll-row"
                style={{
                  background: activeEntry?.id === entry.id ? 'var(--bg-active)' : undefined,
                  borderColor: activeEntry?.id === entry.id ? 'var(--accent-brass)' : 'transparent',
                }}
                onClick={() => {
                  setSelectedId(entry.id);
                  setIsEditing(false);
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="flex items-center gap-1" style={{ fontWeight: 600, fontSize: 13 }}>
                    {entry.dmOnly && <Lock size={12} className="text-danger" />}
                    <span>{entry.title}</span>
                  </div>
                  <div className="text-xs text-muted">{entry.category}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* RIGHT: ARTICLE VIEW / EDITOR WITH BI-DIRECTIONAL BACKLINKS & STRICT RLS PREVIEW */}
      <section className="arcane-surface">
        <div className="panel-header flex-wrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={`btn btn-xs ${playerPreviewMode ? 'btn-arcane' : ''}`}
              onClick={() => {
                setPlayerPreviewMode(!playerPreviewMode);
                setIsEditing(false);
              }}
              title="Simuliert serverseitige Row-Level Security (RLS): entfernt DM-Geheimnisse vollständig aus dem Speicher/DOM"
            >
              {playerPreviewMode ? <Eye size={13} /> : <EyeOff size={13} />}
              {playerPreviewMode ? 'Spieler-Ansicht aktiv (RLS gefiltert)' : 'Spieler-Vorschau testen (RLS)'}
            </button>
          </div>

          {activeEntry && !playerPreviewMode && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={`btn btn-xs ${isEditing ? 'btn-primary' : ''}`}
                onClick={() => setIsEditing(!isEditing)}
              >
                {isEditing ? 'Vorschau' : 'Bearbeiten'}
              </button>
              <button
                type="button"
                className="btn btn-xs btn-danger"
                onClick={() => {
                  deleteWikiEntry(activeEntry.id);
                  setSelectedId('');
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          )}
        </div>

        <div className="panel-body">
          {!activeEntry ? (
            <div className="text-sm text-muted">Wähle einen Eintrag oder erstelle einen neuen Codex-Artikel.</div>
          ) : isEditing && !playerPreviewMode ? (
            <div className="flex flex-col gap-3">
              <div className="grid-2">
                <div>
                  <label className="field-label">Titel (Ziel für [[Wiki-Links]])</label>
                  <input
                    className="input"
                    value={activeEntry.title}
                    onChange={(e) => upsertWikiEntry({ ...activeEntry, title: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Kategorie</label>
                  <select
                    className="select"
                    value={activeEntry.category}
                    onChange={(e) =>
                      upsertWikiEntry({ ...activeEntry, category: e.target.value as WikiCategory })
                    }
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={activeEntry.dmOnly}
                  onChange={(e) => upsertWikiEntry({ ...activeEntry, dmOnly: e.target.checked })}
                />
                <Lock size={13} className="text-danger" /> Gesamten Artikel vor Spielern verbergen (DM-Only RLS)
              </label>

              <div>
                <label className="field-label">Spieler-Wissen (Öffentlich · unterstützt [[Wiki-Links]])</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 130 }}
                  value={activeEntry.publicContent}
                  onChange={(e) => upsertWikiEntry({ ...activeEntry, publicContent: e.target.value })}
                />
              </div>

              <div>
                <label className="field-label" style={{ color: 'var(--danger-bright)' }}>
                  🔒 DM-Geheimnisse (Streng isoliert — wird im Spieler-Zustand vollständig entfernt)
                </label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 110, borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)' }}
                  value={activeEntry.dmSecrets}
                  onChange={(e) => upsertWikiEntry({ ...activeEntry, dmSecrets: e.target.value })}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 style={{ fontSize: 24, color: 'var(--accent-brass)' }}>{activeEntry.title}</h2>
                  <span className="badge badge-brass">{activeEntry.category}</span>
                  {activeEntry.dmOnly && <span className="badge badge-danger">Nur DM</span>}
                </div>
              </div>

              <div style={{ fontSize: 14.5 }}>{renderMarkdownWithLinks(activeEntry.publicContent)}</div>

              {/* Strictly omitted from DOM when playerPreviewMode === true */}
              {!playerPreviewMode && activeEntry.dmSecrets.trim() && (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    background: 'var(--danger-soft)',
                    border: '1px solid color-mix(in srgb, var(--danger) 55%, transparent)',
                  }}
                >
                  <div className="flex items-center gap-2 text-xs text-danger" style={{ fontWeight: 700, marginBottom: 6 }}>
                    <Lock size={13} /> DM-GEHEIMNISSE (FÜR SPIELER UNSICHTBAR / RLS-ISOLIERT)
                  </div>
                  <div className="text-sm">{renderMarkdownWithLinks(activeEntry.dmSecrets)}</div>
                </div>
              )}

              {/* Automatic Bi-Directional Backlinks */}
              <div
                style={{
                  paddingTop: 12,
                  borderTop: '1px solid var(--border-divider)',
                }}
              >
                <div className="field-label">Bi-direktionale Backlinks (Verweist auf diesen Eintrag)</div>
                {backlinks.length === 0 ? (
                  <div className="text-xs text-muted">Keine eingehenden [[Wiki-Links]] gefunden.</div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {backlinks.map((bl) => (
                      <button
                        key={bl.id}
                        type="button"
                        className="wiki-link"
                        onClick={() => setSelectedId(bl.id)}
                      >
                        <Link2 size={12} /> {bl.title} ({bl.category})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
