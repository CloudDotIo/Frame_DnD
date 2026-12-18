import React, { useState } from 'react';
import { Calendar, CloudRain, Compass, MapPin, Moon, Plus, Ruler, Upload } from 'lucide-react';
import { generateWeather } from '../../engine/generators';
import { filterWikiEntriesForRole } from '../../engine/wikiParser';
import { useCodexStore } from '../../store/useCodexStore';

const MOON_PHASES = [
  '🌑 Neumond',
  '🌒 Zunehmende Sichel',
  '🌓 Erstes Viertel',
  '🌔 Zunehmender Dreiviertelmond',
  '🌕 Vollmond',
  '🌖 Abnehmender Dreiviertelmond',
  '🌗 Letztes Viertel',
  '🌘 Abnehmende Sichel',
];

export const RegionalMapCalendar: React.FC = () => {
  const wikiEntries = useCodexStore((s) => s.wikiEntries);
  const role = useCodexStore((s) => s.role);
  const calendar = useCodexStore((s) => s.calendar);
  const regionalMapDataUrl = useCodexStore((s) => s.regionalMapDataUrl);
  const advanceCalendarDay = useCodexStore((s) => s.advanceCalendarDay);
  const updateCalendar = useCodexStore((s) => s.updateCalendar);
  const setRegionalMapDataUrl = useCodexStore((s) => s.setRegionalMapDataUrl);
  const setDmTab = useCodexStore((s) => s.setDmTab);

  const [zoom, setZoom] = useState(1);
  const [measurePoints, setMeasurePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [mapWidthMiles, setMapWidthMiles] = useState(160);
  const [travelPace, setTravelPace] = useState<'slow' | 'normal' | 'fast' | 'ship'>('normal');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evDmOnly, setEvDmOnly] = useState(false);

  const visibleEntries = filterWikiEntriesForRole(wikiEntries, role);
  const pinnedEntries = visibleEntries.filter((w) => Boolean(w.mapPin));
  const selectedPin = pinnedEntries.find((w) => w.id === selectedPinId) ?? null;

  const milesPerDay =
    travelPace === 'slow' ? 18 : travelPace === 'normal' ? 24 : travelPace === 'fast' ? 30 : 48;

  const measuredMiles = (() => {
    if (measurePoints.length < 2) return 0;
    const dx = measurePoints[1].x - measurePoints[0].x;
    const dy = measurePoints[1].y - measurePoints[0].y;
    const pctDist = Math.hypot(dx, dy) / 100;
    return Math.round(pctDist * mapWidthMiles * 10) / 10;
  })();

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    setMeasurePoints((prev) => (prev.length >= 2 ? [{ x: xPct, y: yPct }] : [...prev, { x: xPct, y: yPct }]));
  };

  const handleUploadMap = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setRegionalMapDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    updateCalendar({
      events: [
        ...calendar.events,
        {
          id: `ev_${Date.now()}`,
          year: calendar.year,
          monthIndex: calendar.monthIndex,
          day: calendar.day,
          title: evTitle.trim(),
          description: evDesc.trim(),
          dmOnly: evDmOnly,
        },
      ],
    });
    setEvTitle('');
    setEvDesc('');
  };

  const currentMonth = calendar.months[calendar.monthIndex]?.name ?? 'Nebelmond';

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 16, alignItems: 'start' }}>
      {/* LEFT: INTERACTIVE REGIONAL MAP WITH WIKI PINS & TRAVEL CALCULATOR (B.1.2) */}
      <section className="arcane-surface">
        <div className="panel-header flex-wrap">
          <h2 className="panel-title">
            <Compass size={15} /> Interaktive Regionalkarte &amp; Reisezeit-Rechner
          </h2>
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" className="btn btn-xs" onClick={() => setZoom((z) => Math.max(1, z - 0.25))}>
              −
            </button>
            <span className="font-mono text-xs">{Math.round(zoom * 100)}%</span>
            <button type="button" className="btn btn-xs" onClick={() => setZoom((z) => Math.min(2.2, z + 0.25))}>
              +
            </button>
            <label className="btn btn-xs" style={{ cursor: 'pointer' }}>
              <Upload size={12} /> Eigene Karte
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleUploadMap} />
            </label>
          </div>
        </div>

        <div className="panel-body flex flex-col gap-3">
          <div
            style={{
              position: 'relative',
              overflow: 'auto',
              borderRadius: 10,
              border: '1px solid var(--border-hover)',
              background: '#161b22',
              maxHeight: 460,
            }}
          >
            <div
              onClick={handleMapClick}
              style={{
                position: 'relative',
                width: `${zoom * 100}%`,
                aspectRatio: '16 / 10',
                cursor: 'crosshair',
                backgroundImage: regionalMapDataUrl ? `url(${regionalMapDataUrl})` : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              {/* Default Procedural Arcane Cartography SVG Map of Aethelgard */}
              {!regionalMapDataUrl && (
                <svg
                  viewBox="0 0 800 500"
                  style={{ width: '100%', height: '100%', display: 'block' }}
                  aria-label="Regionalkarte von Aethelgard"
                >
                  <defs>
                    <radialGradient id="seaGrad" cx="50%" cy="50%" r="70%">
                      <stop offset="0%" stopColor="#1b2a38" />
                      <stop offset="100%" stopColor="#0f1720" />
                    </radialGradient>
                  </defs>
                  <rect width="800" height="500" fill="url(#seaGrad)" />
                  {/* Cartographic Rhumb Lines */}
                  <g stroke="rgba(212,175,55,0.12)" strokeWidth="1">
                    <line x1="0" y1="250" x2="800" y2="250" />
                    <line x1="400" y1="0" x2="400" y2="500" />
                    <circle cx="400" cy="250" r="190" fill="none" strokeDasharray="4 6" />
                    <circle cx="400" cy="250" r="110" fill="none" strokeDasharray="2 6" />
                  </g>
                  {/* Landmass Silhouette */}
                  <path
                    d="M 140 280 Q 170 150 310 120 T 560 95 Q 680 120 710 230 T 650 390 Q 520 430 390 385 T 185 370 Z"
                    fill="#26231d"
                    stroke="#d4af37"
                    strokeOpacity="0.45"
                    strokeWidth="2"
                  />
                  {/* Mountain Ridges */}
                  <g fill="none" stroke="#94a3b8" strokeOpacity="0.38" strokeWidth="1.5">
                    <path d="M 480 150 L 505 115 L 530 150 M 520 155 L 548 118 L 575 155 M 555 162 L 580 130 L 605 162" />
                    <path d="M 560 320 L 585 285 L 610 320 M 595 330 L 620 295 L 645 330" />
                  </g>
                  {/* River */}
                  <path
                    d="M 520 150 Q 430 200 350 230 T 225 250"
                    fill="none"
                    stroke="#2dd4bf"
                    strokeOpacity="0.45"
                    strokeWidth="3"
                  />
                  {/* Labels */}
                  <text x="65" y="460" fill="#d4af37" opacity="0.65" fontSize="13" fontFamily="Cinzel, serif" letterSpacing="3">
                    KÜSTE VON AETHELGARD · MASSSTAB {mapWidthMiles} MEILEN
                  </text>
                </svg>
              )}

              {/* Measure Line SVG Overlay */}
              {measurePoints.length === 2 && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                >
                  <line
                    x1={measurePoints[0].x}
                    y1={measurePoints[0].y}
                    x2={measurePoints[1].x}
                    y2={measurePoints[1].y}
                    stroke="#2dd4bf"
                    strokeWidth="0.6"
                    strokeDasharray="1.5 1"
                  />
                </svg>
              )}

              {/* Linked Wiki Pins */}
              {pinnedEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPinId(entry.id);
                  }}
                  style={{
                    position: 'absolute',
                    left: `${entry.mapPin!.x}%`,
                    top: `${entry.mapPin!.y}%`,
                    transform: 'translate(-50%, -100%)',
                    background: 'var(--bg-surface)',
                    border: `2px solid ${entry.mapPin!.color}`,
                    borderRadius: 99,
                    padding: '3px 8px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.6)',
                  }}
                >
                  <MapPin size={12} style={{ color: entry.mapPin!.color }} />
                  {entry.title}
                </button>
              ))}
            </div>
          </div>

          {/* Distance & Travel Time Calculator Bar */}
          <div
            className="flex items-center justify-between flex-wrap gap-2"
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-2 text-xs">
              <Ruler size={14} className="text-arcane" />
              {measuredMiles > 0 ? (
                <span>
                  Distanz: <strong className="font-mono text-brass">{measuredMiles} Meilen</strong> →{' '}
                  <strong className="font-mono text-arcane">
                    {(measuredMiles / milesPerDay).toFixed(1)} Reisetage
                  </strong>
                </span>
              ) : (
                <span className="text-muted">Klicke 2 Punkte auf der Karte, um Entfernung &amp; Reisezeit zu messen.</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <select
                className="select text-xs"
                style={{ width: 'auto', padding: '4px 7px' }}
                value={travelPace}
                onChange={(e) => setTravelPace(e.target.value as typeof travelPace)}
              >
                <option value="slow">Langsam (18 mi/Tag · Heimlich)</option>
                <option value="normal">Normal (24 mi/Tag)</option>
                <option value="fast">Schnell (30 mi/Tag · -5 Pass. Wahrn.)</option>
                <option value="ship">Segelschiff (48 mi/Tag)</option>
              </select>
              <input
                type="number"
                className="input font-mono text-xs"
                style={{ width: 70, padding: '4px 6px' }}
                value={mapWidthMiles}
                onChange={(e) => setMapWidthMiles(Math.max(10, parseInt(e.target.value, 10) || 100))}
                title="Kartenbreite in Meilen"
              />
            </div>
          </div>

          {selectedPin && (
            <div
              className="flex items-center justify-between gap-2"
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'var(--bg-active)',
                border: '1px solid var(--border-hover)',
              }}
            >
              <div>
                <strong className="text-brass">{selectedPin.title}</strong> ({selectedPin.category})
                <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                  {selectedPin.publicContent.slice(0, 140)}...
                </div>
              </div>
              <button type="button" className="btn btn-xs btn-primary" onClick={() => setDmTab('wiki')}>
                Im Wiki öffnen
              </button>
            </div>
          )}
        </div>
      </section>

      {/* RIGHT: CAMPAIGN CALENDAR & TIMELINE (B.1.3) */}
      <section className="arcane-surface">
        <div className="panel-header">
          <h2 className="panel-title">
            <Calendar size={14} /> Kampagnen-Kalender &amp; Zeitlinie
          </h2>
          <div className="flex gap-1">
            <button type="button" className="btn btn-xs btn-primary" onClick={() => advanceCalendarDay(1)}>
              +1 Tag
            </button>
            <button type="button" className="btn btn-xs" onClick={() => advanceCalendarDay(7)}>
              +1 Woche
            </button>
          </div>
        </div>
        <div className="panel-body flex flex-col gap-3">
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-hover)',
              textAlign: 'center',
            }}
          >
            <div className="text-xs text-muted">{calendar.name}</div>
            <div className="font-display text-brass" style={{ fontSize: 22, margin: '4px 0' }}>
              {calendar.day}. {currentMonth} {calendar.year} {calendar.era}
            </div>
            <div className="flex items-center justify-center gap-3 text-xs text-muted flex-wrap">
              <span className="flex items-center gap-1">
                <Moon size={12} /> {MOON_PHASES[calendar.moonPhaseIndex]}
              </span>
              <span className="flex items-center gap-1">
                <CloudRain size={12} /> {calendar.weather}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-xs"
              style={{ marginTop: 10 }}
              onClick={() => updateCalendar({ weather: generateWeather().weather })}
            >
              Neues Wetter würfeln
            </button>
          </div>

          <form onSubmit={handleAddEvent} className="flex flex-col gap-2">
            <input
              className="input"
              placeholder="Ereignis / Deadline am aktuellen Tag..."
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
            />
            <div className="flex gap-2 items-center">
              <input
                className="input"
                placeholder="Beschreibung..."
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
              />
              <label className="flex items-center gap-1 text-xs" style={{ whiteSpace: 'nowrap' }}>
                <input type="checkbox" checked={evDmOnly} onChange={(e) => setEvDmOnly(e.target.checked)} />
                DM
              </label>
              <button type="submit" className="btn btn-sm btn-primary">
                <Plus size={13} />
              </button>
            </div>
          </form>

          <div className="flex flex-col gap-2">
            {calendar.events.map((ev) => (
              <div
                key={ev.id}
                style={{
                  padding: '9px 11px',
                  borderRadius: 8,
                  background: 'var(--bg-surface-inset)',
                  borderLeft: `3px solid ${ev.dmOnly ? 'var(--danger)' : 'var(--accent-brass)'}`,
                }}
              >
                <div className="flex items-center justify-between text-xs">
                  <strong>{ev.title}</strong>
                  <span className="font-mono text-muted">
                    {ev.day}. {calendar.months[ev.monthIndex]?.name} {ev.year}
                  </span>
                </div>
                {ev.description && (
                  <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                    {ev.description}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
