import React, { useEffect, useState } from 'react';
import {
  Box,
  Brush,
  Columns2,
  Copy,
  Download,
  Eraser,
  Grid,
  Lightbulb,
  Map as MapIcon,
  MousePointer2,
  Redo2,
  RotateCw,
  Sparkles,
  SquareDashed,
  Trash2,
  Trees,
  Undo2,
} from 'lucide-react';
import { ASSET_MAP, getAssetsByCategory } from '../../data/assetManifest';
import { bakeMapBuilderToWebP } from '../../engine/mapBaker';
import { getAssetThumbnailUrl, MAP_PRESETS } from '../../engine/mapBuilderTools';
import { useCodexStore } from '../../store/useCodexStore';
import { MapBuilder2DCanvas } from './MapBuilder2DCanvas';
import { MapBuilder3DViewport, type StudioTool } from './MapBuilder3DViewport';

type StudioViewMode = '2d' | '3d' | 'split';

export const MapBuilderStudio: React.FC = () => {
  const project = useCodexStore((s) => s.mapBuilder);
  const tokens = useCodexStore((s) => s.vttMap.tokens);
  const canUndo = useCodexStore((s) => s.mapBuilderPast.length > 0);
  const canRedo = useCodexStore((s) => s.mapBuilderFuture.length > 0);
  const updateMapBuilder = useCodexStore((s) => s.updateMapBuilder);
  const undoMapBuilder = useCodexStore((s) => s.undoMapBuilder);
  const redoMapBuilder = useCodexStore((s) => s.redoMapBuilder);
  const applyBakedMapToVtt = useCodexStore((s) => s.applyBakedMapToVtt);

  const terrainAssets = getAssetsByCategory('terrain');
  const wallAssets = getAssetsByCategory('wall');
  const propAssets = getAssetsByCategory('prop');

  // Default to Split 2D + 3D view so the Blender-style 3D power shines immediately!
  const [viewMode, setViewMode] = useState<StudioViewMode>('split');
  const [activeTool, setActiveTool] = useState<StudioTool>('room');
  const [selectedAssetId, setSelectedAssetId] = useState<string>(wallAssets[0].id);

  // Room Tool settings (1-drag complete rooms!)
  const [roomFloorTerrainId, setRoomFloorTerrainId] = useState<string>('terrain_tavern_wood');
  const [roomWallAssetId, setRoomWallAssetId] = useState<string>('wall_dungeon_stone');
  const [roomAutoDoor, setRoomAutoDoor] = useState<boolean>(true);

  const [brushShape, setBrushShape] = useState<'circle' | 'square'>('circle');
  const [brushRadius, setBrushRadius] = useState(46);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [propScale, setPropScale] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null);
  const [bakeStatus, setBakeStatus] = useState('');
  const [isBaking, setIsBaking] = useState(false);

  const selectedProp = project.props.find((p) => p.id === selectedPropId) ?? null;

  // Intuitive Hotkeys: Ctrl+Z / Ctrl+Y Undo/Redo, R Rotate, Del Delete selected prop, V/B/W/T/P/E tools
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoMapBuilder();
        else undoMapBuilder();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoMapBuilder();
        return;
      }

      const k = e.key.toLowerCase();
      if (k === 'r') {
        if (selectedPropId) {
          updateMapBuilder((p) => ({
            ...p,
            props: p.props.map((pr) =>
              pr.id === selectedPropId ? { ...pr, rotationDeg: (pr.rotationDeg + 45) % 360 } : pr
            ),
          }));
        } else {
          setRotationDeg((deg) => (deg + 90) % 360);
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedPropId) {
        updateMapBuilder((p) => ({
          ...p,
          props: p.props.filter((pr) => pr.id !== selectedPropId),
        }));
        setSelectedPropId(null);
      } else if (k === 'v') setActiveTool('select');
      else if (k === 'b') setActiveTool('room');
      else if (k === 'w') {
        setActiveTool('wall');
        setSelectedAssetId(wallAssets[0].id);
      } else if (k === 't') {
        setActiveTool('terrain');
        setSelectedAssetId(terrainAssets[0].id);
      } else if (k === 'p') {
        setActiveTool('prop');
        setSelectedAssetId(propAssets[0].id);
      } else if (k === 'e') setActiveTool('erase');
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPropId, undoMapBuilder, redoMapBuilder, updateMapBuilder, wallAssets, terrainAssets, propAssets]);

  const selectTool = (tool: StudioTool) => {
    setActiveTool(tool);
    if (tool === 'terrain') setSelectedAssetId(terrainAssets[0].id);
    else if (tool === 'wall') setSelectedAssetId(wallAssets[0].id);
    else if (tool === 'prop') setSelectedAssetId(propAssets[0].id);
  };

  const handleApplyPreset = (presetId: string) => {
    const found = MAP_PRESETS.find((pr) => pr.id === presetId);
    if (!found) return;
    setSelectedPropId(null);
    updateMapBuilder(() => found.build());
    setBakeStatus(`Vorlage „${found.name}“ geladen.`);
  };

  const handleBakeToBattlemap = async () => {
    setIsBaking(true);
    setBakeStatus('Backe Karte zu WebP (0.85) & übernehme Smart-Wände + Lichter...');
    const baked = await bakeMapBuilderToWebP(project);
    setBakeStatus(
      `Gebacken! ${Math.round(baked.byteSize / 1024)} KB WebP · ${baked.walls.length} Licht-Wände · ${baked.lightSources.length} Lichtquellen.`
    );
    applyBakedMapToVtt(baked.dataUrl, baked.walls, baked.lightSources);
    setIsBaking(false);
  };

  const handleDownloadWebP = async () => {
    const baked = await bakeMapBuilderToWebP(project);
    const a = document.createElement('a');
    a.href = baked.dataUrl;
    a.download = 'codex-arcanum-battlemap.webp';
    a.click();
  };

  const paletteAssets =
    activeTool === 'terrain' ? terrainAssets : activeTool === 'wall' ? wallAssets : propAssets;

  const updateSelectedProp = (patch: Partial<NonNullable<typeof selectedProp>>) => {
    if (!selectedPropId) return;
    updateMapBuilder((p) => ({
      ...p,
      props: p.props.map((pr) => (pr.id === selectedPropId ? { ...pr, ...patch } : pr)),
    }));
  };

  const duplicateSelectedProp = () => {
    if (!selectedProp) return;
    const copyId = `pr_dup_${Date.now()}`;
    updateMapBuilder((p) => ({
      ...p,
      props: [
        ...p.props,
        { ...selectedProp, id: copyId, x: selectedProp.x + 35, y: selectedProp.y + 35 },
      ],
    }));
    setSelectedPropId(copyId);
  };

  const resizeMap = (dCols: number, dRows: number) => {
    updateMapBuilder((p) => ({
      ...p,
      cols: Math.max(8, Math.min(32, p.cols + dCols)),
      rows: Math.max(8, Math.min(24, p.rows + dRows)),
    }));
  };

  return (
    <div className="flex flex-col gap-3" style={{ height: 'calc(100vh - 146px)', minHeight: 560 }}>
      {/* TOP COMPACT STUDIO HEADER BAR (View Switch, Undo/Redo, Presets, Size, 1-Click Bake) */}
      <div
        className="arcane-surface flex items-center justify-between flex-wrap gap-2"
        style={{ padding: '8px 12px' }}
      >
        {/* 2D / 3D Blender / Split-View Switcher */}
        <div className="segmented-control" role="group" aria-label="Studio Ansicht">
          <button
            id="studio-view-2d"
            type="button"
            className={`segmented-btn ${viewMode === '2d' ? 'active' : ''}`}
            onClick={() => setViewMode('2d')}
          >
            <MapIcon size={13} /> 2D-Plan
          </button>
          <button
            id="studio-view-split"
            type="button"
            className={`segmented-btn ${viewMode === 'split' ? 'active-arcane' : ''}`}
            onClick={() => setViewMode('split')}
          >
            <Columns2 size={13} /> Split 2D + 3D
          </button>
          <button
            id="studio-view-3d"
            type="button"
            className={`segmented-btn ${viewMode === '3d' ? 'active-arcane' : ''}`}
            onClick={() => setViewMode('3d')}
          >
            <Box size={13} /> 3D-Ansicht (Blender)
          </button>
        </div>

        {/* Undo / Redo + Quick Starter Presets */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1">
            <button
              id="studio-undo-btn"
              type="button"
              className="btn btn-xs"
              disabled={!canUndo}
              onClick={() => {
                undoMapBuilder();
                setBakeStatus('Schritt rückgängig gemacht.');
              }}
              title="Rückgängig (Strg+Z)"
            >
              <Undo2 size={13} />
            </button>
            <button
              id="studio-redo-btn"
              type="button"
              className="btn btn-xs"
              disabled={!canRedo}
              onClick={() => {
                redoMapBuilder();
                setBakeStatus('Schritt wiederhergestellt.');
              }}
              title="Wiederholen (Strg+Y)"
            >
              <Redo2 size={13} />
            </button>
          </div>

          <select
            id="studio-preset-select"
            aria-label="Karten-Vorlage laden"
            className="select text-xs"
            style={{ width: 'auto', padding: '5px 9px' }}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                handleApplyPreset(e.target.value);
                e.target.value = '';
              }
            }}
          >
            <option value="">✨ Schnell-Vorlage laden...</option>
            {MAP_PRESETS.map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.name} — {pr.subtitle}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 text-xs font-mono text-muted" title="Kartengröße (Felder)">
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => resizeMap(-2, 0)}>
              −
            </button>
            <span>
              {project.cols}×{project.rows}
            </span>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => resizeMap(2, 2)}>
              +
            </button>
          </div>
        </div>

        {/* Bake to Battlemap + Download */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => void handleDownloadWebP()}
            title="Fertige Karte als WebP-Bild speichern"
          >
            <Download size={13} /> WebP
          </button>
          <button
            id="bake-to-battlemap-btn"
            type="button"
            className="btn btn-sm btn-primary"
            disabled={isBaking}
            onClick={() => void handleBakeToBattlemap()}
          >
            <Sparkles size={14} /> 1-Klick-Bake in Battlemap
          </button>
        </div>
      </div>

      {/* MAIN STUDIO WORKSPACE: LEFT TOOL/ASSET PALETTE + CENTER 2D/3D/SPLIT VIEWPORT */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: '286px 1fr',
          gap: 12,
        }}
      >
        {/* LEFT INTUITIVE TOOL & VISUAL ASSET PALETTE */}
        <aside className="arcane-surface flex flex-col gap-3" style={{ padding: 12, overflowY: 'auto' }}>
          {/* 6 Simple Action Tools */}
          <div>
            <div className="field-label">Werkzeuge (Einfach &amp; Schnell)</div>
            <div className="grid-2" style={{ gap: 6 }}>
              {(
                [
                  ['room', 'Raum ziehen', 'B', <SquareDashed size={14} key="rm" />],
                  ['wall', 'Wand & Tür', 'W', <Grid size={14} key="wl" />],
                  ['prop', 'Möbel & Licht', 'P', <Trees size={14} key="pr" />],
                  ['terrain', 'Boden malen', 'T', <Brush size={14} key="tr" />],
                  ['select', 'Auswählen', 'V', <MousePointer2 size={14} key="sl" />],
                  ['erase', 'Radierer', 'E', <Eraser size={14} key="er" />],
                ] as const
              ).map(([toolId, label, hotkey, icon]) => (
                <button
                  key={toolId}
                  id={`studio-tool-${toolId}`}
                  type="button"
                  className={`btn btn-xs ${
                    activeTool === toolId
                      ? toolId === 'erase'
                        ? 'btn-danger'
                        : 'btn-primary'
                      : ''
                  }`}
                  style={{ justifyContent: 'space-between', padding: '7px 9px' }}
                  onClick={() => selectTool(toolId)}
                >
                  <span className="flex items-center gap-1">
                    {icon} {label}
                  </span>
                  <kbd style={{ fontSize: 10 }}>{hotkey}</kbd>
                </button>
              ))}
            </div>
          </div>

          {/* TOOL-SPECIFIC SIMPLE OPTIONS */}
          {activeTool === 'room' && (
            <div
              style={{
                padding: 10,
                borderRadius: 8,
                background: 'var(--bg-surface-inset)',
                border: '1px solid var(--border-hover)',
              }}
              className="flex flex-col gap-2"
            >
              <div className="text-xs text-arcane" style={{ fontWeight: 600 }}>
                ✨ Ziehe einfach ein Rechteck in 2D oder 3D — Boden, Wände &amp; Tür entstehen automatisch!
              </div>
              <div>
                <label className="field-label">Raumboden</label>
                <select
                  className="select text-xs"
                  value={roomFloorTerrainId}
                  onChange={(e) => setRoomFloorTerrainId(e.target.value)}
                >
                  {terrainAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Außenwände</label>
                <select
                  className="select text-xs"
                  value={roomWallAssetId}
                  onChange={(e) => setRoomWallAssetId(e.target.value)}
                >
                  {wallAssets
                    .filter((w) => w.wallKind === 'wall')
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={roomAutoDoor}
                  onChange={(e) => setRoomAutoDoor(e.target.checked)}
                />
                Automatisch eine Eichentür einsetzen
              </label>
            </div>
          )}

          {activeTool === 'terrain' && (
            <div
              style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface-inset)' }}
              className="flex flex-col gap-2"
            >
              <label className="field-label" style={{ marginBottom: 0 }}>
                Grund-Untergrund der Karte
              </label>
              <select
                className="select text-xs"
                value={project.baseTerrainId}
                onChange={(e) => updateMapBuilder((p) => ({ ...p, baseTerrainId: e.target.value }))}
              >
                {terrainAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-between text-xs">
                <span>Pinsel:</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    className={`btn btn-xs ${brushShape === 'circle' ? 'btn-primary' : ''}`}
                    onClick={() => setBrushShape('circle')}
                  >
                    Kreis
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${brushShape === 'square' ? 'btn-primary' : ''}`}
                    onClick={() => setBrushShape('square')}
                  >
                    Quadrat
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span>Größe:</span>
                <input
                  type="range"
                  min={20}
                  max={120}
                  className="w-full"
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(parseInt(e.target.value, 10))}
                />
                <span className="font-mono">{brushRadius}</span>
              </div>
            </div>
          )}

          {(activeTool === 'wall' || activeTool === 'prop') && (
            <div
              className="flex items-center justify-between gap-2"
              style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-surface-inset)' }}
            >
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => setRotationDeg((d) => (d + 90) % 360)}
                title="Um 90° drehen (Taste R)"
              >
                <RotateCw size={12} /> {rotationDeg}° <kbd>R</kbd>
              </button>
              {activeTool === 'prop' && (
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-muted">Größe</span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.8}
                    step={0.1}
                    style={{ width: 72 }}
                    value={propScale}
                    onChange={(e) => setPropScale(parseFloat(e.target.value))}
                  />
                </div>
              )}
            </div>
          )}

          {/* VISUAL THUMBNAIL ASSET GRID */}
          {(activeTool === 'terrain' || activeTool === 'wall' || activeTool === 'prop') && (
            <div className="flex flex-col gap-2" style={{ flex: 1, minHeight: 160, overflowY: 'auto' }}>
              <div className="field-label" style={{ marginBottom: 0 }}>
                Visuelle Bibliothek ({paletteAssets.length})
              </div>
              <div className="grid-2" style={{ gap: 6 }}>
                {paletteAssets.map((asset) => {
                  const thumb = getAssetThumbnailUrl(asset.id);
                  const active = selectedAssetId === asset.id;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => setSelectedAssetId(asset.id)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 5,
                        padding: 7,
                        borderRadius: 8,
                        background: active ? 'var(--bg-active)' : 'var(--bg-surface-inset)',
                        border: `1.5px solid ${active ? 'var(--accent-brass)' : 'var(--border-subtle)'}`,
                        textAlign: 'center',
                        transition: 'all 140ms ease',
                      }}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={asset.name}
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 6,
                            border: '1px solid var(--border-subtle)',
                            objectFit: 'cover',
                          }}
                        />
                      )}
                      <span style={{ fontSize: 11, fontWeight: 600, lineHeight: 1.2 }}>
                        {asset.name.replace(/\s*\([^)]*\)/, '')}
                      </span>
                      {asset.defaultLightRadiusFt && (
                        <span className="badge badge-brass" style={{ fontSize: 9.5, padding: '1px 5px' }}>
                          {asset.defaultLightRadiusFt}ft Licht
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* BLENDER-STYLE SELECTED OBJECT INSPECTOR (Transform + Light + Duplicate + Delete) */}
          {selectedProp && (
            <div
              style={{
                padding: 10,
                borderRadius: 8,
                background: 'var(--bg-active)',
                border: '1px solid var(--accent-brass)',
              }}
              className="flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <strong className="text-xs text-brass">
                  Objekt: {ASSET_MAP.get(selectedProp.assetId)?.name ?? 'Prop'}
                </strong>
                <div className="flex gap-1">
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={duplicateSelectedProp}
                    title="Duplizieren"
                  >
                    <Copy size={11} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs btn-danger"
                    onClick={() => {
                      updateMapBuilder((p) => ({
                        ...p,
                        props: p.props.filter((pr) => pr.id !== selectedProp.id),
                      }));
                      setSelectedPropId(null);
                    }}
                    title="Löschen (Entf)"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span>Rotation: {selectedProp.rotationDeg}°</span>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() =>
                    updateSelectedProp({ rotationDeg: (selectedProp.rotationDeg + 45) % 360 })
                  }
                >
                  <RotateCw size={11} /> +45°
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span>Skalierung:</span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  className="w-full"
                  value={selectedProp.scale}
                  onChange={(e) => updateSelectedProp({ scale: parseFloat(e.target.value) })}
                />
                <span className="font-mono">{selectedProp.scale.toFixed(1)}×</span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1">
                  <Lightbulb size={12} className="text-brass" /> Licht (ft)
                </span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={5}
                  className="input font-mono text-xs"
                  style={{ width: 64, padding: '3px 6px' }}
                  value={selectedProp.castsLightFt ?? 0}
                  onChange={(e) =>
                    updateSelectedProp({ castsLightFt: Math.max(0, parseInt(e.target.value, 10) || 0) })
                  }
                />
              </div>
            </div>
          )}

          {/* Footer Grid Toggle & Status */}
          <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-divider)', paddingTop: 8 }}>
            <label className="flex items-center justify-between text-xs" style={{ cursor: 'pointer' }}>
              <span>2D-Raster anzeigen</span>
              <input
                type="checkbox"
                checked={showGrid}
                onChange={(e) => setShowGrid(e.target.checked)}
              />
            </label>
            {bakeStatus && (
              <div className="text-xs text-arcane" style={{ marginTop: 6 }}>
                {bakeStatus}
              </div>
            )}
          </div>
        </aside>

        {/* CENTER VIEWPORT: 2D ONLY | 3D BLENDER ONLY | LIVE SPLIT 2D + 3D */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: viewMode === 'split' ? '1fr 1.15fr' : '1fr',
            gap: 10,
            minHeight: 0,
            height: '100%',
          }}
        >
          {(viewMode === '2d' || viewMode === 'split') && (
            <MapBuilder2DCanvas
              project={project}
              activeTool={activeTool}
              selectedAssetId={selectedAssetId}
              roomFloorTerrainId={roomFloorTerrainId}
              roomWallAssetId={roomWallAssetId}
              roomAutoDoor={roomAutoDoor}
              brushShape={brushShape}
              brushRadius={brushRadius}
              rotationDeg={rotationDeg}
              propScale={propScale}
              showGrid={showGrid}
              selectedPropId={selectedPropId}
              onSelectProp={setSelectedPropId}
              onUpdateProject={updateMapBuilder}
            />
          )}

          {(viewMode === '3d' || viewMode === 'split') && (
            <MapBuilder3DViewport
              project={project}
              tokens={tokens}
              activeTool={activeTool}
              selectedAssetId={selectedAssetId}
              roomFloorTerrainId={roomFloorTerrainId}
              roomWallAssetId={roomWallAssetId}
              roomAutoDoor={roomAutoDoor}
              brushShape={brushShape}
              brushRadius={brushRadius}
              rotationDeg={rotationDeg}
              propScale={propScale}
              selectedPropId={selectedPropId}
              onSelectProp={setSelectedPropId}
              onUpdateProject={updateMapBuilder}
            />
          )}
        </div>
      </div>
    </div>
  );
};
