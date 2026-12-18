import React, { useState } from 'react';
import { BookText, CheckCircle2, Compass, Plus, Search, Users, XCircle } from 'lucide-react';
import { tokenizeInlineMarkdown } from '../../engine/wikiParser';
import { useCodexStore } from '../../store/useCodexStore';
import type { Character, QuestEntry } from '../../types/dnd';

interface JournalViewProps {
  character: Character;
}

export const JournalView: React.FC<JournalViewProps> = ({ character }) => {
  const updateCharacter = useCodexStore((s) => s.updateCharacter);
  const [noteQuery, setNoteQuery] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [questTitle, setQuestTitle] = useState('');
  const [questSummary, setQuestSummary] = useState('');
  const [npcName, setNpcName] = useState('');
  const [npcFaction, setNpcFaction] = useState('');
  const [npcNotes, setNpcNotes] = useState('');

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteBody.trim()) return;
    updateCharacter(character.id, (c) => ({
      ...c,
      journal: {
        ...c.journal,
        notes: [
          {
            id: `note_${Date.now()}`,
            title: noteTitle.trim(),
            date: new Date().toLocaleDateString('de-DE'),
            content: noteBody.trim(),
            tags: ['Session'],
          },
          ...c.journal.notes,
        ],
      },
    }));
    setNoteTitle('');
    setNoteBody('');
  };

  const addQuest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questTitle.trim()) return;
    updateCharacter(character.id, (c) => ({
      ...c,
      journal: {
        ...c.journal,
        quests: [
          {
            id: `q_${Date.now()}`,
            title: questTitle.trim(),
            giver: 'Gruppe',
            status: 'active',
            summary: questSummary.trim() || 'Offener Auftrag',
          },
          ...c.journal.quests,
        ],
      },
    }));
    setQuestTitle('');
    setQuestSummary('');
  };

  const cycleQuestStatus = (questId: string, status: QuestEntry['status']) => {
    updateCharacter(character.id, (c) => ({
      ...c,
      journal: {
        ...c.journal,
        quests: c.journal.quests.map((q) => (q.id === questId ? { ...q, status } : q)),
      },
    }));
  };

  const addNpc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!npcName.trim()) return;
    updateCharacter(character.id, (c) => ({
      ...c,
      journal: {
        ...c.journal,
        npcNotes: [
          {
            id: `npcn_${Date.now()}`,
            name: npcName.trim(),
            faction: npcFaction.trim() || 'Unabhängig',
            disposition: 'neutral',
            notes: npcNotes.trim(),
          },
          ...c.journal.npcNotes,
        ],
      },
    }));
    setNpcName('');
    setNpcFaction('');
    setNpcNotes('');
  };

  const updatePersonality = (field: keyof Character['journal']['personality'], value: string) => {
    updateCharacter(character.id, (c) => ({
      ...c,
      journal: {
        ...c.journal,
        personality: { ...c.journal.personality, [field]: value },
      },
    }));
  };

  const filteredNotes = character.journal.notes.filter((n) => {
    const q = noteQuery.trim().toLowerCase();
    return !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
  });

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      {/* Left: Markdown Session Notes & Quests */}
      <div className="flex flex-col gap-4">
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">
              <BookText size={14} /> Session-Notizen (Markdown)
            </h2>
            <div className="flex items-center gap-2">
              <Search size={13} className="text-muted" />
              <input
                className="input"
                style={{ width: 150, padding: '4px 8px', fontSize: 12 }}
                placeholder="Durchsuchen..."
                value={noteQuery}
                onChange={(e) => setNoteQuery(e.target.value)}
              />
            </div>
          </div>
          <div className="panel-body flex flex-col gap-3">
            <form onSubmit={addNote} className="flex flex-col gap-2">
              <input
                className="input"
                placeholder="Titel (z. B. Session 5 — Das Ritual)"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
              />
              <textarea
                className="textarea"
                placeholder="Markdown unterstützt **fett**, *kursiv*, `code` und [[Wiki-Links]]..."
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
              />
              <button type="submit" className="btn btn-sm btn-primary" style={{ alignSelf: 'flex-start' }}>
                <Plus size={13} /> Notiz speichern
              </button>
            </form>

            {filteredNotes.map((note) => (
              <article
                key={note.id}
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--bg-surface-inset)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-brass">{note.title}</strong>
                  <span className="text-xs text-muted">{note.date}</span>
                </div>
                <div className="text-sm" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
                  {tokenizeInlineMarkdown(note.content).map((seg, i) => {
                    if (seg.type === 'bold') return <strong key={i}>{seg.content}</strong>;
                    if (seg.type === 'italic') return <em key={i}>{seg.content}</em>;
                    if (seg.type === 'code') return <code key={i}>{seg.content}</code>;
                    if (seg.type === 'wikilink') {
                      return (
                        <span key={i} className="wiki-link">
                          {seg.content}
                        </span>
                      );
                    }
                    return <React.Fragment key={i}>{seg.content}</React.Fragment>;
                  })}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Quest Log */}
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">
              <Compass size={14} /> Quest-Log
            </h2>
          </div>
          <div className="panel-body flex flex-col gap-3">
            <form onSubmit={addQuest} className="flex gap-2 flex-wrap">
              <input
                className="input"
                style={{ flex: 1, minWidth: 160 }}
                placeholder="Neue Quest..."
                value={questTitle}
                onChange={(e) => setQuestTitle(e.target.value)}
              />
              <input
                className="input"
                style={{ flex: 1.4, minWidth: 180 }}
                placeholder="Kurzbeschreibung..."
                value={questSummary}
                onChange={(e) => setQuestSummary(e.target.value)}
              />
              <button type="submit" className="btn btn-sm btn-primary">
                <Plus size={13} />
              </button>
            </form>

            {character.journal.quests.map((q) => (
              <div
                key={q.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--bg-surface-inset)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong style={{ textDecoration: q.status === 'completed' ? 'line-through' : 'none' }}>
                    {q.title}
                  </strong>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className={`btn btn-xs ${q.status === 'active' ? 'btn-primary' : ''}`}
                      onClick={() => cycleQuestStatus(q.id, 'active')}
                    >
                      Aktiv
                    </button>
                    <button
                      type="button"
                      className={`btn btn-xs ${q.status === 'completed' ? 'btn-arcane' : ''}`}
                      onClick={() => cycleQuestStatus(q.id, 'completed')}
                    >
                      <CheckCircle2 size={11} /> Fertig
                    </button>
                    <button
                      type="button"
                      className={`btn btn-xs ${q.status === 'failed' ? 'btn-danger' : ''}`}
                      onClick={() => cycleQuestStatus(q.id, 'failed')}
                    >
                      <XCircle size={11} /> Gescheitert
                    </button>
                  </div>
                </div>
                <p className="text-xs text-muted" style={{ margin: '5px 0 0' }}>
                  {q.summary}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Right: Personality & NPC / Faction Notes */}
      <div className="flex flex-col gap-4">
        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">Persönlichkeit &amp; Hintergrund</h2>
          </div>
          <div className="panel-body flex flex-col gap-3">
            {(
              [
                ['traits', 'Persönlichkeitsmerkmale'],
                ['ideals', 'Ideale'],
                ['bonds', 'Bindungen'],
                ['flaws', 'Makel'],
                ['backstory', 'Hintergrundgeschichte'],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="field-label">{label}</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: field === 'backstory' ? 110 : 58 }}
                  value={character.journal.personality[field]}
                  onChange={(e) => updatePersonality(field, e.target.value)}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="arcane-surface">
          <div className="panel-header">
            <h2 className="panel-title">
              <Users size={14} /> NSC- &amp; Fraktions-Notizen
            </h2>
          </div>
          <div className="panel-body flex flex-col gap-3">
            <form onSubmit={addNpc} className="flex flex-col gap-2">
              <div className="grid-2">
                <input
                  className="input"
                  placeholder="NSC-Name"
                  value={npcName}
                  onChange={(e) => setNpcName(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="Fraktion / Ort"
                  value={npcFaction}
                  onChange={(e) => setNpcFaction(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <input
                  className="input"
                  placeholder="Eindruck, Geheimnisse, Versprechen..."
                  value={npcNotes}
                  onChange={(e) => setNpcNotes(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary">
                  <Plus size={13} />
                </button>
              </div>
            </form>

            {character.journal.npcNotes.map((npc) => (
              <div
                key={npc.id}
                style={{
                  padding: '9px 11px',
                  borderRadius: 8,
                  background: 'var(--bg-surface-inset)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between">
                  <strong>{npc.name}</strong>
                  <span className="badge badge-brass">{npc.faction}</span>
                </div>
                <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                  {npc.notes}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
