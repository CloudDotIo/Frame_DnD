import { ASSET_MAP } from '../data/assetManifest';
import { createDefaultMapBuilderProject } from '../data/defaultCampaign';
import type { MapBuilderProject } from '../types/dnd';
import { drawPropAsset, drawStructureTile, getProceduralTerrainTile } from './mapBaker';

export interface RoomDrawOptions {
  floorTerrainId: string;
  wallAssetId: string;
  autoDoor?: boolean;
  doorAssetId?: string;
}

/**
 * Pure Room Rectangle Tool:
 * Carves interior space, paints rectangular floor terrain inside, surrounds perimeter with Smart Walls,
 * and optionally inserts a centered openable Door on the south wall!
 */
export function applyRoomRectangleToProject(
  project: MapBuilderProject,
  startCol: number,
  startRow: number,
  endCol: number,
  endRow: number,
  options: RoomDrawOptions
): MapBuilderProject {
  const minC = Math.max(0, Math.min(startCol, endCol));
  const maxC = Math.min(project.cols - 1, Math.max(startCol, endCol));
  const minR = Math.max(0, Math.min(startRow, endRow));
  const maxR = Math.min(project.rows - 1, Math.max(startRow, endRow));

  if (maxC - minC < 2 || maxR - minR < 2) {
    return project;
  }

  const gs = project.gridSizePx;
  const wallCoords = new Map<string, { col: number; row: number; assetId: string; rotationDeg: number }>();

  const doorCol = Math.floor((minC + maxC) / 2);

  for (let c = minC; c <= maxC; c++) {
    wallCoords.set(`${c},${minR}`, { col: c, row: minR, assetId: options.wallAssetId, rotationDeg: 0 });
    const isDoor = Boolean(options.autoDoor && c === doorCol);
    wallCoords.set(`${c},${maxR}`, {
      col: c,
      row: maxR,
      assetId: isDoor ? (options.doorAssetId ?? 'wall_door_wood') : options.wallAssetId,
      rotationDeg: 0,
    });
  }

  for (let r = minR + 1; r <= maxR - 1; r++) {
    wallCoords.set(`${minC},${r}`, { col: minC, row: r, assetId: options.wallAssetId, rotationDeg: 0 });
    wallCoords.set(`${maxC},${r}`, { col: maxC, row: r, assetId: options.wallAssetId, rotationDeg: 0 });
  }

  // Remove any old walls inside the carved room interior OR replaced by new perimeter walls
  const keptTiles = project.gridTiles.filter((t) => {
    const insideInterior = t.col > minC && t.col < maxC && t.row > minR && t.row < maxR;
    if (insideInterior) return false;
    if (wallCoords.has(`${t.col},${t.row}`)) return false;
    return true;
  });

  const stamp = Date.now();
  let i = 0;
  const addedTiles = Array.from(wallCoords.values()).map((w) => ({
    id: `rm_${stamp}_${i++}`,
    assetId: w.assetId,
    col: w.col,
    row: w.row,
    rotationDeg: w.rotationDeg,
  }));

  // Paint crisp floor terrain tiles across interior cells
  const floorPoints: Array<{ x: number; y: number }> = [];
  for (let c = minC + 1; c < maxC; c++) {
    for (let r = minR + 1; r < maxR; r++) {
      floorPoints.push({ x: (c + 0.5) * gs, y: (r + 0.5) * gs });
    }
  }

  const nextTerrainStrokes =
    options.floorTerrainId && options.floorTerrainId !== project.baseTerrainId && floorPoints.length > 0
      ? [
          ...project.terrainStrokes,
          {
            id: `rmf_${stamp}`,
            terrainId: options.floorTerrainId,
            brushShape: 'square' as const,
            radiusPx: gs * 0.54,
            points: floorPoints,
          },
        ]
      : project.terrainStrokes;

  return {
    ...project,
    terrainStrokes: nextTerrainStrokes,
    gridTiles: [...keptTiles, ...addedTiles],
  };
}

/**
 * Pure deduplicated single-cell Smart Wall / Tile placement (safe for continuous click-drag!).
 */
export function placeStructureTileAt(
  project: MapBuilderProject,
  col: number,
  row: number,
  assetId: string,
  rotationDeg: number
): MapBuilderProject {
  if (col < 0 || col >= project.cols || row < 0 || row >= project.rows) return project;
  const existing = project.gridTiles.find((t) => t.col === col && t.row === row);
  if (existing && existing.assetId === assetId && existing.rotationDeg === rotationDeg) {
    return project;
  }
  return {
    ...project,
    gridTiles: [
      ...project.gridTiles.filter((t) => !(t.col === col && t.row === row)),
      { id: `gt_${Date.now()}_${col}_${row}`, assetId, col, row, rotationDeg },
    ],
  };
}

/**
 * Pure cell & nearby prop eraser (supports both Eraser tool and right-click quick-erase).
 */
export function eraseAtPosition(
  project: MapBuilderProject,
  worldX: number,
  worldY: number
): MapBuilderProject {
  const gs = project.gridSizePx;
  const col = Math.floor(worldX / gs);
  const row = Math.floor(worldY / gs);
  const nextTiles = project.gridTiles.filter((t) => !(t.col === col && t.row === row));
  const nextProps = project.props.filter((pr) => Math.hypot(pr.x - worldX, pr.y - worldY) > gs * 0.52);

  if (nextTiles.length === project.gridTiles.length && nextProps.length === project.props.length) {
    return project;
  }
  return {
    ...project,
    gridTiles: nextTiles,
    props: nextProps,
  };
}

export interface MapPresetDefinition {
  id: string;
  name: string;
  subtitle: string;
  build: () => MapBuilderProject;
}

export const MAP_PRESETS: MapPresetDefinition[] = [
  {
    id: 'gewoelbe',
    name: 'Gewölbe der Sterne',
    subtitle: '2-Kammer-Dungeon mit Tür, Fenster, Altar & Fackeln',
    build: () => createDefaultMapBuilderProject(),
  },
  {
    id: 'taverne',
    name: 'Taverne „Goldene Laterne“',
    subtitle: 'Eichenbohlen, Fachwerk, Tische, Kamin & Fässer',
    build: () => {
      const gs = 70;
      let proj: MapBuilderProject = {
        cols: 16,
        rows: 11,
        gridSizePx: gs,
        baseTerrainId: 'terrain_forest_grass',
        terrainStrokes: [],
        gridTiles: [],
        props: [],
      };
      proj = applyRoomRectangleToProject(proj, 2, 1, 13, 9, {
        floorTerrainId: 'terrain_tavern_wood',
        wallAssetId: 'wall_timber',
        autoDoor: true,
        doorAssetId: 'wall_door_wood',
      });
      // Add scenic windows on front/sides
      proj = placeStructureTileAt(proj, 5, 9, 'wall_window', 0);
      proj = placeStructureTileAt(proj, 10, 9, 'wall_window', 0);
      proj = placeStructureTileAt(proj, 2, 5, 'wall_window', 90);
      proj = placeStructureTileAt(proj, 13, 5, 'wall_window', 90);
      // Warm tavern props
      proj.props = [
        { id: 'tv_rug', assetId: 'prop_rug', x: 7.5 * gs, y: 5.5 * gs, rotationDeg: 0, scale: 1.15, zIndex: 1 },
        { id: 'tv_tbl1', assetId: 'prop_table', x: 5 * gs, y: 3.5 * gs, rotationDeg: 0, scale: 1, zIndex: 2 },
        { id: 'tv_tbl2', assetId: 'prop_table', x: 10.5 * gs, y: 3.5 * gs, rotationDeg: 0, scale: 1, zIndex: 2 },
        { id: 'tv_tbl3', assetId: 'prop_table', x: 5 * gs, y: 7 * gs, rotationDeg: 0, scale: 1, zIndex: 2 },
        { id: 'tv_hearth', assetId: 'prop_campfire', x: 12 * gs, y: 5.5 * gs, rotationDeg: 0, scale: 0.9, zIndex: 3, castsLightFt: 30 },
        { id: 'tv_barrels', assetId: 'prop_barrel', x: 3.5 * gs, y: 2.5 * gs, rotationDeg: 15, scale: 1, zIndex: 3 },
        { id: 'tv_books', assetId: 'prop_bookshelf', x: 7.5 * gs, y: 2.3 * gs, rotationDeg: 0, scale: 1, zIndex: 3 },
        { id: 'tv_torch1', assetId: 'prop_torch', x: 3.3 * gs, y: 8.2 * gs, rotationDeg: 0, scale: 1, zIndex: 4, castsLightFt: 20 },
        { id: 'tv_torch2', assetId: 'prop_torch', x: 12.2 * gs, y: 2.5 * gs, rotationDeg: 0, scale: 1, zIndex: 4, castsLightFt: 20 },
        { id: 'tv_tree', assetId: 'prop_tree', x: 1.1 * gs, y: 2.2 * gs, rotationDeg: 0, scale: 0.95, zIndex: 4 },
      ];
      return proj;
    },
  },
  {
    id: 'waldlichtung',
    name: 'Waldlichtung & Rastlager',
    subtitle: 'Flusslauf, uralte Eichen & knisterndes Lagerfeuer',
    build: () => {
      const gs = 70;
      return {
        cols: 16,
        rows: 11,
        gridSizePx: gs,
        baseTerrainId: 'terrain_forest_grass',
        terrainStrokes: [
          {
            id: 'wl_dirt',
            terrainId: 'terrain_earth_dirt',
            brushShape: 'circle',
            radiusPx: 145,
            points: [{ x: 7.5 * gs, y: 5.5 * gs }],
          },
          {
            id: 'wl_river',
            terrainId: 'terrain_deep_water',
            brushShape: 'circle',
            radiusPx: 48,
            points: [
              { x: 12.5 * gs, y: 1 * gs },
              { x: 12 * gs, y: 3 * gs },
              { x: 12.6 * gs, y: 5.5 * gs },
              { x: 13.4 * gs, y: 8 * gs },
              { x: 14 * gs, y: 10.2 * gs },
            ],
          },
        ],
        gridTiles: [],
        props: [
          { id: 'wl_fire', assetId: 'prop_campfire', x: 7.5 * gs, y: 5.5 * gs, rotationDeg: 0, scale: 1.1, zIndex: 3, castsLightFt: 35 },
          { id: 'wl_t1', assetId: 'prop_tree', x: 2.4 * gs, y: 2.3 * gs, rotationDeg: 0, scale: 1.1, zIndex: 4 },
          { id: 'wl_t2', assetId: 'prop_tree', x: 4.5 * gs, y: 1.8 * gs, rotationDeg: 40, scale: 0.9, zIndex: 4 },
          { id: 'wl_t3', assetId: 'prop_tree', x: 2.2 * gs, y: 8.4 * gs, rotationDeg: 90, scale: 1.15, zIndex: 4 },
          { id: 'wl_t4', assetId: 'prop_tree', x: 9.2 * gs, y: 2.2 * gs, rotationDeg: 120, scale: 1, zIndex: 4 },
          { id: 'wl_t5', assetId: 'prop_tree', x: 9.6 * gs, y: 8.8 * gs, rotationDeg: 25, scale: 1.05, zIndex: 4 },
          { id: 'wl_chest', assetId: 'prop_chest', x: 5.6 * gs, y: 4.8 * gs, rotationDeg: 20, scale: 1, zIndex: 3 },
          { id: 'wl_barrels', assetId: 'prop_barrel', x: 5.7 * gs, y: 6.4 * gs, rotationDeg: 0, scale: 1, zIndex: 3 },
        ],
      };
    },
  },
  {
    id: 'thronsaal',
    name: 'Marmor-Thronsaal',
    subtitle: 'Säulengang, karmesinroter Läufer & Arkaner Altar',
    build: () => {
      const gs = 70;
      let proj: MapBuilderProject = {
        cols: 18,
        rows: 11,
        gridSizePx: gs,
        baseTerrainId: 'terrain_dungeon_stone',
        terrainStrokes: [],
        gridTiles: [],
        props: [],
      };
      proj = applyRoomRectangleToProject(proj, 1, 1, 16, 9, {
        floorTerrainId: 'terrain_marble',
        wallAssetId: 'wall_dungeon_stone',
        autoDoor: false,
      });
      proj = placeStructureTileAt(proj, 1, 5, 'wall_door_wood', 90);
      proj.props = [
        { id: 'ts_rug1', assetId: 'prop_rug', x: 5 * gs, y: 5.5 * gs, rotationDeg: 0, scale: 1.25, zIndex: 1 },
        { id: 'ts_rug2', assetId: 'prop_rug', x: 9.5 * gs, y: 5.5 * gs, rotationDeg: 0, scale: 1.25, zIndex: 1 },
        { id: 'ts_altar', assetId: 'prop_altar', x: 14 * gs, y: 5.5 * gs, rotationDeg: 90, scale: 1.25, zIndex: 3, castsLightFt: 25 },
        { id: 'ts_p1', assetId: 'prop_pillar', x: 5 * gs, y: 3 * gs, rotationDeg: 0, scale: 1, zIndex: 3 },
        { id: 'ts_p2', assetId: 'prop_pillar', x: 5 * gs, y: 8 * gs, rotationDeg: 0, scale: 1, zIndex: 3 },
        { id: 'ts_p3', assetId: 'prop_pillar', x: 9 * gs, y: 3 * gs, rotationDeg: 0, scale: 1, zIndex: 3 },
        { id: 'ts_p4', assetId: 'prop_pillar', x: 9 * gs, y: 8 * gs, rotationDeg: 0, scale: 1, zIndex: 3 },
        { id: 'ts_p5', assetId: 'prop_pillar', x: 12.5 * gs, y: 3 * gs, rotationDeg: 0, scale: 1, zIndex: 3 },
        { id: 'ts_p6', assetId: 'prop_pillar', x: 12.5 * gs, y: 8 * gs, rotationDeg: 0, scale: 1, zIndex: 3 },
        { id: 'ts_t1', assetId: 'prop_torch', x: 2.5 * gs, y: 2.5 * gs, rotationDeg: 0, scale: 1, zIndex: 4, castsLightFt: 25 },
        { id: 'ts_t2', assetId: 'prop_torch', x: 2.5 * gs, y: 8.5 * gs, rotationDeg: 0, scale: 1, zIndex: 4, castsLightFt: 25 },
        { id: 'ts_t3', assetId: 'prop_torch', x: 15 * gs, y: 2.5 * gs, rotationDeg: 0, scale: 1, zIndex: 4, castsLightFt: 25 },
        { id: 'ts_t4', assetId: 'prop_torch', x: 15 * gs, y: 8.5 * gs, rotationDeg: 0, scale: 1, zIndex: 4, castsLightFt: 25 },
      ];
      return proj;
    },
  },
  {
    id: 'leer',
    name: 'Leere Karte',
    subtitle: 'Frisches Stein-Raster zum freien Bauen',
    build: () => ({
      cols: 16,
      rows: 11,
      gridSizePx: 70,
      baseTerrainId: 'terrain_dungeon_stone',
      terrainStrokes: [],
      gridTiles: [],
      props: [],
    }),
  },
];

const thumbnailCache = new Map<string, string>();

/**
 * Generates a cached crisp 56x56 visual thumbnail data URL for any AssetManifest entry.
 */
export function getAssetThumbnailUrl(assetId: string): string {
  const existing = thumbnailCache.get(assetId);
  if (existing) return existing;
  if (typeof document === 'undefined') return '';

  const asset = ASSET_MAP.get(assetId);
  if (!asset) return '';

  const size = 56;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  if (asset.category === 'terrain') {
    const tile = getProceduralTerrainTile(asset.id);
    ctx.drawImage(tile, 0, 0, size, size);
  } else if (asset.category === 'wall') {
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, size, size);
    drawStructureTile(ctx, asset, 4, 4, size - 8, 0);
  } else if (asset.category === 'prop') {
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, size, size);
    const maxDim = Math.max(asset.gridSize.w, asset.gridSize.h);
    const fitScale = maxDim >= 3 ? 0.34 : maxDim === 2 ? 0.48 : 0.78;
    drawPropAsset(ctx, asset, size / 2, size / 2, 56, 0, fitScale);
  }

  const url = c.toDataURL('image/png');
  thumbnailCache.set(assetId, url);
  return url;
}
