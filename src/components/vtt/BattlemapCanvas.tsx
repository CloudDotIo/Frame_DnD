import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  DoorOpen,
  Eraser,
  Eye,
  EyeOff,
  Flame,
  Hand,
  Lightbulb,
  Maximize2,
  MousePointer2,
  Pencil,
  Plus,
  Radio,
  Ruler,
  Shapes,
  Trash2,
  Upload,
} from 'lucide-react';
import { computeVisibilityPolygon } from '../../engine/lightingEngine';
import { compressUploadedMapToWebP, renderMapBuilderLayers } from '../../engine/mapBaker';
import { calculateGridDistanceFt } from '../../engine/rulesEngine';
import { useCodexStore } from '../../store/useCodexStore';
import type { MapToken, SpellTemplate } from '../../types/dnd';

type VttTool = 'select' | 'pan' | 'ruler' | 'template' | 'draw' | 'ping' | 'fog_reveal' | 'fog_hide' | 'wall';

interface PingEffect {
  x: number;
  y: number;
  createdAt: number;
}

export const BattlemapCanvas: React.FC = () => {
  const role = useCodexStore((s) => s.role);
  const vttMap = useCodexStore((s) => s.vttMap);
  const mapBuilder = useCodexStore((s) => s.mapBuilder);
  const characters = useCodexStore((s) => s.characters);
  const combatants = useCodexStore((s) => s.combatants);
  const monsters = useCodexStore((s) => s.monsters);
  const updateVttMap = useCodexStore((s) => s.updateVttMap);
  const moveToken = useCodexStore((s) => s.moveToken);
  const addTokenToMap = useCodexStore((s) => s.addTokenToMap);
  const removeTokenFromMap = useCodexStore((s) => s.removeTokenFromMap);
  const toggleDoorWall = useCodexStore((s) => s.toggleDoorWall);
  const addWall = useCodexStore((s) => s.addWall);
  const addSpellTemplate = useCodexStore((s) => s.addSpellTemplate);
  const clearSpellTemplates = useCodexStore((s) => s.clearSpellTemplates);
  const applyCharacterHpDelta = useCodexStore((s) => s.applyCharacterHpDelta);
  const applyCombatantHpDelta = useCodexStore((s) => s.applyCombatantHpDelta);
  const applyAoEDamage = useCodexStore((s) => s.applyAoEDamage);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const proceduralCacheRef = useRef<HTMLCanvasElement | null>(null);
  const fogCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Camera & Drag-Decoupling refs (Blueprint 4.2.2 — zero Zustand updates during drag!)
  const cameraRef = useRef({ x: 30, y: 20, zoom: 0.72 });
  const dragTokenRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const panStartRef = useRef<{ sx: number; sy: number; cx: number; cy: number } | null>(null);
  const rulerRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const wallDraftRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const strokeDraftRef = useRef<Array<{ x: number; y: number }> | null>(null);
  const pingsRef = useRef<PingEffect[]>([]);

  const [tool, setTool] = useState<VttTool>('select');
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(vttMap.tokens[0]?.id ?? null);
  const [templateShape, setTemplateShape] = useState<SpellTemplate['shape']>('circle');
  const [templateSizeFt, setTemplateSizeFt] = useState<number>(20);
  const [drawLayer, setDrawLayer] = useState<'map' | 'gm'>('map');
  const [wallKind, setWallKind] = useState<'wall' | 'door' | 'window'>('wall');
  const [uploadNotice, setUploadNotice] = useState('');
  const [tokenHpInput, setTokenHpInput] = useState('');
  const [zoomPct, setZoomPct] = useState(72);

  // Build / refresh baked or procedural map background image
  useEffect(() => {
    if (vttMap.backgroundDataUrl) {
      const img = new Image();
      img.onload = () => {
        bgImageRef.current = img;
      };
      img.src = vttMap.backgroundDataUrl;
    } else {
      bgImageRef.current = null;
      const off = document.createElement('canvas');
      off.width = mapBuilder.cols * mapBuilder.gridSizePx;
      off.height = mapBuilder.rows * mapBuilder.gridSizePx;
      const octx = off.getContext('2d')!;
      renderMapBuilderLayers(octx, mapBuilder, false);
      proceduralCacheRef.current = off;
    }
  }, [vttMap.backgroundDataUrl, mapBuilder]);

  const worldW = vttMap.cols * vttMap.gridSizePx;
  const worldH = vttMap.rows * vttMap.gridSizePx;

  const resolveTokenHp = useMemo(() => {
    return (tok: MapToken): { hp: number; maxHp: number; tempHp: number; ac: number } | null => {
      if (tok.entityType === 'character') {
        const ch = characters.find((c) => c.id === tok.entityId);
        if (ch) return { hp: ch.hp.current, maxHp: ch.hp.max, tempHp: ch.hp.temp, ac: 0 };
      }
      const cb = combatants.find(
        (c) => (tok.combatantId && c.id === tok.combatantId) || (c.entityId === tok.entityId && c.name === tok.label)
      );
      if (cb) return { hp: cb.hp, maxHp: cb.maxHp, tempHp: cb.tempHp, ac: cb.ac };
      const mon = monsters.find((m) => m.id === tok.entityId);
      if (mon) return { hp: mon.maxHp, maxHp: mon.maxHp, tempHp: 0, ac: mon.ac };
      return null;
    };
  }, [characters, combatants, monsters]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      x: (sx - cam.x) / cam.zoom,
      y: (sy - cam.y) / cam.zoom,
    };
  };

  // Main 60 FPS Render Loop
  useEffect(() => {
    let rafId = 0;

    const render = (timeMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#07090d';
      ctx.fillRect(0, 0, rect.width, rect.height);

      const cam = cameraRef.current;
      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      // 1. MAP LAYER (Baked WebP or Live Procedural Preview)
      if (bgImageRef.current) {
        ctx.drawImage(bgImageRef.current, 0, 0, worldW, worldH);
      } else if (proceduralCacheRef.current) {
        ctx.drawImage(proceduralCacheRef.current, 0, 0, worldW, worldH);
      } else {
        ctx.fillStyle = '#181c26';
        ctx.fillRect(0, 0, worldW, worldH);
      }

      // 2. GRID OVERLAY (Square / Hex / Gridless)
      const gs = vttMap.gridSizePx;
      if (vttMap.gridType === 'square') {
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.16)';
        ctx.lineWidth = 1 / cam.zoom;
        for (let x = 0; x <= worldW; x += gs) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, worldH);
          ctx.stroke();
        }
        for (let y = 0; y <= worldH; y += gs) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(worldW, y);
          ctx.stroke();
        }
      } else if (vttMap.gridType === 'hex') {
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.2)';
        ctx.lineWidth = 1 / cam.zoom;
        const r = gs * 0.58;
        const dx = r * 1.5;
        const dy = r * Math.sqrt(3);
        for (let col = 0; col * dx < worldW + r; col++) {
          for (let row = 0; row * dy < worldH + r; row++) {
            const cx = col * dx;
            const cy = row * dy + (col % 2 === 1 ? dy / 2 : 0);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const a = (Math.PI / 3) * i;
              const px = cx + r * Math.cos(a);
              const py = cy + r * Math.sin(a);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
          }
        }
      }

      // 3. SPELL AoE TEMPLATES (Circle, Cone, Line, Cube)
      for (const tpl of vttMap.templates) {
        const radiusPx = (tpl.sizeFt / vttMap.feetPerCell) * gs;
        ctx.save();
        ctx.translate(tpl.x, tpl.y);
        ctx.rotate(tpl.angleRad);
        ctx.fillStyle = tpl.color;
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = tpl.color;
        ctx.lineWidth = 2.5;

        ctx.beginPath();
        if (tpl.shape === 'circle') {
          ctx.arc(0, 0, radiusPx, 0, Math.PI * 2);
        } else if (tpl.shape === 'cone') {
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, radiusPx, -Math.PI / 6, Math.PI / 6);
          ctx.closePath();
        } else if (tpl.shape === 'line') {
          ctx.rect(0, -gs * 0.45, radiusPx, gs * 0.9);
        } else if (tpl.shape === 'cube') {
          ctx.rect(-radiusPx / 2, -radiusPx / 2, radiusPx, radiusPx);
        }
        ctx.fill();
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        ctx.restore();
      }

      // 4. FREEHAND DRAWINGS (Map Layer + GM-Overlay Layer hidden from players!)
      for (const stroke of vttMap.drawings) {
        if (stroke.layer === 'gm' && role === 'player') continue;
        if (stroke.points.length < 2) continue;
        ctx.save();
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (stroke.layer === 'gm') ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (strokeDraftRef.current && strokeDraftRef.current.length > 1) {
        ctx.save();
        ctx.strokeStyle = drawLayer === 'gm' ? '#e11d48' : '#2dd4bf';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(strokeDraftRef.current[0].x, strokeDraftRef.current[0].y);
        strokeDraftRef.current.forEach((pt) => ctx.lineTo(pt.x, pt.y));
        ctx.stroke();
        ctx.restore();
      }

      // 5. AMBIENT WARM LIGHT GLOWS (Flickering Torches & Arcane Altars)
      const flickerPulse = 1 + Math.sin(timeMs * 0.008) * 0.045;
      for (const light of vttMap.lightSources) {
        const pxRadius = (light.dimRadiusFt / vttMap.feetPerCell) * gs * (light.flicker ? flickerPulse : 1);
        const grad = ctx.createRadialGradient(light.x, light.y, 4, light.x, light.y, pxRadius);
        grad.addColorStop(0, `${light.color}55`);
        grad.addColorStop(0.5, `${light.color}1f`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(light.x, light.y, pxRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. TOKEN LAYER (Drag-decoupled live position + Live HP Bar + Status Badges + Light Auras!)
      for (const tok of vttMap.tokens) {
        if (tok.hiddenFromPlayers && role === 'player') continue;
        const pos = dragTokenRef.current?.id === tok.id ? dragTokenRef.current : tok;
        const radius = (tok.sizeCells * gs) * 0.42;

        // Optional Token Light Aura
        if (tok.lightRadiusFt > 0) {
          const lightPx = (tok.lightRadiusFt / vttMap.feetPerCell) * gs;
          const aura = ctx.createRadialGradient(pos.x, pos.y, radius, pos.x, pos.y, lightPx);
          aura.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
          aura.addColorStop(1, 'rgba(212, 175, 55, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, lightPx, 0, Math.PI * 2);
          ctx.fill();
        }

        // Drop shadow + brass rim
        ctx.save();
        if (tok.hiddenFromPlayers) ctx.globalAlpha = 0.55;
        ctx.shadowColor = 'rgba(0,0,0,0.68)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = tok.color;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowColor = 'transparent';

        ctx.strokeStyle = tok.id === selectedTokenId ? '#2dd4bf' : '#d4af37';
        ctx.lineWidth = tok.id === selectedTokenId ? 4 : 2.5;
        ctx.stroke();

        // Emblem initials
        ctx.fillStyle = '#f3efe6';
        ctx.font = `700 ${Math.max(14, Math.round(radius * 0.72))}px Cinzel, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tok.icon, pos.x, pos.y + 1);

        // Live Synced HP Bar above token!
        const hpInfo = resolveTokenHp(tok);
        if (hpInfo && (role === 'dm' || tok.entityType === 'character')) {
          const barW = radius * 2.1;
          const barH = 6;
          const bx = pos.x - barW / 2;
          const by = pos.y - radius - 12;
          const ratio = Math.max(0, Math.min(1, hpInfo.hp / Math.max(1, hpInfo.maxHp)));
          ctx.fillStyle = 'rgba(10,12,18,0.88)';
          ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
          ctx.fillStyle = ratio > 0.5 ? '#10b981' : ratio > 0.25 ? '#f59e0b' : '#e11d48';
          ctx.fillRect(bx, by, barW * ratio, barH);
        }

        // Token nameplate
        ctx.fillStyle = 'rgba(10, 12, 18, 0.78)';
        ctx.fillRect(pos.x - 36, pos.y + radius + 3, 72, 16);
        ctx.fillStyle = '#f3efe6';
        ctx.font = '600 10.5px Inter, sans-serif';
        ctx.fillText(tok.label.slice(0, 13), pos.x, pos.y + radius + 11);
        ctx.restore();
      }

      // 7. FOG OF WAR & QUADTREE DYNAMIC LIGHTING (C.2.1 & C.2.2)
      if (vttMap.fogMode !== 'off') {
        if (!fogCanvasRef.current) {
          fogCanvasRef.current = document.createElement('canvas');
        }
        const fCanvas = fogCanvasRef.current;
        if (fCanvas.width !== worldW || fCanvas.height !== worldH) {
          fCanvas.width = worldW;
          fCanvas.height = worldH;
        }
        const fctx = fCanvas.getContext('2d')!;
        fctx.clearRect(0, 0, worldW, worldH);
        fctx.globalCompositeOperation = 'source-over';
        // Player gets true opaque shadow; DM sees semi-transparent tactical shroud!
        fctx.fillStyle = role === 'player' ? 'rgba(6, 8, 12, 0.94)' : 'rgba(6, 8, 12, 0.54)';
        fctx.fillRect(0, 0, worldW, worldH);

        if (vttMap.fogMode === 'simple') {
          for (const act of vttMap.fogActions) {
            fctx.globalCompositeOperation = act.mode === 'reveal' ? 'destination-out' : 'source-over';
            fctx.fillStyle = role === 'player' ? 'rgba(6, 8, 12, 0.94)' : 'rgba(6, 8, 12, 0.54)';
            fctx.beginPath();
            fctx.arc(act.x, act.y, act.radius, 0, Math.PI * 2);
            fctx.fill();
          }
        } else if (vttMap.fogMode === 'dynamic') {
          // Punch out Quadtree-accelerated Raycast Visibility Polygons for Player Tokens & Lit Torches!
          const visionSources = vttMap.tokens
            .filter((t) => t.entityType === 'character')
            .map((t) => {
              const p = dragTokenRef.current?.id === t.id ? dragTokenRef.current : t;
              return {
                x: p.x,
                y: p.y,
                brightPx: ((t.lightRadiusFt > 0 ? t.lightRadiusFt * 1.6 : t.visionRadiusFt * 0.55) / vttMap.feetPerCell) * gs,
                darkvisionPx: (Math.max(t.visionRadiusFt, t.darkvisionFt) / vttMap.feetPerCell) * gs,
                hasDarkvision: t.darkvisionFt > 0,
              };
            });

          for (const src of visionSources) {
            const poly = computeVisibilityPolygon(
              { x: src.x, y: src.y },
              src.darkvisionPx,
              vttMap.walls,
              worldW,
              worldH
            );
            if (poly.length < 3) continue;

            fctx.save();
            fctx.beginPath();
            fctx.moveTo(poly[0].x, poly[0].y);
            for (let i = 1; i < poly.length; i++) {
              fctx.lineTo(poly[i].x, poly[i].y);
            }
            fctx.closePath();
            fctx.clip();

            // Clear darkness inside visibility polygon with soft radial falloff (Darkvision tint at outer edge)
            fctx.globalCompositeOperation = 'destination-out';
            const rad = fctx.createRadialGradient(src.x, src.y, src.brightPx * 0.4, src.x, src.y, src.darkvisionPx);
            rad.addColorStop(0, 'rgba(0,0,0,1)');
            rad.addColorStop(0.65, src.hasDarkvision ? 'rgba(0,0,0,0.82)' : 'rgba(0,0,0,0.72)');
            rad.addColorStop(1, 'rgba(0,0,0,0)');
            fctx.fillStyle = rad;
            fctx.fillRect(src.x - src.darkvisionPx, src.y - src.darkvisionPx, src.darkvisionPx * 2, src.darkvisionPx * 2);
            fctx.restore();
          }
        }

        ctx.drawImage(fCanvas, 0, 0);
      }

      // 8. INTERACTIVE DOORS & WALL OVERLAY (Clickable Doors for DM & Players, Wall Lines for DM)
      for (const w of vttMap.walls) {
        if (w.kind === 'door') {
          ctx.save();
          ctx.strokeStyle = w.isOpen ? '#10b981' : '#d4af37';
          ctx.lineWidth = 6;
          if (w.isOpen) ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();

          // Door handle badge
          const mx = (w.x1 + w.x2) / 2;
          const my = (w.y1 + w.y2) / 2;
          ctx.setLineDash([]);
          ctx.fillStyle = w.isOpen ? '#10b981' : '#d4af37';
          ctx.beginPath();
          ctx.arc(mx, my, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0e1015';
          ctx.font = '700 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(w.isOpen ? 'O' : 'T', mx, my + 0.5);
          ctx.restore();
        } else if (role === 'dm' && tool === 'wall') {
          ctx.save();
          ctx.strokeStyle = w.kind === 'window' ? '#38bdf8' : '#e11d48';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (wallDraftRef.current) {
        ctx.save();
        ctx.strokeStyle = wallKind === 'door' ? '#d4af37' : wallKind === 'window' ? '#38bdf8' : '#e11d48';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(wallDraftRef.current.x1, wallDraftRef.current.y1);
        ctx.lineTo(wallDraftRef.current.x2, wallDraftRef.current.y2);
        ctx.stroke();
        ctx.restore();
      }

      // 9. TACTICAL RULER (Supports 5e Standard & 5-10-5 Alternating Diagonals!)
      if (rulerRef.current) {
        const r = rulerRef.current;
        const dxCells = Math.abs(r.x2 - r.x1) / gs;
        const dyCells = Math.abs(r.y2 - r.y1) / gs;
        const distFt = calculateGridDistanceFt(dxCells, dyCells, vttMap.feetPerCell, vttMap.diagonalRule);

        ctx.save();
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();
        ctx.setLineDash([]);

        const mx = (r.x1 + r.x2) / 2;
        const my = (r.y1 + r.y2) / 2;
        ctx.fillStyle = '#0e1015';
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(mx - 44, my - 15, 88, 28, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2dd4bf';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${distFt} ft`, mx, my - 1);
        ctx.restore();
      }

      // 10. ANIMATED PING RIPPLES
      pingsRef.current = pingsRef.current.filter((p) => timeMs - p.createdAt < 1400);
      for (const ping of pingsRef.current) {
        const age = (timeMs - ping.createdAt) / 1400;
        const rad = 10 + age * 85;
        ctx.save();
        ctx.strokeStyle = `rgba(212, 175, 55, ${1 - age})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(ping.x, ping.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [vttMap, role, selectedTokenId, tool, wallKind, drawLayer, resolveTokenHp, worldW, worldH]);

  // Pointer Handlers (Decoupled Drag!)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = screenToWorld(e.clientX, e.clientY);

    if (tool === 'pan' || e.button === 1 || e.button === 2) {
      panStartRef.current = {
        sx: e.clientX,
        sy: e.clientY,
        cx: cameraRef.current.x,
        cy: cameraRef.current.y,
      };
      return;
    }

    if (tool === 'ping') {
      pingsRef.current.push({ x: pt.x, y: pt.y, createdAt: performance.now() });
      return;
    }

    if (tool === 'ruler') {
      rulerRef.current = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
      return;
    }

    if (tool === 'template') {
      const gs = vttMap.gridSizePx;
      const sx = e.altKey ? pt.x : Math.round(pt.x / (gs / 2)) * (gs / 2);
      const sy = e.altKey ? pt.y : Math.round(pt.y / (gs / 2)) * (gs / 2);
      addSpellTemplate({
        shape: templateShape,
        x: sx,
        y: sy,
        angleRad: 0,
        sizeFt: templateSizeFt,
        color: templateShape === 'circle' ? '#f97316' : templateShape === 'cone' ? '#38bdf8' : '#2dd4bf',
        label: `${templateShape.toUpperCase()} ${templateSizeFt}ft`,
      });
      return;
    }

    if (tool === 'draw') {
      strokeDraftRef.current = [pt];
      return;
    }

    if (tool === 'fog_reveal' || tool === 'fog_hide') {
      updateVttMap((m) => ({
        ...m,
        fogMode: 'simple',
        fogActions: [
          ...m.fogActions,
          { id: `fog_${Date.now()}`, x: pt.x, y: pt.y, radius: m.gridSizePx * 1.4, mode: tool === 'fog_reveal' ? 'reveal' : 'hide' },
        ],
      }));
      return;
    }

    if (tool === 'wall' && role === 'dm') {
      const gs = vttMap.gridSizePx;
      const sx = Math.round(pt.x / (gs / 2)) * (gs / 2);
      const sy = Math.round(pt.y / (gs / 2)) * (gs / 2);
      wallDraftRef.current = { x1: sx, y1: sy, x2: sx, y2: sy };
      return;
    }

    // SELECT / MOVE: First check clickable Door handles!
    const clickedDoor = vttMap.walls.find((w) => {
      if (w.kind !== 'door') return false;
      const mx = (w.x1 + w.x2) / 2;
      const my = (w.y1 + w.y2) / 2;
      return Math.hypot(pt.x - mx, pt.y - my) <= 18;
    });
    if (clickedDoor) {
      toggleDoorWall(clickedDoor.id);
      return;
    }

    // Check Token hit (topmost first)
    for (let i = vttMap.tokens.length - 1; i >= 0; i--) {
      const tok = vttMap.tokens[i];
      if (tok.hiddenFromPlayers && role === 'player') continue;
      const rad = tok.sizeCells * vttMap.gridSizePx * 0.46;
      if (Math.hypot(pt.x - tok.x, pt.y - tok.y) <= rad) {
        setSelectedTokenId(tok.id);
        dragTokenRef.current = { id: tok.id, x: tok.x, y: tok.y };
        return;
      }
    }

    // Otherwise drag to pan smoothly
    panStartRef.current = {
      sx: e.clientX,
      sy: e.clientY,
      cx: cameraRef.current.x,
      cy: cameraRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = screenToWorld(e.clientX, e.clientY);

    if (panStartRef.current) {
      cameraRef.current.x = panStartRef.current.cx + (e.clientX - panStartRef.current.sx);
      cameraRef.current.y = panStartRef.current.cy + (e.clientY - panStartRef.current.sy);
      return;
    }

    if (dragTokenRef.current) {
      // ONLY local ref update during drag — 60 FPS guaranteed!
      dragTokenRef.current = { ...dragTokenRef.current, x: pt.x, y: pt.y };
      return;
    }

    if (rulerRef.current) {
      rulerRef.current = { ...rulerRef.current, x2: pt.x, y2: pt.y };
      return;
    }

    if (wallDraftRef.current) {
      const gs = vttMap.gridSizePx;
      wallDraftRef.current = {
        ...wallDraftRef.current,
        x2: Math.round(pt.x / (gs / 2)) * (gs / 2),
        y2: Math.round(pt.y / (gs / 2)) * (gs / 2),
      };
      return;
    }

    if (strokeDraftRef.current) {
      strokeDraftRef.current.push(pt);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panStartRef.current) {
      panStartRef.current = null;
    }

    if (dragTokenRef.current) {
      const gs = vttMap.gridSizePx;
      const dragged = dragTokenRef.current;
      const tok = vttMap.tokens.find((t) => t.id === dragged.id);
      const snapOffset = ((tok?.sizeCells ?? 1) * gs) / 2;
      const finalX =
        e.altKey || vttMap.gridType === 'gridless'
          ? dragged.x
          : Math.floor(dragged.x / gs) * gs + snapOffset;
      const finalY =
        e.altKey || vttMap.gridType === 'gridless'
          ? dragged.y
          : Math.floor(dragged.y / gs) * gs + snapOffset;
      moveToken(dragged.id, finalX, finalY);
      dragTokenRef.current = null;
    }

    if (rulerRef.current) {
      rulerRef.current = null;
    }

    if (wallDraftRef.current) {
      const w = wallDraftRef.current;
      if (Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 10) {
        addWall({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, kind: wallKind, isOpen: false });
      }
      wallDraftRef.current = null;
    }

    if (strokeDraftRef.current && strokeDraftRef.current.length > 1) {
      const pts = [...strokeDraftRef.current];
      updateVttMap((m) => ({
        ...m,
        drawings: [
          ...m.drawings,
          {
            id: `str_${Date.now()}`,
            color: drawLayer === 'gm' ? '#e11d48' : '#2dd4bf',
            width: 3,
            layer: drawLayer,
            points: pts,
          },
        ],
      }));
      strokeDraftRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextZoom = Math.max(0.3, Math.min(2.4, cameraRef.current.zoom * factor));
    cameraRef.current.zoom = nextZoom;
    setZoomPct(Math.round(nextZoom * 100));
  };

  const handleMapImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice('Komprimiere Karte zu WebP (max. 4096px)...');
    const result = await compressUploadedMapToWebP(file, 4096, 0.85);
    updateVttMap((m) => ({ ...m, backgroundDataUrl: result.dataUrl }));
    setUploadNotice(
      `WebP-Optimierung fertig: ${result.width}×${result.height}px (${result.originalKb} KB → ${result.compressedKb} KB)`
    );
  };

  const selectedToken = vttMap.tokens.find((t) => t.id === selectedTokenId) ?? null;
  const selectedTokenHp = selectedToken ? resolveTokenHp(selectedToken) : null;

  // Smart AoE Target Detector: Find tokens caught inside the latest spell template!
  const latestTemplate = vttMap.templates[vttMap.templates.length - 1];
  const tokensInLatestAoE = useMemo(() => {
    if (!latestTemplate) return [];
    const radiusPx = (latestTemplate.sizeFt / vttMap.feetPerCell) * vttMap.gridSizePx;
    return vttMap.tokens.filter((t) => Math.hypot(t.x - latestTemplate.x, t.y - latestTemplate.y) <= radiusPx);
  }, [latestTemplate, vttMap.tokens, vttMap.feetPerCell, vttMap.gridSizePx]);

  return (
    <div className="vtt-layout">
      {/* LEFT TOOLBAR: TACTICAL TOOLS, FOG OF WAR & MAP SETTINGS */}
      <aside className="arcane-surface flex flex-col gap-3" style={{ padding: 12, overflowY: 'auto' }}>
        <div>
          <div className="field-label">Taktische Werkzeuge</div>
          <div className="grid-2" style={{ gap: 6 }}>
            {(
              [
                ['select', 'Auswahl / Tür', <MousePointer2 size={13} key="1" />],
                ['pan', 'Schwenken', <Hand size={13} key="2" />],
                ['ruler', 'Lineal', <Ruler size={13} key="3" />],
                ['template', 'Schablone', <Shapes size={13} key="4" />],
                ['draw', 'Zeichnen', <Pencil size={13} key="5" />],
                ['ping', 'Ping', <Radio size={13} key="6" />],
                ...(role === 'dm'
                  ? ([
                      ['fog_reveal', 'Nebel öffnen', <Eye size={13} key="7" />],
                      ['fog_hide', 'Nebel malen', <EyeOff size={13} key="8" />],
                      ['wall', 'Wand / Tür', <DoorOpen size={13} key="9" />],
                    ] as const)
                  : []),
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                className={`btn btn-xs ${tool === id ? 'btn-primary' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => setTool(id)}
              >
                {icon} {label}
              </button>
            ))}
          </div>
        </div>

        {/* Context Options for Active Tool */}
        {tool === 'template' && (
          <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface-inset)', border: '1px solid var(--border-subtle)' }} className="flex flex-col gap-2">
            <div className="field-label" style={{ marginBottom: 0 }}>Zauber-Schablone</div>
            <select className="select text-xs" value={templateShape} onChange={(e) => setTemplateShape(e.target.value as SpellTemplate['shape'])}>
              <option value="circle">Sphäre / Kreis (z. B. Feuerball)</option>
              <option value="cone">Kegel (z. B. Kältekegel)</option>
              <option value="line">Linie (z. B. Blitzstrahl)</option>
              <option value="cube">Würfel (z. B. Netz)</option>
            </select>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted">Größe (ft):</span>
              <input
                type="number"
                step={5}
                min={5}
                max={120}
                className="input font-mono text-xs"
                value={templateSizeFt}
                onChange={(e) => setTemplateSizeFt(parseInt(e.target.value, 10) || 20)}
              />
            </div>
            <button type="button" className="btn btn-xs btn-danger" onClick={clearSpellTemplates}>
              <Eraser size={12} /> Alle Schablonen leeren
            </button>
          </div>
        )}

        {tool === 'draw' && (
          <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface-inset)' }} className="flex flex-col gap-2">
            <div className="field-label" style={{ marginBottom: 0 }}>Zeichenebene</div>
            <select className="select text-xs" value={drawLayer} onChange={(e) => setDrawLayer(e.target.value as 'map' | 'gm')}>
              <option value="map">Map-Ebene (Alle sehen es)</option>
              {role === 'dm' && <option value="gm">GM-Overlay (Nur DM!)</option>}
            </select>
            <button
              type="button"
              className="btn btn-xs btn-danger"
              onClick={() => updateVttMap((m) => ({ ...m, drawings: [] }))}
            >
              Zeichnungen löschen
            </button>
          </div>
        )}

        {tool === 'wall' && role === 'dm' && (
          <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface-inset)' }} className="flex flex-col gap-2">
            <div className="field-label" style={{ marginBottom: 0 }}>Dynamisches Licht-Segment</div>
            <select className="select text-xs" value={wallKind} onChange={(e) => setWallKind(e.target.value as 'wall' | 'door' | 'window')}>
              <option value="wall">Solide Wand (Blockiert Licht)</option>
              <option value="door">Öffenbare Tür (Klickbar!)</option>
              <option value="window">Fenster (Lichtdurchlässig)</option>
            </select>
            <div className="text-xs text-muted">Ziehe auf dem Canvas, um ein Segment zu erstellen.</div>
          </div>
        )}

        {/* Fog of War & Dynamic Lighting Mode */}
        <div style={{ borderTop: '1px solid var(--border-divider)', paddingTop: 10 }}>
          <div className="field-label">Licht &amp; Nebel des Krieges</div>
          <select
            className="select text-xs"
            value={vttMap.fogMode}
            onChange={(e) =>
              updateVttMap((m) => ({ ...m, fogMode: e.target.value as typeof m.fogMode }))
            }
          >
            <option value="dynamic">Dynamisch (Quadtree-Licht)</option>
            <option value="simple">Manueller Nebel (Simple)</option>
            <option value="off">Nebel aus (Volle Sicht)</option>
          </select>
        </div>

        {/* Grid & Diagonal Rule Calibration */}
        <div style={{ borderTop: '1px solid var(--border-divider)', paddingTop: 10 }} className="flex flex-col gap-2">
          <div className="field-label" style={{ marginBottom: 0 }}>Grid &amp; Distanz-Regel</div>
          <div className="grid-2" style={{ gap: 6 }}>
            <select
              className="select text-xs"
              value={vttMap.gridType}
              onChange={(e) => updateVttMap((m) => ({ ...m, gridType: e.target.value as typeof m.gridType }))}
            >
              <option value="square">Quadrat-Grid</option>
              <option value="hex">Hexagonal</option>
              <option value="gridless">Gridless</option>
            </select>
            <select
              className="select text-xs"
              value={vttMap.diagonalRule}
              onChange={(e) => updateVttMap((m) => ({ ...m, diagonalRule: e.target.value as '5e' | '5-10-5' }))}
            >
              <option value="5-10-5">5-10-5 Diag.</option>
              <option value="5e">5e Standard</option>
            </select>
          </div>
        </div>

        {/* Map Upload with Client-Side WebP Compression */}
        <div style={{ borderTop: '1px solid var(--border-divider)', paddingTop: 10 }} className="flex flex-col gap-2">
          <div className="field-label" style={{ marginBottom: 0 }}>Eigene Battlemap (Auto-WebP)</div>
          <label className="btn btn-xs btn-arcane" style={{ cursor: 'pointer' }}>
            <Upload size={12} /> Karte hochladen (max 4096px)
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void handleMapImageUpload(e)} />
          </label>
          {uploadNotice && <div className="text-xs text-arcane">{uploadNotice}</div>}
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => {
              cameraRef.current = { x: 24, y: 20, zoom: 0.72 };
              setZoomPct(72);
            }}
          >
            <Maximize2 size={12} /> Ansicht zentrieren ({zoomPct}%)
          </button>
        </div>
      </aside>

      {/* CENTER: 60-FPS HTML5 CANVAS BATTLEMAP */}
      <div className="canvas-viewport">
        <canvas
          ref={canvasRef}
          id="battlemap-canvas"
          style={{ width: '100%', height: '100%', display: 'block', cursor: tool === 'pan' ? 'grab' : 'crosshair' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
        />

        {/* Floating Smart AoE Action Bar when a Spell Template overlaps Tokens */}
        {latestTemplate && tokensInLatestAoE.length > 0 && (
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: 12,
              padding: '8px 12px',
              borderRadius: 8,
              background: 'rgba(14, 16, 21, 0.92)',
              border: '1px solid var(--danger)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span className="text-xs">
              <Flame size={13} className="text-danger" style={{ verticalAlign: 'middle' }} />{' '}
              <strong>{tokensInLatestAoE.length} Tokens</strong> in Schablone ({latestTemplate.label})
            </span>
            <button
              type="button"
              className="btn btn-xs btn-danger"
              onClick={() => {
                const cIds = tokensInLatestAoE
                  .map((t) => t.combatantId)
                  .filter((id): id is string => Boolean(id));
                if (cIds.length > 0) {
                  applyAoEDamage(cIds, 28, 'dex', 15, latestTemplate.label);
                }
              }}
            >
              AoE 28 Schaden (GES SG 15) anwenden
            </button>
          </div>
        )}

        <div
          className="text-xs"
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            padding: '4px 9px',
            borderRadius: 6,
            background: 'rgba(14, 16, 21, 0.8)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
            pointerEvents: 'none',
          }}
        >
          {vttMap.name} · Klick auf goldene <strong>T</strong>-Punkte öffnet/schließt Türen · Mausrad zoomt · Alt = frei bewegen
        </div>
      </div>

      {/* RIGHT INSPECTOR: SELECTED TOKEN DELTA HP SYNC & TOKEN SPAWNER */}
      <aside className="arcane-surface flex flex-col gap-3" style={{ padding: 12, overflowY: 'auto' }}>
        <div className="field-label" style={{ marginBottom: 0 }}>Token-Inspektor (Delta-Sync)</div>

        {selectedToken ? (
          <div
            style={{
              padding: 10,
              borderRadius: 8,
              background: 'var(--bg-surface-inset)',
              border: '1px solid var(--border-hover)',
            }}
            className="flex flex-col gap-2"
          >
            <div className="flex items-center justify-between">
              <strong className="text-brass">{selectedToken.label}</strong>
              <span className="badge">{selectedToken.entityType}</span>
            </div>

            {selectedTokenHp && (
              <>
                <div className="font-mono text-sm">
                  TP: <strong>{selectedTokenHp.hp}</strong> / {selectedTokenHp.maxHp}
                  {selectedTokenHp.tempHp > 0 ? ` (+${selectedTokenHp.tempHp})` : ''}
                </div>
                <div className="flex gap-1">
                  <input
                    className="input font-mono text-xs"
                    placeholder="-8 / +5"
                    value={tokenHpInput}
                    onChange={(e) => setTokenHpInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-xs btn-danger"
                    onClick={() => {
                      const raw = parseInt(tokenHpInput, 10);
                      const amt = Number.isNaN(raw) ? 5 : Math.abs(raw);
                      if (selectedToken.entityType === 'character') {
                        applyCharacterHpDelta(selectedToken.entityId, -amt, 'Battlemap-Token');
                      } else if (selectedToken.combatantId) {
                        applyCombatantHpDelta(selectedToken.combatantId, -amt, 'Battlemap-Token');
                      }
                      setTokenHpInput('');
                    }}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs btn-arcane"
                    onClick={() => {
                      const raw = parseInt(tokenHpInput, 10);
                      const amt = Number.isNaN(raw) ? 5 : Math.abs(raw);
                      if (selectedToken.entityType === 'character') {
                        applyCharacterHpDelta(selectedToken.entityId, amt, 'Battlemap-Token');
                      } else if (selectedToken.combatantId) {
                        applyCombatantHpDelta(selectedToken.combatantId, amt, 'Battlemap-Token');
                      }
                      setTokenHpInput('');
                    }}
                  >
                    +
                  </button>
                </div>
              </>
            )}

            <div className="flex items-center justify-between text-xs" style={{ marginTop: 4 }}>
              <span className="flex items-center gap-1 text-muted">
                <Lightbulb size={12} /> Licht-Aura (ft)
              </span>
              <input
                type="number"
                step={5}
                min={0}
                max={60}
                className="input font-mono text-xs"
                style={{ width: 64, padding: '3px 6px' }}
                value={selectedToken.lightRadiusFt}
                onChange={(e) => {
                  const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                  updateVttMap((m) => ({
                    ...m,
                    tokens: m.tokens.map((t) => (t.id === selectedToken.id ? { ...t, lightRadiusFt: val } : t)),
                  }));
                }}
              />
            </div>

            {role === 'dm' && (
              <div className="flex items-center justify-between gap-2" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() =>
                    updateVttMap((m) => ({
                      ...m,
                      tokens: m.tokens.map((t) =>
                        t.id === selectedToken.id ? { ...t, hiddenFromPlayers: !t.hiddenFromPlayers } : t
                      ),
                    }))
                  }
                >
                  {selectedToken.hiddenFromPlayers ? <Eye size={12} /> : <EyeOff size={12} />}
                  {selectedToken.hiddenFromPlayers ? 'Enthüllen' : 'Verbergen'}
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-danger"
                  onClick={() => {
                    removeTokenFromMap(selectedToken.id);
                    setSelectedTokenId(null);
                  }}
                >
                  <Trash2 size={12} /> Entfernen
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs text-muted">Klicke einen Token auf der Battlemap an.</div>
        )}

        {/* Quick Spawn Token from Monster Compendium or Party */}
        <div style={{ borderTop: '1px solid var(--border-divider)', paddingTop: 10 }}>
          <div className="field-label">Token auf Karte platzieren</div>
          <div className="flex flex-col gap-1" style={{ maxHeight: 230, overflowY: 'auto' }}>
            {monsters.slice(0, 10).map((m) => (
              <button
                key={m.id}
                type="button"
                className="roll-row text-xs"
                onClick={() =>
                  addTokenToMap({
                    entityType: 'monster',
                    entityId: m.id,
                    label: m.nameDe,
                    x: 7.5 * vttMap.gridSizePx,
                    y: 5.5 * vttMap.gridSizePx,
                    sizeCells: m.size === 'Large' ? 2 : m.size === 'Huge' ? 3 : 1,
                    color: m.tokenColor,
                    icon: m.nameDe.slice(0, 2).toUpperCase(),
                    visionRadiusFt: 60,
                    darkvisionFt: 60,
                    lightRadiusFt: 0,
                  })
                }
              >
                <span>
                  <Crosshair size={11} className="text-danger" style={{ marginRight: 5 }} />
                  {m.nameDe} (HG {m.cr})
                </span>
                <Plus size={12} className="text-brass" />
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
