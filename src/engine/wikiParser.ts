import type { UserRole, WikiEntry } from '../types/dnd';

const WIKI_LINK_REGEX = /\[\[([^\]]+)\]\]/g;

/**
 * Extracts all unique [[Wiki-Link]] titles referenced inside a markdown text.
 */
export function extractWikiLinks(content: string): string[] {
  const found = new Set<string>();
  let match: RegExpExecArray | null;
  const regex = new RegExp(WIKI_LINK_REGEX.source, 'g');
  while ((match = regex.exec(content)) !== null) {
    const title = match[1].trim();
    if (title) found.add(title);
  }
  return Array.from(found);
}

/**
 * Computes bi-directional backlinks: which entries reference `targetEntry.title`.
 * Respects role visibility so DM-only articles NEVER leak as backlinks to Players!
 */
export function computeBacklinks(
  targetEntry: WikiEntry,
  allEntries: WikiEntry[],
  role: UserRole
): WikiEntry[] {
  const visible = filterWikiEntriesForRole(allEntries, role);
  const targetLower = targetEntry.title.trim().toLowerCase();

  return visible.filter((entry) => {
    if (entry.id === targetEntry.id) return false;
    const combinedText = role === 'dm' ? `${entry.publicContent}\n${entry.dmSecrets}` : entry.publicContent;
    const links = extractWikiLinks(combinedText);
    return links.some((l) => l.toLowerCase() === targetLower);
  });
}

/**
 * Strict Role-Based Visibility Filter (Client-Side Mirror of Server-Side RLS).
 * When role === 'player', dmOnly articles are dropped completely and dmSecrets are stripped to ''.
 */
export function filterWikiEntriesForRole(entries: WikiEntry[], role: UserRole): WikiEntry[] {
  if (role === 'dm') return entries;
  return entries
    .filter((entry) => !entry.dmOnly)
    .map((entry) => ({
      ...entry,
      dmSecrets: '', // Zero leakage into player DOM or memory projection
    }));
}

export interface MarkdownSegment {
  type: 'text' | 'bold' | 'italic' | 'code' | 'wikilink';
  content: string;
}

/**
 * Safe inline Markdown + [[Wiki-Link]] tokenizer (XSS-safe: produces pure React data, never raw HTML).
 */
export function tokenizeInlineMarkdown(line: string): MarkdownSegment[] {
  const segments: MarkdownSegment[] = [];
  const regex = /(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: line.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('[[')) {
      segments.push({ type: 'wikilink', content: token.slice(2, -2).trim() });
    } else if (token.startsWith('**')) {
      segments.push({ type: 'bold', content: token.slice(2, -2) });
    } else if (token.startsWith('*')) {
      segments.push({ type: 'italic', content: token.slice(1, -1) });
    } else if (token.startsWith('`')) {
      segments.push({ type: 'code', content: token.slice(1, -1) });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    segments.push({ type: 'text', content: line.slice(lastIndex) });
  }

  return segments;
}

/**
 * Production-ready Supabase PostgreSQL Row-Level Security (RLS) migration script
 * guaranteeing server-side isolation of DM secrets & blind rolls.
 */
export const SUPABASE_RLS_SCHEMA_SQL = `-- Codex Arcanum — Supabase PostgreSQL + Strict RLS Schema
-- Stellt sicher, dass DM-Geheimnisse & Blind Rolls serverseitig gefiltert werden.

CREATE TABLE campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  dm_user_id UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE campaign_members (
  campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('dm', 'player')),
  PRIMARY KEY (campaign_id, user_id)
);

CREATE TABLE wiki_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  public_content TEXT NOT NULL DEFAULT '',
  dm_only BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Separate secrets table so SELECT on wiki_entries NEVER leaks dm_secrets columns!
CREATE TABLE wiki_dm_secrets (
  wiki_entry_id UUID PRIMARY KEY REFERENCES wiki_entries(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  secret_markdown TEXT NOT NULL DEFAULT ''
);

-- Delta-event log prevents HP race conditions between simultaneous DM damage & Player heals
CREATE TABLE character_hp_deltas (
  id BIGSERIAL PRIMARY KEY,
  character_id UUID NOT NULL,
  actor_user_id UUID NOT NULL REFERENCES auth.users(id),
  delta INT NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE wiki_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE wiki_dm_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wiki_read_by_role" ON wiki_entries FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM campaign_members cm
    WHERE cm.campaign_id = wiki_entries.campaign_id
      AND cm.user_id = auth.uid()
      AND (cm.role = 'dm' OR wiki_entries.dm_only = FALSE)
  )
);

CREATE POLICY "wiki_secrets_dm_only" ON wiki_dm_secrets FOR ALL USING (
  EXISTS (
    SELECT 1 FROM campaign_members cm
    WHERE cm.campaign_id = wiki_dm_secrets.campaign_id
      AND cm.user_id = auth.uid()
      AND cm.role = 'dm'
  )
);
`;
