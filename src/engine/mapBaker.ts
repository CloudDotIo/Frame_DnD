import { ASSET_MAP } from '../data/assetManifest';
import type { AssetManifestEntry } from '../types/assets';
import type { LightSource, LightWall, MapBuilderProject } from '../types/dnd';

const patternCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates a crisp, tileable procedural offscreen canvas pattern for any terrain asset (cached in memory).
 */
export function getProceduralTerrainTile(assetId: string): HTMLCanvasElement {
  const cached = patternCache.get(assetId);
  if (cached) return cached;

  const asset = ASSET_MAP.get(assetId) ?? ASSET_MAP.get('terrain_dungeon_stone')!;
  const size = 70;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext('2d')!;

  ctx.fillStyle = asset.primaryColor;
  ctx.fillRect(0, 0, size, size);

  if (asset.patternType === 'stone' || asset.patternType === 'marble') {
    ctx.strokeStyle = asset.secondaryColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size / 2 - 2, size / 2 - 2);
    ctx.strokeRect(size / 2 + 1, 1, size / 2 - 2, size / 2 - 2);
    ctx.strokeRect(1, size / 2 + 1, size - 2, size / 2 - 2);

    // Subtle stone texture speckles
    ctx.fillStyle = asset.accentColor ?? '#3b4254';
    ctx.globalAlpha = asset.patternType === 'marble' ? 0.22 : 0.28;
    for (let i = 0; i < 18; i++) {
      const px = (i * 23 + 7) % size;
      const py = (i * 37 + 11) % size;
      ctx.fillRect(px, py, 2, 2);
    }
    if (asset.patternType === 'marble') {
      ctx.strokeStyle = asset.accentColor ?? '#d4af37';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(4, 16);
      ctx.bezierCurveTo(24, 24, 42, 8, 66, 30);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (asset.patternType === 'wood') {
    const plankH = size / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? asset.primaryColor : asset.secondaryColor;
      ctx.fillRect(0, i * plankH, size, plankH);
      ctx.strokeStyle = '#1f150e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, i * plankH);
      ctx.lineTo(size, i * plankH);
      ctx.stroke();
      // Nail heads
      ctx.fillStyle = '#1e293b';
      ctx.fillRect((i * 21 + 8) % (size - 8), i * plankH + 5, 2, 2);
    }
  } else if (asset.patternType === 'grass' || asset.patternType === 'dirt' || asset.patternType === 'sand') {
    for (let i = 0; i < 36; i++) {
      const px = (i * 19 + 5) % size;
      const py = (i * 29 + 13) % size;
      ctx.fillStyle = i % 2 === 0 ? asset.secondaryColor : (asset.accentColor ?? asset.secondaryColor);
      ctx.globalAlpha = 0.45;
      ctx.fillRect(px, py, asset.patternType === 'grass' ? 2 : 3, asset.patternType === 'grass' ? 5 : 2);
    }
    ctx.globalAlpha = 1;
  } else if (asset.patternType === 'water' || asset.patternType === 'lava') {
    ctx.strokeStyle = asset.accentColor ?? '#38bdf8';
    ctx.globalAlpha = asset.patternType === 'lava' ? 0.55 : 0.35;
    ctx.lineWidth = asset.patternType === 'lava' ? 2.4 : 1.5;
    for (let y = 14; y < size; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(size * 0.25, y - 5, size * 0.5, y);
      ctx.quadraticCurveTo(size * 0.75, y + 5, size, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  patternCache.set(assetId, tile);
  return tile;
}

/**
 * Draws a Layer 2 structural grid tile (Wall, Door, Window, Iron Bars).
 */
export function drawStructureTile(
  ctx: CanvasRenderingContext2D,
  asset: AssetManifestEntry,
  x: number,
  y: number,
  size: number,
  rotationDeg = 0
): void {
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  const hs = size / 2;

  if (asset.patternType === 'wall_stone' || asset.patternType === 'wall_timber') {
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = asset.secondaryColor;
    ctx.fillRect(-hs, -hs, size, size);
    ctx.shadowColor = 'transparent';

    ctx.fillStyle = asset.primaryColor;
    ctx.fillRect(-hs + 4, -hs + 4, size - 8, size - 8);
    ctx.strokeStyle = asset.accentColor ?? '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-hs + 4, -hs + 4, size - 8, size - 8);

    // Masonry / beam detailing
    ctx.strokeStyle = asset.secondaryColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-hs + 4, 0);
    ctx.lineTo(hs - 4, 0);
    ctx.moveTo(0, -hs + 4);
    ctx.lineTo(0, 0);
    ctx.moveTo(-hs / 2, 0);
    ctx.lineTo(-hs / 2, hs - 4);
    ctx.moveTo(hs / 2, 0);
    ctx.lineTo(hs / 2, hs - 4);
    ctx.stroke();
  } else if (asset.patternType === 'door_wood') {
    // Stone doorframe edges + wooden slab + brass knob
    ctx.fillStyle = '#334155';
    ctx.fillRect(-hs, -8, 10, 16);
    ctx.fillRect(hs - 10, -8, 10, 16);
    ctx.fillStyle = asset.primaryColor;
    ctx.strokeStyle = asset.secondaryColor;
    ctx.lineWidth = 2;
    ctx.fillRect(-hs + 8, -7, size - 16, 14);
    ctx.strokeRect(-hs + 8, -7, size - 16, 14);
    ctx.fillStyle = asset.accentColor ?? '#d4af37';
    ctx.beginPath();
    ctx.arc(hs - 16, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (asset.patternType === 'window_stone') {
    ctx.fillStyle = asset.secondaryColor;
    ctx.fillRect(-hs, -7, size, 14);
    ctx.fillStyle = asset.primaryColor;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(-hs + 8, -4, size - 16, 8);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = asset.accentColor ?? '#bae6fd';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-hs + 8, -4, size - 16, 8);
  } else if (asset.patternType === 'bars_iron') {
    ctx.fillStyle = asset.secondaryColor;
    ctx.fillRect(-hs, -4, size, 8);
    ctx.fillStyle = asset.accentColor ?? '#cbd5e1';
    for (let bx = -hs + 10; bx <= hs - 10; bx += 12) {
      ctx.beginPath();
      ctx.arc(bx, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Draws a Layer 3 Free Prop with tactile drop shadow (Blueprint Section 6.2 Layer 3).
 */
export function drawPropAsset(
  ctx: CanvasRenderingContext2D,
  asset: AssetManifestEntry,
  x: number,
  y: number,
  gridSize: number,
  rotationDeg = 0,
  scale = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  const w = asset.gridSize.w * gridSize;
  const h = asset.gridSize.h * gridSize;

  // Automatic subtle drop shadow for depth
  if (asset.patternType !== 'prop_rug' && asset.patternType !== 'prop_trap') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 5;
  }

  switch (asset.patternType) {
    case 'prop_table': {
      ctx.fillStyle = asset.primaryColor;
      ctx.strokeStyle = asset.secondaryColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-w * 0.42, -h * 0.36, w * 0.84, h * 0.72, 6);
      ctx.fill();
      ctx.stroke();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = asset.accentColor ?? '#a6764d';
      ctx.lineWidth = 1;
      ctx.strokeRect(-w * 0.36, -h * 0.28, w * 0.72, h * 0.56);
      break;
    }
    case 'prop_chest': {
      ctx.fillStyle = asset.primaryColor;
      ctx.strokeStyle = asset.secondaryColor;
      ctx.lineWidth = 2;
      ctx.fillRect(-20, -14, 40, 28);
      ctx.strokeRect(-20, -14, 40, 28);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = asset.accentColor ?? '#d4af37';
      ctx.fillRect(-20, -2, 40, 4);
      ctx.fillRect(-4, -5, 8, 10);
      break;
    }
    case 'prop_torch': {
      ctx.shadowColor = 'rgba(245, 158, 11, 0.7)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#3f240e';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = asset.primaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = asset.accentColor ?? '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'prop_campfire': {
      ctx.shadowColor = 'rgba(249, 115, 22, 0.75)';
      ctx.shadowBlur = 22;
      // Crossed logs
      ctx.strokeStyle = asset.secondaryColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-18, -14);
      ctx.lineTo(18, 14);
      ctx.moveTo(18, -14);
      ctx.lineTo(-18, 14);
      ctx.stroke();
      // Flames
      ctx.fillStyle = asset.primaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = asset.accentColor ?? '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'prop_pillar': {
      ctx.fillStyle = asset.secondaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = asset.primaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = asset.accentColor ?? '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'prop_tree': {
      const r = gridSize * 0.78;
      ctx.fillStyle = asset.secondaryColor;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = asset.primaryColor;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = asset.accentColor ?? '#4d8a55';
      ctx.beginPath();
      ctx.arc(-6, -6, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'prop_barrel': {
      ctx.fillStyle = asset.primaryColor;
      ctx.strokeStyle = asset.secondaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-8, -5, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(11, 8, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = asset.accentColor ?? '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-8, -5, 9, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'prop_altar': {
      ctx.fillStyle = asset.secondaryColor;
      ctx.fillRect(-w * 0.42, -h * 0.34, w * 0.84, h * 0.68);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = asset.primaryColor;
      ctx.fillRect(-w * 0.36, -h * 0.26, w * 0.72, h * 0.52);
      // Glowing arcane rune circle
      ctx.strokeStyle = asset.accentColor ?? '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.stroke();
      break;
    }
    case 'prop_bookshelf': {
      ctx.fillStyle = asset.primaryColor;
      ctx.strokeStyle = asset.secondaryColor;
      ctx.lineWidth = 2;
      ctx.fillRect(-w * 0.44, -14, w * 0.88, 28);
      ctx.strokeRect(-w * 0.44, -14, w * 0.88, 28);
      ctx.shadowColor = 'transparent';
      const bookColors = ['#b91c1c', '#1d4ed8', '#15803d', '#d4af37', '#7e22ce', '#9a3412'];
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = bookColors[i % bookColors.length];
        ctx.fillRect(-w * 0.4 + i * 10.5, -10, 8, 20);
      }
      break;
    }
    case 'prop_trap': {
      ctx.strokeStyle = asset.primaryColor;
      ctx.fillStyle = asset.secondaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = asset.accentColor ?? '#e11d48';
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(10, 10);
      ctx.moveTo(10, -10);
      ctx.lineTo(-10, 10);
      ctx.stroke();
      break;
    }
    case 'prop_rug': {
      ctx.fillStyle = asset.primaryColor;
      ctx.fillRect(-w * 0.46, -h * 0.44, w * 0.92, h * 0.88);
      ctx.strokeStyle = asset.accentColor ?? '#d4af37';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-w * 0.42, -h * 0.38, w * 0.84, h * 0.76);
      ctx.strokeStyle = asset.secondaryColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-w * 0.35, -h * 0.3, w * 0.7, h * 0.6);
      break;
    }
    default: {
      ctx.fillStyle = asset.primaryColor;
      ctx.fillRect(-16, -16, 32, 32);
    }
  }

  ctx.restore();
}

/**
 * Renders Layers 1–3 of a MapBuilderProject onto a target 2D canvas context.
 */
export function renderMapBuilderLayers(
  ctx: CanvasRenderingContext2D,
  project: MapBuilderProject,
  showGrid = true
): void {
  const width = project.cols * project.gridSizePx;
  const height = project.rows * project.gridSizePx;

  // LAYER 1: Base Terrain Pattern
  const baseTile = getProceduralTerrainTile(project.baseTerrainId);
  const basePattern = ctx.createPattern(baseTile, 'repeat');
  if (basePattern) {
    ctx.fillStyle = basePattern;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = '#1b1f28';
    ctx.fillRect(0, 0, width, height);
  }

  // LAYER 1b: Painted Terrain Brush Strokes
  for (const stroke of project.terrainStrokes) {
    const tile = getProceduralTerrainTile(stroke.terrainId);
    const pat = ctx.createPattern(tile, 'repeat');
    if (!pat) continue;
    ctx.save();
    ctx.fillStyle = pat;
    for (const pt of stroke.points) {
      ctx.beginPath();
      if (stroke.brushShape === 'square') {
        ctx.rect(pt.x - stroke.radiusPx, pt.y - stroke.radiusPx, stroke.radiusPx * 2, stroke.radiusPx * 2);
      } else {
        ctx.arc(pt.x, pt.y, stroke.radiusPx, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  // Optional Subtle Grid Lines
  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.13)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= project.cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * project.gridSizePx, 0);
      ctx.lineTo(c * project.gridSizePx, height);
      ctx.stroke();
    }
    for (let r = 0; r <= project.rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * project.gridSizePx);
      ctx.lineTo(width, r * project.gridSizePx);
      ctx.stroke();
    }
    ctx.restore();
  }

  // LAYER 2: Structural Grid Tiles (Walls, Doors, Windows)
  for (const placement of project.gridTiles) {
    const asset = ASSET_MAP.get(placement.assetId);
    if (!asset) continue;
    drawStructureTile(
      ctx,
      asset,
      placement.col * project.gridSizePx,
      placement.row * project.gridSizePx,
      project.gridSizePx,
      placement.rotationDeg
    );
  }

  // LAYER 3: Free Props sorted by zIndex
  const sortedProps = [...project.props].sort((a, b) => a.zIndex - b.zIndex);
  for (const prop of sortedProps) {
    const asset = ASSET_MAP.get(prop.assetId);
    if (!asset) continue;
    drawPropAsset(ctx, asset, prop.x, prop.y, project.gridSizePx, prop.rotationDeg, prop.scale);
  }
}

/**
 * Extracts automatic Dynamic Lighting walls & Light Sources from Smart Wall Tiles & Light Props!
 */
export function extractSmartLightingFromProject(project: MapBuilderProject): {
  walls: LightWall[];
  lightSources: LightSource[];
} {
  const walls: LightWall[] = [];
  const lightSources: LightSource[] = [];
  const gs = project.gridSizePx;

  for (const tile of project.gridTiles) {
    const asset = ASSET_MAP.get(tile.assetId);
    if (!asset) continue;
    const x = tile.col * gs;
    const y = tile.row * gs;

    if (asset.wallKind === 'wall') {
      // Create 4 perimeter segments around the solid block tile so rays collide cleanly from all angles
      walls.push(
        { id: `sw_${tile.id}_n`, x1: x, y1: y, x2: x + gs, y2: y, kind: 'wall' },
        { id: `sw_${tile.id}_s`, x1: x, y1: y + gs, x2: x + gs, y2: y + gs, kind: 'wall' },
        { id: `sw_${tile.id}_w`, x1: x, y1: y, x2: x, y2: y + gs, kind: 'wall' },
        { id: `sw_${tile.id}_e`, x1: x + gs, y1: y, x2: x + gs, y2: y + gs, kind: 'wall' }
      );
    } else if (asset.wallKind === 'door') {
      const vertical = tile.rotationDeg % 180 === 90;
      walls.push({
        id: `sw_${tile.id}_door`,
        x1: vertical ? x + gs / 2 : x,
        y1: vertical ? y : y + gs / 2,
        x2: vertical ? x + gs / 2 : x + gs,
        y2: vertical ? y + gs : y + gs / 2,
        kind: 'door',
        isOpen: false,
      });
    } else if (asset.wallKind === 'window') {
      const vertical = tile.rotationDeg % 180 === 90;
      walls.push({
        id: `sw_${tile.id}_win`,
        x1: vertical ? x + gs / 2 : x,
        y1: vertical ? y : y + gs / 2,
        x2: vertical ? x + gs / 2 : x + gs,
        y2: vertical ? y + gs : y + gs / 2,
        kind: 'window',
      });
    }
  }

  for (const prop of project.props) {
    const asset = ASSET_MAP.get(prop.assetId);
    const lightFt = prop.castsLightFt ?? asset?.defaultLightRadiusFt;
    if (lightFt && lightFt > 0) {
      lightSources.push({
        id: `sl_${prop.id}`,
        x: prop.x,
        y: prop.y,
        brightRadiusFt: lightFt,
        dimRadiusFt: lightFt * 2,
        color: asset?.patternType === 'prop_altar' ? '#2dd4bf' : '#f59e0b',
        flicker: asset?.flicker ?? false,
        label: asset?.name ?? 'Lichtquelle',
      });
    }
  }

  return { walls, lightSources };
}

/**
 * LAYER 4: 1-Click "Bake to Battlemap" Flattening to WebP (0.85 quality) for 60 FPS VTT play!
 */
export async function bakeMapBuilderToWebP(project: MapBuilderProject): Promise<{
  dataUrl: string;
  walls: LightWall[];
  lightSources: LightSource[];
  byteSize: number;
}> {
  const width = project.cols * project.gridSizePx;
  const height = project.rows * project.gridSizePx;
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d')!;

  renderMapBuilderLayers(ctx, project, false);

  const blob = await new Promise<Blob | null>((resolve) =>
    offscreen.toBlob((b) => resolve(b), 'image/webp', 0.85)
  );

  const dataUrl = blob
    ? await blobToDataUrl(blob)
    : offscreen.toDataURL('image/webp', 0.85);

  const { walls, lightSources } = extractSmartLightingFromProject(project);

  return {
    dataUrl,
    walls,
    lightSources,
    byteSize: blob?.size ?? dataUrl.length,
  };
}

/**
 * Client-Side WebP Compression & 4096px Resolution Limiter for uploaded Battlemap images (Stolperstein 5).
 */
export async function compressUploadedMapToWebP(
  file: File,
  maxDimension = 4096,
  quality = 0.85
): Promise<{ dataUrl: string; width: number; height: number; originalKb: number; compressedKb: number }> {
  const bitmap = await createImageBitmap(file);
  let targetW = bitmap.width;
  let targetH = bitmap.height;

  if (targetW > maxDimension || targetH > maxDimension) {
    const ratio = Math.min(maxDimension / targetW, maxDimension / targetH);
    targetW = Math.round(targetW * ratio);
    targetH = Math.round(targetH * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', quality)
  );
  const dataUrl = blob ? await blobToDataUrl(blob) : canvas.toDataURL('image/webp', quality);

  return {
    dataUrl,
    width: targetW,
    height: targetH,
    originalKb: Math.round(file.size / 1024),
    compressedKb: Math.round((blob?.size ?? dataUrl.length) / 1024),
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
