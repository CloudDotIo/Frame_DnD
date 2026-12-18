import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Eye, Flame, Grid, Layers, RotateCcw, Sun, Users } from 'lucide-react';
import { ASSET_MAP } from '../../data/assetManifest';
import { getProceduralTerrainTile } from '../../engine/mapBaker';
import {
  applyRoomRectangleToProject,
  eraseAtPosition,
  placeStructureTileAt,
} from '../../engine/mapBuilderTools';
import type { MapBuilderProject, MapToken } from '../../types/dnd';

export type StudioTool = 'select' | 'room' | 'terrain' | 'wall' | 'prop' | 'erase';
export type ViewportShadingMode = 'wireframe' | 'solid' | 'material' | 'rendered';

interface MapBuilder3DViewportProps {
  project: MapBuilderProject;
  tokens: MapToken[];
  activeTool: StudioTool;
  selectedAssetId: string;
  roomFloorTerrainId: string;
  roomWallAssetId: string;
  roomAutoDoor: boolean;
  brushShape: 'circle' | 'square';
  brushRadius: number;
  rotationDeg: number;
  propScale: number;
  selectedPropId: string | null;
  onSelectProp: (id: string | null) => void;
  onUpdateProject: (updater: (p: MapBuilderProject) => MapBuilderProject) => void;
}

type CameraPreset = 'iso' | 'top' | 'front' | 'side' | 'hero';

/**
 * Creates a procedural tiled CanvasTexture from an asset ID for 3D walls / floors.
 */
function buildFloorCanvasTexture(project: MapBuilderProject): THREE.CanvasTexture {
  const width = Math.min(2048, project.cols * project.gridSizePx);
  const height = Math.min(2048, project.rows * project.gridSizePx);
  const scaleX = width / (project.cols * project.gridSizePx);
  const scaleY = height / (project.rows * project.gridSizePx);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scaleX, scaleY);

  const baseTile = getProceduralTerrainTile(project.baseTerrainId);
  const basePat = ctx.createPattern(baseTile, 'repeat');
  ctx.fillStyle = basePat ?? '#1f2430';
  ctx.fillRect(0, 0, project.cols * project.gridSizePx, project.rows * project.gridSizePx);

  for (const stroke of project.terrainStrokes) {
    const tile = getProceduralTerrainTile(stroke.terrainId);
    const pat = ctx.createPattern(tile, 'repeat');
    if (!pat) continue;
    ctx.fillStyle = pat;
    for (const pt of stroke.points) {
      ctx.beginPath();
      if (stroke.brushShape === 'square') {
        ctx.rect(
          pt.x - stroke.radiusPx,
          pt.y - stroke.radiusPx,
          stroke.radiusPx * 2,
          stroke.radiusPx * 2
        );
      } else {
        ctx.arc(pt.x, pt.y, stroke.radiusPx, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeMaterial(
  colorHex: string,
  shading: ViewportShadingMode,
  opts: {
    roughness?: number;
    metalness?: number;
    emissive?: string;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    map?: THREE.Texture;
  } = {}
): THREE.Material {
  if (shading === 'wireframe') {
    return new THREE.MeshBasicMaterial({
      color: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#d4af37'),
      wireframe: true,
      transparent: true,
      opacity: 0.78,
    });
  }

  if (shading === 'solid') {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8e96a6'),
      roughness: 0.72,
      metalness: 0.08,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
    });
  }

  return new THREE.MeshStandardMaterial({
    color: opts.map ? new THREE.Color('#ffffff') : new THREE.Color(colorHex),
    map: opts.map ?? null,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0.12,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity:
      shading === 'rendered'
        ? (opts.emissiveIntensity ?? 0)
        : (opts.emissiveIntensity ?? 0) * 0.45,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

function buildWallMeshGroup(
  patternType: string | undefined,
  primary: string,
  secondary: string,
  accent: string | undefined,
  shading: ViewportShadingMode
): THREE.Group {
  const g = new THREE.Group();

  if (patternType === 'door_wood') {
    // Stone doorframe pillars + wooden door slab + brass knob
    const stoneMat = makeMaterial('#4b5563', shading, { roughness: 0.9 });
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.24), stoneMat);
    leftPost.position.set(-0.42, 0.575, 0);
    leftPost.castShadow = true;
    leftPost.receiveShadow = true;

    const rightPost = leftPost.clone();
    rightPost.position.set(0.42, 0.575, 0);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.26), stoneMat);
    lintel.position.set(0, 1.06, 0);
    lintel.castShadow = true;

    const doorMat = makeMaterial(primary, shading, { roughness: 0.65 });
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.96, 0.1), doorMat);
    doorLeaf.position.set(0, 0.48, 0);
    doorLeaf.castShadow = true;
    doorLeaf.receiveShadow = true;

    const knobMat = makeMaterial(accent ?? '#d4af37', shading, { metalness: 0.8, roughness: 0.25 });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), knobMat);
    knob.position.set(0.24, 0.48, 0.08);
    const knobBack = knob.clone();
    knobBack.position.set(0.24, 0.48, -0.08);

    g.add(leftPost, rightPost, lintel, doorLeaf, knob, knobBack);
  } else if (patternType === 'window_stone') {
    const stoneMat = makeMaterial(secondary, shading, { roughness: 0.88 });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.32, 0.26), stoneMat);
    sill.position.set(0, 0.16, 0);
    sill.castShadow = true;
    sill.receiveShadow = true;

    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.26), stoneMat);
    topFrame.position.set(0, 1.06, 0);
    topFrame.castShadow = true;

    const glassMat = makeMaterial(primary, shading, {
      transparent: true,
      opacity: 0.42,
      emissive: '#38bdf8',
      emissiveIntensity: 0.35,
      roughness: 0.15,
    });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.64, 0.06), glassMat);
    glass.position.set(0, 0.64, 0);
    g.add(sill, topFrame, glass);
  } else if (patternType === 'bars_iron') {
    const ironMat = makeMaterial('#94a3b8', shading, { metalness: 0.78, roughness: 0.35 });
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.12, 8), ironMat);
      bar.position.set(i * 0.18, 0.56, 0);
      bar.castShadow = true;
      g.add(bar);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.08), ironMat);
    cross.position.set(0, 0.96, 0);
    g.add(cross);
  } else {
    // Solid Stone or Timber Architectural Wall with beveled cornice cap
    const bodyMat = makeMaterial(primary, shading, { roughness: 0.86 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.99, 1.12, 0.99), bodyMat);
    body.position.set(0, 0.56, 0);
    body.castShadow = true;
    body.receiveShadow = true;

    const capMat = makeMaterial(secondary, shading, { roughness: 0.75 });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.03, 0.09, 1.03), capMat);
    cap.position.set(0, 1.15, 0);
    cap.castShadow = true;
    cap.receiveShadow = true;

    g.add(body, cap);

    if (patternType === 'wall_timber') {
      const beamMat = makeMaterial(secondary, shading, { roughness: 0.8 });
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.01, 0.12, 1.01), beamMat);
      trim.position.set(0, 0.58, 0);
      g.add(trim);
    }
  }

  return g;
}

interface BuiltPropResult {
  group: THREE.Group;
  flickerLight?: { light: THREE.PointLight; baseIntensity: number; flame?: THREE.Object3D };
  spinCrystal?: THREE.Object3D;
}

function buildPropMeshGroup(
  patternType: string | undefined,
  primary: string,
  secondary: string,
  accent: string | undefined,
  shading: ViewportShadingMode,
  isSelected: boolean
): BuiltPropResult {
  const g = new THREE.Group();
  let flickerLight: BuiltPropResult['flickerLight'];
  let spinCrystal: THREE.Object3D | undefined;

  switch (patternType) {
    case 'prop_table': {
      const topMat = makeMaterial(primary, shading, { roughness: 0.68 });
      const legMat = makeMaterial(secondary, shading, { roughness: 0.78 });
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.1, 0.76), topMat);
      top.position.set(0, 0.48, 0);
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);
      [
        [-0.7, -0.28],
        [0.7, -0.28],
        [-0.7, 0.28],
        [0.7, 0.28],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.46, 0.09), legMat);
        leg.position.set(lx, 0.23, lz);
        leg.castShadow = true;
        g.add(leg);
      });
      break;
    }
    case 'prop_chest': {
      const woodMat = makeMaterial(primary, shading, { roughness: 0.65 });
      const brassMat = makeMaterial(accent ?? '#d4af37', shading, { metalness: 0.85, roughness: 0.25 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.44), woodMat);
      base.position.set(0, 0.17, 0);
      base.castShadow = true;
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.66, 12, 1, false, 0, Math.PI),
        woodMat
      );
      lid.rotation.z = Math.PI / 2;
      lid.position.set(0, 0.34, 0);
      lid.castShadow = true;
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.47), brassMat);
      clasp.position.set(0, 0.31, 0);
      g.add(base, lid, clasp);
      break;
    }
    case 'prop_torch': {
      const standMat = makeMaterial('#334155', shading, { metalness: 0.65, roughness: 0.45 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.82, 8), standMat);
      pole.position.set(0, 0.41, 0);
      pole.castShadow = true;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.06, 0.14, 10), standMat);
      bowl.position.set(0, 0.82, 0);
      const flameMat = makeMaterial('#f59e0b', shading, {
        emissive: '#fbbf24',
        emissiveIntensity: 2.2,
      });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 8), flameMat);
      flame.position.set(0, 0.98, 0);
      g.add(pole, bowl, flame);

      if (shading === 'rendered' || shading === 'material') {
        const ptLight = new THREE.PointLight('#ff9d2e', shading === 'rendered' ? 5.5 : 1.4, 7.5, 1.5);
        ptLight.position.set(0, 1.12, 0);
        if (shading === 'rendered') {
          ptLight.castShadow = true;
          ptLight.shadow.mapSize.set(256, 256);
        }
        g.add(ptLight);
        flickerLight = { light: ptLight, baseIntensity: ptLight.intensity, flame };
      }
      break;
    }
    case 'prop_campfire': {
      const logMat = makeMaterial(secondary, shading, { roughness: 0.92 });
      const stoneMat = makeMaterial('#525b6e', shading, { roughness: 0.9 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), stoneMat);
        rock.position.set(Math.cos(a) * 0.34, 0.06, Math.sin(a) * 0.34);
        g.add(rock);
      }
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.56, 7), logMat);
        log.rotation.z = Math.PI / 2 - 0.25;
        log.rotation.y = (i * Math.PI) / 3;
        log.position.set(0, 0.1, 0);
        g.add(log);
      }
      const flameMat = makeMaterial('#f97316', shading, {
        emissive: '#fb923c',
        emissiveIntensity: 2.5,
      });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 8), flameMat);
      flame.position.set(0, 0.28, 0);
      g.add(flame);

      if (shading === 'rendered' || shading === 'material') {
        const ptLight = new THREE.PointLight('#ff7b1c', shading === 'rendered' ? 7.5 : 1.8, 10, 1.4);
        ptLight.position.set(0, 0.68, 0);
        if (shading === 'rendered') {
          ptLight.castShadow = true;
          ptLight.shadow.mapSize.set(256, 256);
        }
        g.add(ptLight);
        flickerLight = { light: ptLight, baseIntensity: ptLight.intensity, flame };
      }
      break;
    }
    case 'prop_pillar': {
      const stoneMat = makeMaterial(primary, shading, { roughness: 0.85 });
      const capMat = makeMaterial(secondary, shading, { roughness: 0.8 });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), capMat);
      plinth.position.set(0, 0.07, 0);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 1.15, 12), stoneMat);
      shaft.position.set(0, 0.71, 0);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      const capital = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), capMat);
      capital.position.set(0, 1.32, 0);
      capital.castShadow = true;
      g.add(plinth, shaft, capital);
      break;
    }
    case 'prop_tree': {
      const trunkMat = makeMaterial('#5c3d24', shading, { roughness: 0.92 });
      const leafMat = makeMaterial(primary, shading, { roughness: 0.82 });
      const leafLightMat = makeMaterial(accent ?? '#4d8a55', shading, { roughness: 0.8 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.05, 8), trunkMat);
      trunk.position.set(0, 0.52, 0);
      trunk.castShadow = true;
      const crown1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 1), leafMat);
      crown1.position.set(0, 1.48, 0);
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.54, 1), leafLightMat);
      crown2.position.set(0.32, 1.72, 0.18);
      crown2.castShadow = true;
      const crown3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), leafMat);
      crown3.position.set(-0.34, 1.62, -0.2);
      crown3.castShadow = true;
      g.add(trunk, crown1, crown2, crown3);
      break;
    }
    case 'prop_barrel': {
      const woodMat = makeMaterial(primary, shading, { roughness: 0.72 });
      const hoopMat = makeMaterial('#64748b', shading, { metalness: 0.7, roughness: 0.35 });
      [
        [-0.16, -0.1, 0.52],
        [0.18, 0.14, 0.46],
      ].forEach(([bx, bz, h]) => {
        const cask = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, h, 10), woodMat);
        cask.position.set(bx, h / 2, bz);
        cask.castShadow = true;
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.015, 6, 12), hoopMat);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(bx, h * 0.72, bz);
        g.add(cask, hoop);
      });
      break;
    }
    case 'prop_altar': {
      const darkMat = makeMaterial(secondary, shading, { roughness: 0.6, metalness: 0.2 });
      const slabMat = makeMaterial(primary, shading, { roughness: 0.5 });
      const runeMat = makeMaterial(accent ?? '#2dd4bf', shading, {
        emissive: '#2dd4bf',
        emissiveIntensity: 1.9,
        roughness: 0.2,
      });
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 0.92), darkMat);
      step.position.set(0, 0.08, 0);
      step.receiveShadow = true;
      const altar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.54, 0.62), slabMat);
      altar.position.set(0, 0.43, 0);
      altar.castShadow = true;
      altar.receiveShadow = true;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), runeMat);
      crystal.position.set(0, 1.08, 0);
      spinCrystal = crystal;
      g.add(step, altar, crystal);

      if (shading === 'rendered' || shading === 'material') {
        const pt = new THREE.PointLight('#2dd4bf', shading === 'rendered' ? 5.0 : 1.5, 7, 1.6);
        pt.position.set(0, 1.15, 0);
        g.add(pt);
      }
      break;
    }
    case 'prop_bookshelf': {
      const woodMat = makeMaterial(primary, shading, { roughness: 0.74 });
      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.12, 0.36), woodMat);
      cabinet.position.set(0, 0.56, 0);
      cabinet.castShadow = true;
      g.add(cabinet);
      const bookColors = ['#b91c1c', '#1d4ed8', '#15803d', '#d4af37', '#7e22ce'];
      for (let row = 0; row < 3; row++) {
        for (let b = 0; b < 7; b++) {
          const bMat = makeMaterial(bookColors[(row + b) % bookColors.length], shading, { roughness: 0.6 });
          const book = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.24, 0.24), bMat);
          book.position.set(-0.62 + b * 0.2, 0.22 + row * 0.32, 0.08);
          g.add(book);
        }
      }
      break;
    }
    case 'prop_trap': {
      const metalMat = makeMaterial('#94a3b8', shading, { metalness: 0.8, roughness: 0.3 });
      const plateMat = makeMaterial('#e11d48', shading, { emissive: '#e11d48', emissiveIntensity: 0.4 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 14), metalMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.035, 0);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 10), plateMat);
      plate.position.set(0, 0.02, 0);
      g.add(ring, plate);
      break;
    }
    case 'prop_rug': {
      const rugMat = makeMaterial(primary, shading, { roughness: 0.95 });
      const trimMat = makeMaterial(accent ?? '#d4af37', shading, { roughness: 0.7 });
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.018, 1.74), trimMat);
      trim.position.set(0, 0.01, 0);
      trim.receiveShadow = true;
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.022, 1.58), rugMat);
      body.position.set(0, 0.014, 0);
      body.receiveShadow = true;
      g.add(trim, body);
      break;
    }
    default: {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.6, 0.6),
        makeMaterial(primary, shading)
      );
      fallback.position.set(0, 0.3, 0);
      fallback.castShadow = true;
      g.add(fallback);
    }
  }

  // Blender-style glowing selection outline ring around selected 3D object!
  if (isSelected) {
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 28),
      new THREE.MeshBasicMaterial({ color: '#d4af37', side: THREE.DoubleSide })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.set(0, 0.04, 0);
    g.add(selRing);
  }

  return { group: g, flickerLight, spinCrystal };
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      });
    }
  });
}

export const MapBuilder3DViewport: React.FC<MapBuilder3DViewportProps> = ({
  project,
  tokens,
  activeTool,
  selectedAssetId,
  roomFloorTerrainId,
  roomWallAssetId,
  roomAutoDoor,
  brushShape,
  brushRadius,
  rotationDeg,
  propScale,
  selectedPropId,
  onSelectProp,
  onUpdateProject,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const perspCamRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoCamRef = useRef<THREE.OrthographicCamera | null>(null);
  const activeCamRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const ghostMeshRef = useRef<THREE.Mesh | null>(null);
  const floorPlaneRef = useRef<THREE.Mesh | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const flickerLightsRef = useRef<Array<{ light: THREE.PointLight; baseIntensity: number; flame?: THREE.Object3D }>>([]);
  const spinCrystalsRef = useRef<THREE.Object3D[]>([]);
  const roomDragStartRef = useRef<{ col: number; row: number } | null>(null);
  const isPainting3DRef = useRef(false);
  const lastPaintedCellRef = useRef<string | null>(null);

  const [shading, setShading] = useState<ViewportShadingMode>('rendered');
  const [isOrtho, setIsOrtho] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showTokens, setShowTokens] = useState(true);
  const [cameraLabel, setCameraLabel] = useState('Perspektive');
  const [webglError, setWebglError] = useState<string | null>(null);
  const [gizmoAngles, setGizmoAngles] = useState({ yaw: 0.78, pitch: 0.65 });

  // Latest props ref for event listeners without recreating WebGL context
  const latestRef = useRef({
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
    onSelectProp,
    onUpdateProject,
  });

  useEffect(() => {
    latestRef.current = {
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
      onSelectProp,
      onUpdateProject,
    };
  });

  const snapCameraTo = (preset: CameraPreset) => {
    const cam = activeCamRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;
    const maxSpan = Math.max(project.cols, project.rows);

    if (preset === 'top') {
      cam.position.set(0, maxSpan * 1.15, 0.01);
      controls.target.set(0, 0, 0);
      setCameraLabel('Oben (Numpad 7)');
    } else if (preset === 'front') {
      cam.position.set(0, maxSpan * 0.34, maxSpan * 1.12);
      controls.target.set(0, 0.5, 0);
      setCameraLabel('Vorne (Numpad 1)');
    } else if (preset === 'side') {
      cam.position.set(maxSpan * 1.12, maxSpan * 0.34, 0);
      controls.target.set(0, 0.5, 0);
      setCameraLabel('Seite (Numpad 3)');
    } else if (preset === 'hero') {
      // Miniature 5ft eye-level inside the dungeon!
      cam.position.set(-project.cols * 0.18, 0.92, 0.4);
      controls.target.set(project.cols * 0.25, 0.65, 0);
      setCameraLabel('Helden-Sicht (5 ft)');
    } else {
      cam.position.set(maxSpan * 0.68, maxSpan * 0.72, maxSpan * 0.78);
      controls.target.set(0, 0, 0);
      setCameraLabel(isOrtho ? 'Orthografisch' : 'Perspektive');
    }
    controls.update();
  };

  const toggleProjection = () => {
    const mount = mountRef.current;
    const controls = controlsRef.current;
    const persp = perspCamRef.current;
    const ortho = orthoCamRef.current;
    if (!mount || !controls || !persp || !ortho) return;

    const nextOrtho = !isOrtho;
    const currentCam = nextOrtho ? persp : ortho;
    const nextCam = nextOrtho ? ortho : persp;

    nextCam.position.copy(currentCam.position);
    nextCam.quaternion.copy(currentCam.quaternion);

    if (nextOrtho) {
      const dist = currentCam.position.distanceTo(controls.target);
      const aspect = Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight);
      const frustumH = dist * 0.85;
      ortho.left = (-frustumH * aspect) / 2;
      ortho.right = (frustumH * aspect) / 2;
      ortho.top = frustumH / 2;
      ortho.bottom = -frustumH / 2;
      ortho.zoom = 1;
      ortho.updateProjectionMatrix();
    }

    activeCamRef.current = nextCam;
    controls.object = nextCam;
    controls.update();
    setIsOrtho(nextOrtho);
    setCameraLabel(nextOrtho ? 'Orthografisch (5)' : 'Perspektive (5)');
  };

  // Blender Numpad & Viewport Shortcuts (1 Front, 3 Side, 7 Top, 5 Persp/Ortho, F Frame)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === '1') snapCameraTo('front');
      else if (e.key === '3') snapCameraTo('side');
      else if (e.key === '7') snapCameraTo('top');
      else if (e.key === '5') toggleProjection();
      else if (e.key.toLowerCase() === 'f') snapCameraTo('iso');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 1. Initialize Three.js WebGLRenderer, Scene, Cameras, OrbitControls, and Animation Loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebGL-Kontext nicht verfügbar.';
      queueMicrotask(() => setWebglError(msg));
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 480);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#13161f');
    sceneRef.current = scene;

    const aspect = (container.clientWidth || 640) / Math.max(1, container.clientHeight || 480);
    const perspCam = new THREE.PerspectiveCamera(44, aspect, 0.1, 140);
    perspCam.position.set(11.5, 12.2, 13.5);
    perspCamRef.current = perspCam;

    const orthoCam = new THREE.OrthographicCamera(-10 * aspect, 10 * aspect, 10, -10, 0.1, 140);
    orthoCam.position.copy(perspCam.position);
    orthoCamRef.current = orthoCam;
    activeCamRef.current = perspCam;

    const controls = new OrbitControls(perspCam, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 2.2;
    controls.maxDistance = 42;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Blender-style infinite floor grid & crisp world axes
    const gridHelper = new THREE.GridHelper(44, 44, '#5a4d2c', '#262b38');
    gridHelper.position.y = -0.02;
    scene.add(gridHelper);
    gridHelperRef.current = gridHelper;

    // Glowing X (Red) and Z (Green) Blender floor center axis lines
    const xLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-22, -0.01, 0), new THREE.Vector3(22, -0.01, 0)]),
      new THREE.LineBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.42 })
    );
    const zLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.01, -22), new THREE.Vector3(0, -0.01, 22)]),
      new THREE.LineBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.42 })
    );
    scene.add(xLine, zLine);

    // Dynamic Map Content Group
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    // Invisible Raycast Plane at Y = 0 for crisp 3D editing
    const rayPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    rayPlane.rotation.x = -Math.PI / 2;
    scene.add(rayPlane);
    floorPlaneRef.current = rayPlane;

    // Glowing 3D Snap Cursor Ghost Box
    const ghostMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.25, 1),
      new THREE.MeshBasicMaterial({ color: '#2dd4bf', wireframe: true, transparent: true, opacity: 0.9 })
    );
    ghostMesh.visible = false;
    scene.add(ghostMesh);
    ghostMeshRef.current = ghostMesh;

    // ResizeObserver for crisp resizing during Split-View toggles
    const resizeObs = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      renderer.setSize(w, h);
      const a = w / h;
      perspCam.aspect = a;
      perspCam.updateProjectionMatrix();
      const frustumH = orthoCam.top - orthoCam.bottom;
      orthoCam.left = (-frustumH * a) / 2;
      orthoCam.right = (frustumH * a) / 2;
      orthoCam.updateProjectionMatrix();
    });
    resizeObs.observe(container);

    // Raycaster & Pointer Interactions for 3D Direct Editing
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const hitFloorCell = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      const cam = activeCamRef.current;
      if (!cam) return null;
      raycaster.setFromCamera(pointerNdc, cam);
      const hits = raycaster.intersectObject(rayPlane);
      if (hits.length === 0) return null;
      const p = hits[0].point;
      const curProj = latestRef.current.project;
      const col = Math.floor(p.x + curProj.cols / 2);
      const row = Math.floor(p.z + curProj.rows / 2);
      const worldX = (p.x + curProj.cols / 2) * curProj.gridSizePx;
      const worldY = (p.z + curProj.rows / 2) * curProj.gridSizePx;
      return { point: p, col, row, worldX, worldY };
    };

    const onPointerDown = (ev: PointerEvent) => {
      const st = latestRef.current;
      // Middle-click, Right-click, or Alt+Left always belong to Blender Orbit/Pan
      if (ev.button !== 0 || ev.altKey) return;

      if (st.activeTool === 'select') {
        // Raycast against placed 3D prop meshes for Blender-style selection!
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        const cam = activeCamRef.current;
        if (!cam) return;
        raycaster.setFromCamera(pointerNdc, cam);
        const hits = raycaster.intersectObjects(dynamicGroup.children, true);
        let foundPropId: string | null = null;
        for (const h of hits) {
          let cur: THREE.Object3D | null = h.object;
          while (cur) {
            if (cur.userData?.propId) {
              foundPropId = cur.userData.propId as string;
              break;
            }
            cur = cur.parent;
          }
          if (foundPropId) break;
        }
        st.onSelectProp(foundPropId);
        return;
      }

      const hit = hitFloorCell(ev);
      if (!hit) return;
      if (hit.col < 0 || hit.col >= st.project.cols || hit.row < 0 || hit.row >= st.project.rows) return;

      // Temporarily lock orbit during active 3D painting / room dragging
      controls.enabled = false;
      isPainting3DRef.current = true;

      if (st.activeTool === 'room') {
        roomDragStartRef.current = { col: hit.col, row: hit.row };
      } else if (st.activeTool === 'wall') {
        lastPaintedCellRef.current = `${hit.col},${hit.row}`;
        st.onUpdateProject((p) => placeStructureTileAt(p, hit.col, hit.row, st.selectedAssetId, st.rotationDeg));
      } else if (st.activeTool === 'prop') {
        const asset = ASSET_MAP.get(st.selectedAssetId);
        const gs = st.project.gridSizePx;
        const sx = Math.round(hit.worldX / (gs / 2)) * (gs / 2);
        const sy = Math.round(hit.worldY / (gs / 2)) * (gs / 2);
        const newId = `pr3d_${Date.now()}`;
        st.onUpdateProject((p) => ({
          ...p,
          props: [
            ...p.props,
            {
              id: newId,
              assetId: st.selectedAssetId,
              x: sx,
              y: sy,
              rotationDeg: st.rotationDeg,
              scale: st.propScale,
              zIndex: asset?.patternType === 'prop_rug' ? 1 : 3,
              castsLightFt: asset?.defaultLightRadiusFt,
            },
          ],
        }));
        st.onSelectProp(newId);
      } else if (st.activeTool === 'terrain') {
        st.onUpdateProject((p) => ({
          ...p,
          terrainStrokes: [
            ...p.terrainStrokes,
            {
              id: `ts3d_${Date.now()}`,
              terrainId: st.selectedAssetId,
              brushShape: st.brushShape,
              radiusPx: st.brushRadius,
              points: [{ x: hit.worldX, y: hit.worldY }],
            },
          ],
        }));
      } else if (st.activeTool === 'erase') {
        st.onUpdateProject((p) => eraseAtPosition(p, hit.worldX, hit.worldY));
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const st = latestRef.current;
      const hit = hitFloorCell(ev);
      if (!hit || st.activeTool === 'select') {
        ghostMesh.visible = false;
        return;
      }

      const inBounds =
        hit.col >= 0 && hit.col < st.project.cols && hit.row >= 0 && hit.row < st.project.rows;
      ghostMesh.visible = inBounds;
      if (!inBounds) return;

      if (st.activeTool === 'room' && roomDragStartRef.current) {
        const sc = roomDragStartRef.current;
        const minC = Math.min(sc.col, hit.col);
        const maxC = Math.max(sc.col, hit.col);
        const minR = Math.min(sc.row, hit.row);
        const maxR = Math.max(sc.row, hit.row);
        const w = maxC - minC + 1;
        const d = maxR - minR + 1;
        ghostMesh.scale.set(w, 4.6, d);
        ghostMesh.position.set(
          (minC + maxC + 1) / 2 - st.project.cols / 2,
          0.58,
          (minR + maxR + 1) / 2 - st.project.rows / 2
        );
        return;
      }

      // Single-cell 3D preview cursor
      const cx = hit.col - st.project.cols / 2 + 0.5;
      const cz = hit.row - st.project.rows / 2 + 0.5;
      ghostMesh.scale.set(1, st.activeTool === 'wall' ? 4.6 : 1, 1);
      ghostMesh.position.set(cx, st.activeTool === 'wall' ? 0.58 : 0.14, cz);
      (ghostMesh.material as THREE.MeshBasicMaterial).color.set(
        st.activeTool === 'erase' ? '#e11d48' : st.activeTool === 'prop' ? '#d4af37' : '#2dd4bf'
      );

      if (isPainting3DRef.current) {
        const cellKey = `${hit.col},${hit.row}`;
        if (st.activeTool === 'wall' && lastPaintedCellRef.current !== cellKey) {
          lastPaintedCellRef.current = cellKey;
          st.onUpdateProject((p) => placeStructureTileAt(p, hit.col, hit.row, st.selectedAssetId, st.rotationDeg));
        } else if (st.activeTool === 'erase' && lastPaintedCellRef.current !== cellKey) {
          lastPaintedCellRef.current = cellKey;
          st.onUpdateProject((p) => eraseAtPosition(p, hit.worldX, hit.worldY));
        }
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const st = latestRef.current;
      if (st.activeTool === 'room' && roomDragStartRef.current) {
        const hit = hitFloorCell(ev);
        if (hit) {
          const start = roomDragStartRef.current;
          st.onUpdateProject((p) =>
            applyRoomRectangleToProject(p, start.col, start.row, hit.col, hit.row, {
              floorTerrainId: st.roomFloorTerrainId,
              wallAssetId: st.roomWallAssetId,
              autoDoor: st.roomAutoDoor,
            })
          );
        }
        roomDragStartRef.current = null;
      }
      isPainting3DRef.current = false;
      lastPaintedCellRef.current = null;
      controls.enabled = true;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // 60 FPS Animation Loop with flickering torch/campfire flames & rotating arcane crystal!
    let rafId = 0;
    let frameCounter = 0;
    const animate = (timeMs: number) => {
      controls.update();

      const t = timeMs * 0.005;
      for (let i = 0; i < flickerLightsRef.current.length; i++) {
        const fl = flickerLightsRef.current[i];
        const wave = 1 + Math.sin(t * 2.2 + i * 1.7) * 0.14 + Math.cos(t * 4.5 + i) * 0.07;
        fl.light.intensity = fl.baseIntensity * wave;
        if (fl.flame) {
          fl.flame.scale.set(1, 0.92 + Math.sin(t * 3.1 + i) * 0.16, 1);
        }
      }
      for (const crystal of spinCrystalsRef.current) {
        crystal.rotation.y = timeMs * 0.0014;
        crystal.position.y = 1.08 + Math.sin(timeMs * 0.003) * 0.06;
      }

      // Sync Blender Axis Gizmo orientation cleanly every 4 frames
      frameCounter++;
      if (frameCounter % 4 === 0 && activeCamRef.current) {
        const dir = new THREE.Vector3();
        activeCamRef.current.getWorldDirection(dir);
        const yaw = Math.atan2(dir.x, dir.z);
        const pitch = Math.asin(Math.max(-0.99, Math.min(0.99, dir.y)));
        setGizmoAngles({ yaw, pitch });
      }

      if (activeCamRef.current) {
        renderer.render(scene, activeCamRef.current);
      }
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, []);

  // 2. Rebuild 3D Scene Geometry & Lighting whenever Project, Shading Mode, Tokens, or Selection changes
  useEffect(() => {
    const scene = sceneRef.current;
    const group = dynamicGroupRef.current;
    if (!scene || !group) return;

    // Cleanly dispose old map geometry
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObject3D(child);
    }
    flickerLightsRef.current = [];
    spinCrystalsRef.current = [];

    if (gridHelperRef.current) {
      gridHelperRef.current.visible = showGrid;
    }

    // Scene Background & Atmospheric Lighting by Blender Shading Mode
    if (shading === 'rendered') {
      scene.background = new THREE.Color('#0a0c12');
      scene.fog = new THREE.FogExp2('#0a0c12', 0.018);
      const hemi = new THREE.HemisphereLight('#8ea4c8', '#252136', 0.95);
      const moonDir = new THREE.DirectionalLight('#c7d7f4', 1.05);
      moonDir.position.set(10, 18, 9);
      moonDir.castShadow = true;
      moonDir.shadow.mapSize.set(1024, 1024);
      moonDir.shadow.camera.left = -14;
      moonDir.shadow.camera.right = 14;
      moonDir.shadow.camera.top = 14;
      moonDir.shadow.camera.bottom = -14;
      group.add(hemi, moonDir);
    } else if (shading === 'solid') {
      scene.background = new THREE.Color('#23262e');
      scene.fog = null;
      const amb = new THREE.AmbientLight('#ffffff', 0.55);
      const key = new THREE.DirectionalLight('#fff5e6', 1.1);
      key.position.set(10, 16, 12);
      key.castShadow = true;
      const rim = new THREE.DirectionalLight('#93c5fd', 0.5);
      rim.position.set(-10, 8, -10);
      group.add(amb, key, rim);
    } else if (shading === 'material') {
      scene.background = new THREE.Color('#1a1f2b');
      scene.fog = null;
      const amb = new THREE.AmbientLight('#ffffff', 0.92);
      const key = new THREE.DirectionalLight('#fffbf0', 0.95);
      key.position.set(8, 16, 10);
      key.castShadow = true;
      group.add(amb, key);
    } else {
      // Wireframe
      scene.background = new THREE.Color('#0c0f16');
      scene.fog = null;
    }

    // Layer 1: Tactile 3D Floor Board with Procedural Terrain Canvas Texture
    const floorTex = shading === 'material' || shading === 'rendered' ? buildFloorCanvasTexture(project) : undefined;
    const floorMat = makeMaterial('#242934', shading, {
      map: floorTex,
      roughness: 0.9,
      metalness: 0.05,
    });
    const plinthMat = makeMaterial('#141720', shading, { roughness: 0.9 });
    const floorBoard = new THREE.Mesh(
      new THREE.BoxGeometry(project.cols, 0.24, project.rows),
      [plinthMat, plinthMat, floorMat, plinthMat, plinthMat, plinthMat]
    );
    floorBoard.position.set(0, -0.12, 0);
    floorBoard.receiveShadow = true;
    group.add(floorBoard);

    // Subtle Brass Trim Frame around the Tabletop Board
    const borderEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(project.cols + 0.02, 0.26, project.rows + 0.02)),
      new THREE.LineBasicMaterial({ color: '#d4af37', transparent: true, opacity: 0.45 })
    );
    borderEdges.position.set(0, -0.12, 0);
    group.add(borderEdges);

    // Layer 2: Extruded 3D Smart Walls, Doors, Windows & Iron Bars
    for (const tile of project.gridTiles) {
      const asset = ASSET_MAP.get(tile.assetId);
      if (!asset) continue;
      const wallGroup = buildWallMeshGroup(
        asset.patternType,
        asset.primaryColor,
        asset.secondaryColor,
        asset.accentColor,
        shading
      );
      wallGroup.position.set(
        tile.col - project.cols / 2 + 0.5,
        0,
        tile.row - project.rows / 2 + 0.5
      );
      wallGroup.rotation.y = -(tile.rotationDeg * Math.PI) / 180;
      group.add(wallGroup);
    }

    // Layer 3: Sculpted 3D Props with Dynamic Torch/Campfire Point Lights & Selection Ring
    const gs = project.gridSizePx;
    for (const prop of project.props) {
      const asset = ASSET_MAP.get(prop.assetId);
      if (!asset) continue;
      const built = buildPropMeshGroup(
        asset.patternType,
        asset.primaryColor,
        asset.secondaryColor,
        asset.accentColor,
        shading,
        prop.id === selectedPropId
      );
      const wx = prop.x / gs - project.cols / 2;
      const wz = prop.y / gs - project.rows / 2;
      built.group.position.set(wx, 0, wz);
      built.group.rotation.y = -(prop.rotationDeg * Math.PI) / 180;
      built.group.scale.setScalar(prop.scale);
      built.group.userData = { propId: prop.id };
      group.add(built.group);

      if (built.flickerLight) flickerLightsRef.current.push(built.flickerLight);
      if (built.spinCrystal) spinCrystalsRef.current.push(built.spinCrystal);
    }

    // Optional Live Tabletop 3D Miniatures (Party & Monsters from VTT!)
    if (showTokens) {
      for (const tok of tokens) {
        const wx = tok.x / gs - project.cols / 2;
        const wz = tok.y / gs - project.rows / 2;
        if (Math.abs(wx) > project.cols / 2 + 1 || Math.abs(wz) > project.rows / 2 + 1) continue;

        const pawn = new THREE.Group();
        const baseRadius = tok.sizeCells * 0.38;
        const baseMat = makeMaterial('#d4af37', shading, { metalness: 0.78, roughness: 0.3 });
        const bodyMat = makeMaterial(tok.color, shading, { roughness: 0.45, metalness: 0.15 });

        const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(baseRadius, baseRadius * 1.06, 0.08, 18), baseMat);
        baseDisc.position.set(0, 0.04, 0);
        baseDisc.castShadow = true;

        const torso = new THREE.Mesh(
          new THREE.CylinderGeometry(baseRadius * 0.42, baseRadius * 0.62, 0.56 * tok.sizeCells, 12),
          bodyMat
        );
        torso.position.set(0, 0.08 + 0.28 * tok.sizeCells, 0);
        torso.castShadow = true;

        const head = new THREE.Mesh(new THREE.SphereGeometry(baseRadius * 0.36, 12, 12), bodyMat);
        head.position.set(0, 0.08 + 0.68 * tok.sizeCells, 0);
        head.castShadow = true;

        pawn.add(baseDisc, torso, head);
        pawn.position.set(wx, 0, wz);
        group.add(pawn);
      }
    }
  }, [project, shading, showGrid, showTokens, tokens, selectedPropId]);

  if (webglError) {
    return (
      <div className="canvas-viewport flex flex-col items-center justify-center gap-2" style={{ padding: 24, textAlign: 'center' }}>
        <Box size={32} className="text-brass" />
        <strong>3D-WebGL-Ansicht konnte nicht gestartet werden</strong>
        <span className="text-xs text-muted">{webglError} — wechsle einfach zurück in die 2D-Ansicht.</span>
      </div>
    );
  }

  // Project live 3D axis directions for Blender-style Axis Gizmo HUD
  const cosY = Math.cos(gizmoAngles.yaw);
  const sinY = Math.sin(gizmoAngles.yaw);
  const sinP = Math.sin(gizmoAngles.pitch);
  const gx = { x: cosY * 22, y: sinY * sinP * 22 };
  const gz = { x: -sinY * 22, y: cosY * sinP * 22 };
  const gy = { x: 0, y: -Math.cos(gizmoAngles.pitch) * 22 };

  return (
    <div className="canvas-viewport" style={{ position: 'relative' }} id="map-builder-3d-viewport">
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      {/* TOP-LEFT BLENDER-STYLE VIEWPORT OVERLAY INFO */}
      <div
        className="text-xs"
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          padding: '6px 10px',
          borderRadius: 8,
          background: 'rgba(14, 16, 21, 0.84)',
          backdropFilter: 'blur(6px)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          pointerEvents: 'none',
        }}
      >
        <div className="font-mono text-brass" style={{ fontWeight: 700 }}>
          3D Viewport · {cameraLabel}
        </div>
        <div className="text-muted" style={{ fontSize: 11 }}>
          {activeTool === 'select'
            ? 'Ziehen = Orbit · Rechtsklick = Schwenken · Klick = Prop wählen'
            : 'Linksklick = direkt in 3D bauen · Rechtsklick/Alt = Orbit & Pan'}
        </div>
      </div>

      {/* TOP-RIGHT BLENDER VIEWPORT SHADING SPHERES & DISPLAY TOGGLES */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          right: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 7px',
          borderRadius: 99,
          background: 'rgba(14, 16, 21, 0.88)',
          backdropFilter: 'blur(8px)',
          border: '1px solid var(--border-hover)',
        }}
      >
        {(
          [
            ['wireframe', 'Wireframe (Gitter)', <Grid size={13} key="w" />],
            ['solid', 'Solid (Blender Clay)', <Box size={13} key="s" />],
            ['material', 'Material Preview', <Sun size={13} key="m" />],
            ['rendered', 'Rendered (Dungeon-Licht)', <Flame size={13} key="r" />],
          ] as const
        ).map(([mode, title, icon]) => (
          <button
            key={mode}
            id={`shading-${mode}-btn`}
            type="button"
            className={`btn btn-xs ${shading === mode ? 'btn-primary' : 'btn-ghost'}`}
            style={{ borderRadius: 99, padding: '4px 8px' }}
            onClick={() => setShading(mode)}
            title={title}
          >
            {icon}
          </button>
        ))}

        <span style={{ width: 1, height: 16, background: 'var(--border-subtle)' }} />

        <button
          type="button"
          className={`btn btn-xs ${showGrid ? 'btn-arcane' : 'btn-ghost'}`}
          style={{ borderRadius: 99 }}
          onClick={() => setShowGrid(!showGrid)}
          title="Blender Bodenraster ein/aus"
        >
          <Layers size={12} />
        </button>
        <button
          type="button"
          className={`btn btn-xs ${showTokens ? 'btn-arcane' : 'btn-ghost'}`}
          style={{ borderRadius: 99 }}
          onClick={() => setShowTokens(!showTokens)}
          title="3D-Miniaturen (Party & Monster) ein/aus"
        >
          <Users size={12} />
        </button>
      </div>

      {/* INTERACTIVE BLENDER-STYLE AXIS GIZMO (Click X / Y / Z / Iso / Hero View!) */}
      <div
        style={{
          position: 'absolute',
          top: 52,
          right: 12,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <div
          style={{
            width: 78,
            height: 78,
            borderRadius: '50%',
            background: 'rgba(14, 16, 21, 0.78)',
            border: '1px solid var(--border-subtle)',
            position: 'relative',
          }}
          title="Blender Achsen-Gizmo (Klick richtet Kamera aus)"
        >
          <svg viewBox="-38 -38 76 76" style={{ width: '100%', height: '100%' }}>
            <line x1="0" y1="0" x2={gx.x} y2={gx.y} stroke="#e11d48" strokeWidth="2.2" />
            <line x1="0" y1="0" x2={gy.x} y2={gy.y} stroke="#38bdf8" strokeWidth="2.2" />
            <line x1="0" y1="0" x2={gz.x} y2={gz.y} stroke="#10b981" strokeWidth="2.2" />
            <g style={{ cursor: 'pointer' }} onClick={() => snapCameraTo('side')}>
              <circle cx={gx.x} cy={gx.y} r="7" fill="#e11d48" />
              <text x={gx.x} y={gx.y + 3.2} textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">
                X
              </text>
            </g>
            <g style={{ cursor: 'pointer' }} onClick={() => snapCameraTo('top')}>
              <circle cx={gy.x} cy={gy.y} r="7" fill="#38bdf8" />
              <text x={gy.x} y={gy.y + 3.2} textAnchor="middle" fontSize="9" fontWeight="700" fill="#0e1015">
                Z
              </text>
            </g>
            <g style={{ cursor: 'pointer' }} onClick={() => snapCameraTo('front')}>
              <circle cx={gz.x} cy={gz.y} r="7" fill="#10b981" />
              <text x={gz.x} y={gz.y + 3.2} textAnchor="middle" fontSize="9" fontWeight="700" fill="#0e1015">
                Y
              </text>
            </g>
          </svg>
        </div>

        {/* Blender Quick Camera Presets (Numpad 7 / 1 / 3 / 5 / Eye-Level) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            background: 'rgba(14, 16, 21, 0.82)',
            padding: 4,
            borderRadius: 8,
            border: '1px solid var(--border-subtle)',
          }}
        >
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => snapCameraTo('iso')} title="Standard 3D-Perspektive (F)">
            <RotateCcw size={11} /> Iso
          </button>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => snapCameraTo('top')} title="Draufsicht (Taste 7)">
            Top
          </button>
          <button type="button" className="btn btn-xs btn-ghost" onClick={toggleProjection} title="Perspektive / Orthografisch (Taste 5)">
            {isOrtho ? 'Ortho' : 'Persp'}
          </button>
          <button
            id="camera-hero-eye-btn"
            type="button"
            className="btn btn-xs btn-arcane"
            onClick={() => snapCameraTo('hero')}
            title="Kamera auf Augenhöhe (5 ft) in den Dungeon absenken"
          >
            <Eye size={11} /> Helden
          </button>
        </div>
      </div>
    </div>
  );
};
