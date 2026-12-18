export type AssetCategory = 'terrain' | 'wall' | 'prop' | 'token' | 'sfx';

export interface AssetManifestEntry {
  id: string;
  name: string;
  category: AssetCategory;
  gridSize: { w: number; h: number };
  blocksLight: boolean;
  wallKind?: 'wall' | 'door' | 'window';
  defaultLightRadiusFt?: number;
  flicker?: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  patternType?:
    | 'stone'
    | 'grass'
    | 'wood'
    | 'dirt'
    | 'water'
    | 'lava'
    | 'sand'
    | 'marble'
    | 'wall_stone'
    | 'wall_timber'
    | 'door_wood'
    | 'window_stone'
    | 'bars_iron'
    | 'prop_table'
    | 'prop_chest'
    | 'prop_torch'
    | 'prop_campfire'
    | 'prop_pillar'
    | 'prop_tree'
    | 'prop_barrel'
    | 'prop_altar'
    | 'prop_bookshelf'
    | 'prop_trap'
    | 'prop_rug';
  license: 'CC0' | 'CC-BY-4.0' | 'Procedural-CC0';
  attribution?: string;
}
