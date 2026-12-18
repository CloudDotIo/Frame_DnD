import React, { useEffect, useRef, useState } from 'react';
import { ASSET_MAP } from '../../data/assetManifest';
import { drawPropAsset, drawStructureTile, renderMapBuilderLayers } from '../../engine/mapBaker';
import {
  applyRoomRectangleToProject,
  eraseAtPosition,
  placeStructureTileAt,
} from '../../engine/mapBuilderTools';
import type { MapBuilderProject } from '../../types/dnd';
import type { StudioTool } from './MapBuilder3DViewport';

interface MapBuilder2DCanvasProps {
  project: MapBuilderProject;
  activeTool: StudioTool;
  selectedAssetId: string;
  roomFloorTerrainId: string;
  roomWallAssetId: string;
  roomAutoDoor: boolean;
  brushShape: 'circle' | 'square';
  brushRadius: number;
  rotationDeg: number;
  propScale: number;
  showGrid: boolean;
  selectedPropId: string | null;
  onSelectProp: (id: string | null) => void;
  onUpdateProject: (updater: (p: MapBuilderProject) => MapBuilderProject) => void;
}

export const MapBuilder2DCanvas: React.FC<MapBuilder2DCanvasProps> = ({
  project,
  activeTool,
  selectedAssetId,
  roomFloorTerrainId,
  roomWallAssetId,
  roomAutoDoor,
  brushShape,
  brushRadius,
  rotationDeg,
  propScale,
  showGrid,
  selectedPropId,
  onSelectProp,
  onUpdateProject,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPointerDownRef = useRef(false);
  const pointerButtonRef = useRef<number>(0);
  const terrainDraftRef = useRef<Array<{ x: number; y: number }>>([]);
  const roomStartRef = useRef<{ col: number; row: number } | null>(null);
  const dragPropRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const hoverPtRef = useRef<{ x: number; y: number } | null>(null);
  const lastWallCellRef = useRef<string | null>(null);

  const [zoom, setZoom] = useState(1);

  const worldW = project.cols * project.gridSizePx;
  const worldH = project.rows * project.gridSizePx;

  const drawScene = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== worldW || canvas.height !== worldH) {
      canvas.width = worldW;
      canvas.height = worldH;
    }
    const ctx = canvas.getContext('2d')!;

    // Build live preview project if terrain stroke or prop drag is in progress
    let renderProj = project;
    if (terrainDraftRef.current.length > 0 && activeTool === 'terrain') {
      renderProj = {
        ...renderProj,
        terrainStrokes: [
          ...renderProj.terrainStrokes,
          {
            id: '__draft__',
            terrainId: selectedAssetId,
            brushShape,
            radiusPx: brushRadius,
            points: terrainDraftRef.current,
          },
        ],
      };
    }
    if (dragPropRef.current) {
      const dp = dragPropRef.current;
      renderProj = {
        ...renderProj,
        props: renderProj.props.map((pr) => (pr.id === dp.id ? { ...pr, x: dp.x, y: dp.y } : pr)),
      };
    }

    renderMapBuilderLayers(ctx, renderProj, showGrid);

    const gs = project.gridSizePx;

    // Highlight selected prop with crisp brass handle frame
    if (selectedPropId) {
      const sel = renderProj.props.find((p) => p.id === selectedPropId);
      if (sel) {
        const asset = ASSET_MAP.get(sel.assetId);
        const bw = (asset?.gridSize.w ?? 1) * gs * sel.scale;
        const bh = (asset?.gridSize.h ?? 1) * gs * sel.scale;
        ctx.save();
        ctx.translate(sel.x, sel.y);
        ctx.rotate((sel.rotationDeg * Math.PI) / 180);
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 4]);
        ctx.strokeRect(-bw / 2 - 4, -bh / 2 - 4, bw + 8, bh + 8);
        ctx.restore();
      }
    }

    const hover = hoverPtRef.current;
    if (!hover) return;

    // Room Drag Live Preview Overlay with Dimensions in Feet!
    if (activeTool === 'room' && roomStartRef.current) {
      const endCol = Math.max(0, Math.min(project.cols - 1, Math.floor(hover.x / gs)));
      const endRow = Math.max(0, Math.min(project.rows - 1, Math.floor(hover.y / gs)));
      const minC = Math.min(roomStartRef.current.col, endCol);
      const maxC = Math.max(roomStartRef.current.col, endCol);
      const minR = Math.min(roomStartRef.current.row, endRow);
      const maxR = Math.max(roomStartRef.current.row, endRow);
      const wCells = maxC - minC + 1;
      const hCells = maxR - minR + 1;
      const valid = wCells >= 3 && hCells >= 3;

      ctx.save();
      ctx.fillStyle = valid ? 'rgba(45, 212, 191, 0.22)' : 'rgba(225, 29, 72, 0.22)';
      ctx.strokeStyle = valid ? '#2dd4bf' : '#e11d48';
      ctx.lineWidth = 3;
      ctx.fillRect(minC * gs, minR * gs, wCells * gs, hCells * gs);
      ctx.strokeRect(minC * gs, minR * gs, wCells * gs, hCells * gs);

      // Door indicator preview on south wall center
      if (valid && roomAutoDoor) {
        const doorCol = Math.floor((minC + maxC) / 2);
        ctx.fillStyle = '#d4af37';
        ctx.fillRect(doorCol * gs + 10, maxR * gs + gs / 2 - 6, gs - 20, 12);
      }

      // Dimension badge
      const cx = ((minC + maxC + 1) / 2) * gs;
      const cy = ((minR + maxR + 1) / 2) * gs;
      ctx.fillStyle = 'rgba(14, 16, 21, 0.9)';
      ctx.beginPath();
      ctx.roundRect(cx - 58, cy - 16, 116, 32, 6);
      ctx.fill();
      ctx.fillStyle = valid ? '#2dd4bf' : '#fb7185';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(valid ? `${wCells * 5}×${hCells * 5} ft` : 'Min. 3×3', cx, cy);
      ctx.restore();
      return;
    }

    // Live Ghost Preview under cursor for Wall / Prop / Terrain / Eraser
    ctx.save();
    if (activeTool === 'wall') {
      const col = Math.floor(hover.x / gs);
      const row = Math.floor(hover.y / gs);
      const asset = ASSET_MAP.get(selectedAssetId);
      if (asset && col >= 0 && col < project.cols && row >= 0 && row < project.rows) {
        ctx.globalAlpha = 0.62;
        drawStructureTile(ctx, asset, col * gs, row * gs, gs, rotationDeg);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 2;
        ctx.strokeRect(col * gs, row * gs, gs, gs);
      }
    } else if (activeTool === 'prop') {
      const asset = ASSET_MAP.get(selectedAssetId);
      if (asset) {
        const sx = Math.round(hover.x / (gs / 2)) * (gs / 2);
        const sy = Math.round(hover.y / (gs / 2)) * (gs / 2);
        ctx.globalAlpha = 0.68;
        drawPropAsset(ctx, asset, sx, sy, gs, rotationDeg, propScale);
      }
    } else if (activeTool === 'terrain') {
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (brushShape === 'square') {
        ctx.rect(hover.x - brushRadius, hover.y - brushRadius, brushRadius * 2, brushRadius * 2);
      } else {
        ctx.arc(hover.x, hover.y, brushRadius, 0, Math.PI * 2);
      }
      ctx.stroke();
    } else if (activeTool === 'erase') {
      const col = Math.floor(hover.x / gs);
      const row = Math.floor(hover.y / gs);
      ctx.strokeStyle = '#e11d48';
      ctx.fillStyle = 'rgba(225, 29, 72, 0.22)';
      ctx.lineWidth = 2.5;
      ctx.fillRect(col * gs, row * gs, gs, gs);
      ctx.strokeRect(col * gs, row * gs, gs, gs);
    } else if (activeTool === 'room') {
      const col = Math.floor(hover.x / gs);
      const row = Math.floor(hover.y / gs);
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.strokeRect(col * gs, row * gs, gs, gs);
    }
    ctx.restore();
  };

  useEffect(() => {
    drawScene();
  });

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * worldW,
      y: ((e.clientY - rect.top) / rect.height) * worldH,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    hoverPtRef.current = pt;
    isPointerDownRef.current = true;
    pointerButtonRef.current = e.button;
    const gs = project.gridSizePx;

    // Right-click quick erase from ANY tool!
    if (e.button === 2 || activeTool === 'erase') {
      onUpdateProject((p) => eraseAtPosition(p, pt.x, pt.y));
      return;
    }

    if (activeTool === 'select') {
      // Pick topmost prop under pointer
      const sorted = [...project.props].sort((a, b) => b.zIndex - a.zIndex);
      const hit = sorted.find((pr) => {
        const asset = ASSET_MAP.get(pr.assetId);
        const rad = Math.max(asset?.gridSize.w ?? 1, asset?.gridSize.h ?? 1) * gs * 0.45 * pr.scale;
        return Math.hypot(pt.x - pr.x, pt.y - pr.y) <= Math.max(28, rad);
      });
      if (hit) {
        onSelectProp(hit.id);
        dragPropRef.current = { id: hit.id, x: hit.x, y: hit.y };
      } else {
        onSelectProp(null);
      }
      drawScene();
      return;
    }

    if (activeTool === 'room') {
      roomStartRef.current = {
        col: Math.max(0, Math.min(project.cols - 1, Math.floor(pt.x / gs))),
        row: Math.max(0, Math.min(project.rows - 1, Math.floor(pt.y / gs))),
      };
      drawScene();
      return;
    }

    if (activeTool === 'terrain') {
      terrainDraftRef.current = [pt];
      drawScene();
      return;
    }

    if (activeTool === 'wall') {
      const col = Math.floor(pt.x / gs);
      const row = Math.floor(pt.y / gs);
      lastWallCellRef.current = `${col},${row}`;
      onUpdateProject((p) => placeStructureTileAt(p, col, row, selectedAssetId, rotationDeg));
      return;
    }

    if (activeTool === 'prop') {
      const asset = ASSET_MAP.get(selectedAssetId);
      const sx = e.altKey ? pt.x : Math.round(pt.x / (gs / 2)) * (gs / 2);
      const sy = e.altKey ? pt.y : Math.round(pt.y / (gs / 2)) * (gs / 2);
      const newId = `pr_${Date.now()}`;
      onUpdateProject((p) => ({
        ...p,
        props: [
          ...p.props,
          {
            id: newId,
            assetId: selectedAssetId,
            x: sx,
            y: sy,
            rotationDeg,
            scale: propScale,
            zIndex: asset?.patternType === 'prop_rug' ? 1 : 3,
            castsLightFt: asset?.defaultLightRadiusFt,
          },
        ],
      }));
      onSelectProp(newId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    hoverPtRef.current = pt;
    const gs = project.gridSizePx;

    if (isPointerDownRef.current) {
      if (pointerButtonRef.current === 2 || activeTool === 'erase') {
        onUpdateProject((p) => eraseAtPosition(p, pt.x, pt.y));
        return;
      }
      if (activeTool === 'terrain') {
        terrainDraftRef.current.push(pt);
      } else if (activeTool === 'wall') {
        const col = Math.floor(pt.x / gs);
        const row = Math.floor(pt.y / gs);
        const key = `${col},${row}`;
        if (lastWallCellRef.current !== key) {
          lastWallCellRef.current = key;
          onUpdateProject((p) => placeStructureTileAt(p, col, row, selectedAssetId, rotationDeg));
        }
      } else if (dragPropRef.current) {
        dragPropRef.current = { ...dragPropRef.current, x: pt.x, y: pt.y };
      }
    }

    drawScene();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    const gs = project.gridSizePx;

    if (activeTool === 'room' && roomStartRef.current) {
      const start = roomStartRef.current;
      const endCol = Math.max(0, Math.min(project.cols - 1, Math.floor(pt.x / gs)));
      const endRow = Math.max(0, Math.min(project.rows - 1, Math.floor(pt.y / gs)));
      onUpdateProject((p) =>
        applyRoomRectangleToProject(p, start.col, start.row, endCol, endRow, {
          floorTerrainId: roomFloorTerrainId,
          wallAssetId: roomWallAssetId,
          autoDoor: roomAutoDoor,
        })
      );
      roomStartRef.current = null;
    }

    if (activeTool === 'terrain' && terrainDraftRef.current.length > 0) {
      const pts = [...terrainDraftRef.current];
      terrainDraftRef.current = [];
      onUpdateProject((p) => ({
        ...p,
        terrainStrokes: [
          ...p.terrainStrokes,
          {
            id: `ts_${Date.now()}`,
            terrainId: selectedAssetId,
            brushShape,
            radiusPx: brushRadius,
            points: pts,
          },
        ],
      }));
    }

    if (dragPropRef.current) {
      const dp = dragPropRef.current;
      dragPropRef.current = null;
      const finalX = e.altKey ? dp.x : Math.round(dp.x / (gs / 2)) * (gs / 2);
      const finalY = e.altKey ? dp.y : Math.round(dp.y / (gs / 2)) * (gs / 2);
      onUpdateProject((p) => ({
        ...p,
        props: p.props.map((pr) => (pr.id === dp.id ? { ...pr, x: finalX, y: finalY } : pr)),
      }));
    }

    isPointerDownRef.current = false;
    lastWallCellRef.current = null;
    drawScene();
  };

  return (
    <div
      className="canvas-viewport"
      style={{ display: 'grid', placeItems: 'center', padding: 12, overflow: 'auto', position: 'relative' }}
      onWheel={(e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          setZoom((z) => Math.max(0.6, Math.min(2, z + (e.deltaY < 0 ? 0.1 : -0.1))));
        }
      }}
    >
      <canvas
        ref={canvasRef}
        id="map-builder-canvas"
        style={{
          width: `${Math.round(zoom * 100)}%`,
          maxWidth: zoom <= 1 ? '100%' : 'none',
          maxHeight: zoom <= 1 ? '100%' : 'none',
          aspectRatio: `${worldW} / ${worldH}`,
          borderRadius: 8,
          border: '1px solid var(--border-hover)',
          cursor:
            activeTool === 'erase'
              ? 'not-allowed'
              : activeTool === 'select'
                ? 'pointer'
                : 'crosshair',
          boxShadow: '0 20px 50px rgba(0,0,0,0.65)',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          hoverPtRef.current = null;
          drawScene();
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Compact 2D HUD Hint & Zoom Controls */}
      <div
        className="text-xs"
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          padding: '4px 9px',
          borderRadius: 6,
          background: 'rgba(14, 16, 21, 0.84)',
          border: '1px solid var(--border-subtle)',
          color: 'var(--text-secondary)',
          pointerEvents: 'none',
        }}
      >
        2D-Grundriss · Rechtsklick = Schnell-Radieren · <kbd>R</kbd> Drehen
      </div>

      <div
        style={{
          position: 'absolute',
          top: 10,
          right: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: 4,
          borderRadius: 8,
          background: 'rgba(14, 16, 21, 0.85)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))}>
          −
        </button>
        <span className="font-mono text-xs" style={{ minWidth: 38, textAlign: 'center' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => setZoom((z) => Math.min(2, z + 0.15))}>
          +
        </button>
      </div>
    </div>
  );
};
