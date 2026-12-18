import type { LightWall } from '../types/dnd';

export interface Point2D {
  x: number;
  y: number;
}

export interface RectBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SegmentItem {
  wall: LightWall;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function rectsOverlap(a: RectBounds, b: SegmentItem): boolean {
  return !(b.maxX < a.x || b.minX > a.x + a.w || b.maxY < a.y || b.minY > a.y + a.h);
}

/**
 * Spatial Partitioning Quadtree for high-FPS 2D Dynamic Lighting Raycasting.
 */
export class WallQuadtree {
  private bounds: RectBounds;
  private capacity: number;
  private maxDepth: number;
  private depth: number;
  private items: SegmentItem[] = [];
  private children: WallQuadtree[] | null = null;

  constructor(bounds: RectBounds, capacity = 8, maxDepth = 6, depth = 0) {
    this.bounds = bounds;
    this.capacity = capacity;
    this.maxDepth = maxDepth;
    this.depth = depth;
  }

  insert(wall: LightWall): void {
    // Open doors and windows do not block vision / light rays
    if (wall.kind === 'window' || (wall.kind === 'door' && wall.isOpen)) {
      return;
    }

    const item: SegmentItem = {
      wall,
      minX: Math.min(wall.x1, wall.x2),
      minY: Math.min(wall.y1, wall.y2),
      maxX: Math.max(wall.x1, wall.x2),
      maxY: Math.max(wall.y1, wall.y2),
    };

    if (!rectsOverlap(this.bounds, item)) return;

    if (this.children) {
      for (const child of this.children) {
        child.insertItem(item);
      }
      return;
    }

    this.items.push(item);

    if (this.items.length > this.capacity && this.depth < this.maxDepth) {
      this.subdivide();
    }
  }

  protected insertItem(item: SegmentItem): void {
    if (!rectsOverlap(this.bounds, item)) return;
    if (this.children) {
      for (const child of this.children) {
        child.insertItem(item);
      }
      return;
    }
    this.items.push(item);
    if (this.items.length > this.capacity && this.depth < this.maxDepth) {
      this.subdivide();
    }
  }

  private subdivide(): void {
    const { x, y, w, h } = this.bounds;
    const hw = w / 2;
    const hh = h / 2;
    this.children = [
      new WallQuadtree({ x, y, w: hw, h: hh }, this.capacity, this.maxDepth, this.depth + 1),
      new WallQuadtree({ x: x + hw, y, w: hw, h: hh }, this.capacity, this.maxDepth, this.depth + 1),
      new WallQuadtree({ x, y: y + hh, w: hw, h: hh }, this.capacity, this.maxDepth, this.depth + 1),
      new WallQuadtree({ x: x + hw, y: y + hh, w: hw, h: hh }, this.capacity, this.maxDepth, this.depth + 1),
    ];

    const existing = this.items;
    this.items = [];
    for (const item of existing) {
      for (const child of this.children) {
        child.insertItem(item);
      }
    }
  }

  query(range: RectBounds, seen = new Set<string>(), out: LightWall[] = []): LightWall[] {
    if (
      range.x > this.bounds.x + this.bounds.w ||
      range.x + range.w < this.bounds.x ||
      range.y > this.bounds.y + this.bounds.h ||
      range.y + range.h < this.bounds.y
    ) {
      return out;
    }

    for (const item of this.items) {
      if (!seen.has(item.wall.id) && rectsOverlap(range, item)) {
        seen.add(item.wall.id);
        out.push(item.wall);
      }
    }

    if (this.children) {
      for (const child of this.children) {
        child.query(range, seen, out);
      }
    }

    return out;
  }
}

/**
 * Ray-Segment intersection returning parametric distance t along ray, or null.
 */
export function intersectRaySegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number | null {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-8) return null;

  const qpx = x1 - ox;
  const qpy = y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;

  if (t >= 0 && u >= -1e-6 && u <= 1 + 1e-6) {
    return t;
  }
  return null;
}

/**
 * Computes a 2D visibility polygon from an origin within maxRadius using Quadtree-accelerated raycasting.
 */
export function computeVisibilityPolygon(
  origin: Point2D,
  maxRadius: number,
  walls: LightWall[],
  worldWidth: number,
  worldHeight: number
): Point2D[] {
  const qt = new WallQuadtree({ x: 0, y: 0, w: worldWidth, h: worldHeight });
  for (const w of walls) {
    qt.insert(w);
  }

  const nearbyWalls = qt.query({
    x: origin.x - maxRadius - 4,
    y: origin.y - maxRadius - 4,
    w: (maxRadius + 4) * 2,
    h: (maxRadius + 4) * 2,
  });

  // Collect angles: uniform radial sweep (72 rays) + exact corner jitter angles for crisp wall shadows
  const angles: number[] = [];
  const baseSteps = 72;
  for (let i = 0; i < baseSteps; i++) {
    angles.push((i / baseSteps) * Math.PI * 2 - Math.PI);
  }

  for (const w of nearbyWalls) {
    const a1 = Math.atan2(w.y1 - origin.y, w.x1 - origin.x);
    const a2 = Math.atan2(w.y2 - origin.y, w.x2 - origin.x);
    angles.push(a1 - 0.0004, a1, a1 + 0.0004);
    angles.push(a2 - 0.0004, a2, a2 + 0.0004);
  }

  angles.sort((a, b) => a - b);

  const polygon: Point2D[] = [];
  for (const angle of angles) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let closestT = maxRadius;

    for (const w of nearbyWalls) {
      const t = intersectRaySegment(origin.x, origin.y, dx, dy, w.x1, w.y1, w.x2, w.y2);
      if (t !== null && t < closestT) {
        closestT = t;
      }
    }

    polygon.push({
      x: origin.x + dx * closestT,
      y: origin.y + dy * closestT,
    });
  }

  return polygon;
}
