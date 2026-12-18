import React, { useState } from 'react';
import {
  CloudDownload,
  Database,
  Download,
  Printer,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { syncCompendiumFromOpen5e } from '../../data/open5eSync';
import { SUPABASE_RLS_SCHEMA_SQL } from '../../engine/wikiParser';
import { downloadJsonFile } from '../../store/persistence';
import { useCodexStore, type PersistedCampaignData } from '../../store/useCodexStore';
import { SlideOverDrawer } from './SlideOverDrawer';

export const CreditsDrawer: React.FC = () => {
  const open = useCodexStore((s) => s.creditsDrawerOpen);
  const setOpen = useCodexStore((s) => s.setCreditsDrawerOpen);
  const reduceMotion = useCodexStore((s) => s.reduceMotion);
  const setReduceMotion = useCodexStore((s) => s.setReduceMotion);
  const exportCampaignJson = useCodexStore((s) => s.exportCampaignJson);
  const importCampaignJson = useCodexStore((s) => s.importCampaignJson);
  const resetDemoCampaign = useCodexStore((s) => s.resetDemoCampaign);
  const mergeCompendium = useCodexStore((s) => s.mergeCompendium);
  const spellsCount = useCodexStore((s) => s.spells.length);
  const monstersCount = useCodexStore((s) => s.monsters.length);

  const [syncStatus, setSyncStatus] = useState<string>('');
  const [syncing, setSyncing] = useState(false);

  const handleOpen5eSync = async () => {
    setSyncing(true);
    setSyncStatus('Synchronisiere SRD 5.1 Daten von api.open5e.com...');
    const res = await syncCompendiumFromOpen5e();
    if (res.spells.length > 0 || res.monsters.length > 0) {
      mergeCompendium(res.spells, res.monsters);
      setSyncStatus(
        `Erfolgreich synchronisiert & offline in IndexedDB gecacht: +${res.spells.length} Zauber, +${res.monsters.length} Monster.`
      );
    } else {
      setSyncStatus(res.error ?? 'Keine neuen Einträge geladen.');
    }
    setSyncing(false);
  };

  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<PersistedCampaignData>;
        importCampaignJson(parsed);
        setSyncStatus('Kampagnen-Backup erfolgreich importiert!');
      } catch {
        setSyncStatus('Fehler: Ungültige JSON-Datei.');
      }
    };
    reader.readAsText(file);
  };

  const downloadSupabaseSql = () => {
    const blob = new Blob([SUPABASE_RLS_SCHEMA_SQL], { type: 'text/sql' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'codex_arcanum_supabase_rls.sql';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <SlideOverDrawer
      open={open}
      onClose={() => setOpen(false)}
      title="Einstellungen, Backup & Lizenzen"
      subtitle="Offline-First Persistenz · Dual-Screen BroadcastChannel Sync · CC-BY-4.0 Hygiene"
      widthPx={560}
    >
      <div className="flex flex-col gap-4">
        {/* Data Backup & PDF Print */}
        <section className="arcane-surface" style={{ padding: 14 }}>
          <h3 className="panel-title" style={{ marginBottom: 10 }}>
            <Database size={14} /> Datensicherheit & Export (Modul D.3)
          </h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() =>
                downloadJsonFile(
                  `codex-arcanum-backup-${new Date().toISOString().slice(0, 10)}.json`,
                  exportCampaignJson()
                )
              }
            >
              <Download size={14} /> JSON-Backup speichern
            </button>

            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> JSON importieren
              <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleJsonImport} />
            </label>

            <button type="button" className="btn btn-sm" onClick={() => window.print()}>
              <Printer size={14} /> Bogen drucken / PDF
            </button>

            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => {
                if (window.confirm('Kampagne auf die Demo „Chroniken von Aethelgard“ zurücksetzen?')) {
                  void resetDemoCampaign();
                  setSyncStatus('Demo-Kampagne wiederhergestellt.');
                }
              }}
            >
              <RotateCcw size={14} /> Demo zurücksetzen
            </button>
          </div>
          <p className="text-xs text-muted" style={{ marginTop: 10, marginBottom: 0 }}>
            Auto-Save speichert jede Änderung nach 500ms lokal in <strong>IndexedDB</strong>. Öffne Codex
            Arcanum in einem zweiten Browser-Tab (z. B. Spieler-Ansicht auf dem TV), um Live-Sync per{' '}
            <code>BroadcastChannel</code> sofort zu testen!
          </p>
        </section>

        {/* Open5e Live Compendium Hydration */}
        <section className="arcane-surface" style={{ padding: 14 }}>
          <h3 className="panel-title" style={{ marginBottom: 8 }}>
            <CloudDownload size={14} /> SRD-Kompendium Hydration (Open5e)
          </h3>
          <div className="text-xs text-muted" style={{ marginBottom: 10 }}>
            Aktuell lokal offline verfügbar: <strong>{spellsCount} Zauber</strong> &{' '}
            <strong>{monstersCount} Monster</strong> (0ms Latenz).
          </div>
          <button
            type="button"
            className="btn btn-sm btn-arcane"
            disabled={syncing}
            onClick={() => void handleOpen5eSync()}
          >
            <CloudDownload size={14} />
            {syncing ? 'Synchronisiere...' : 'Open5e SRD nachladen & cachen'}
          </button>
          {syncStatus && (
            <div className="text-xs" style={{ marginTop: 8, color: 'var(--accent-arcane)' }}>
              {syncStatus}
            </div>
          )}
        </section>

        {/* Accessibility & Performance */}
        <section className="arcane-surface" style={{ padding: 14 }}>
          <h3 className="panel-title" style={{ marginBottom: 8 }}>
            Performance & Barrierefreiheit
          </h3>
          <label className="flex items-center justify-between gap-2 text-sm" style={{ cursor: 'pointer' }}>
            <span>Würfel- & Effekt-Animationen reduzieren (schwache Geräte / A11y)</span>
            <input
              type="checkbox"
              checked={reduceMotion}
              onChange={(e) => setReduceMotion(e.target.checked)}
            />
          </label>
        </section>

        {/* Supabase RLS Architecture Export */}
        <section className="arcane-surface" style={{ padding: 14 }}>
          <h3 className="panel-title" style={{ marginBottom: 8 }}>
            <ShieldCheck size={14} /> Cloud-Multiplayer & Row-Level Security (Supabase)
          </h3>
          <p className="text-xs text-muted" style={{ marginTop: 0 }}>
            DM-Geheimnisse und Blind Rolls werden bereits im Spieler-Zustand strikt herausgefiltert. Für
            Online-Multiplayer über das Internet kannst du das fertige PostgreSQL-RLS-Schema herunterladen:
          </p>
          <button type="button" className="btn btn-sm" onClick={downloadSupabaseSql}>
            <Download size={14} /> Supabase RLS Migration (.sql)
          </button>
        </section>

        {/* Mandatory CC-BY Attribution & License Hygiene (Blueprint 5.7) */}
        <section className="arcane-surface" style={{ padding: 14 }}>
          <h3 className="panel-title" style={{ marginBottom: 8 }}>
            Credits & Open-Source Lizenzen (Pflichtangaben)
          </h3>
          <ul className="text-xs text-muted" style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>
              <strong>System Reference Document 5.1 / 5.2 (SRD):</strong> Material von Wizards of the Coast
              LLC unter Creative Commons Attribution 4.0 International License (<strong>CC-BY-4.0</strong>).
              Keine proprietären Nicht-SRD-Inhalte enthalten.
            </li>
            <li>
              <strong>Open5e API (api.open5e.com):</strong> Offene SRD-Regeldaten unter CC-BY-4.0 / OGL.
            </li>
            <li>
              <strong>Lucide Icons:</strong> UI-Icons unter ISC-Lizenz. Eigene Inline-SVG-RPG-Symbole unter
              CC0 1.0 Public Domain.
            </li>
            <li>
              <strong>Typografie (@fontsource):</strong> Cinzel, Inter &amp; JetBrains Mono unter SIL Open
              Font License 1.1 (DSGVO-konform lokal gebündelt).
            </li>
            <li>
              <strong>Three.js (WebGL 3D-Viewport):</strong> Interaktive 3D-Ansicht im Blender-Stil unter
              MIT-Lizenz.
            </li>
            <li>
              <strong>Audio &amp; Kartografie-Texturen:</strong> 100% prozedurale Web Audio API Synthese und
              Canvas-2D-Muster (CC0 / lizenzfrei, 0 KB Drittanbieter-Assets).
            </li>
          </ul>
        </section>
      </div>
    </SlideOverDrawer>
  );
};
