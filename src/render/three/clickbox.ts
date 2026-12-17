import { Box3, type Camera, Mesh, Vector3 } from "three";
import type { ItemKind } from "../../sim/items/items";
import type { Point } from "../camera";
import type { Rect } from "../clickbox-edges";
import type { ClickTarget } from "../view";

// pixels RuneLite pads each face's screen bounds by
const FACE_PADDING = 5;

/** A drawn model and what clicks on it act on. */
export interface Clickable {
  readonly mesh: Mesh;
  readonly target: ClickTarget;
  /** The menu lines a click on the mesh lists, if not just its target, e.g. an NPC stack hidden under it. */
  readonly lines?: readonly ClickTarget[];
  /** The kind of item the mesh shows, in a ground item pile. */
  readonly item?: ItemKind;
}

export interface ViewSize {
  readonly width: number;
  readonly height: number;
}

/**
 * Returns whether a point in canvas pixels is in a mesh's clickbox, as RuneLite's Perspective.getClickbox finds the
 * client's. It is the union of each face's padded screen bounds, cut to the hull of the model's bounding box.
 */
export function inClickbox(mesh: Mesh, camera: Camera, size: ViewSize, point: Point): boolean {
  const project = projector(mesh, camera, size);
  const box = new Box3().setFromObject(mesh, true);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
    project(
      new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z),
      false,
    ),
  );
  if (corners.some((corner) => corner === null) || !inConvexHull(corners as Point[], point)) {
    return false;
  }
  return modelParts(mesh).some((part) => inFaceBounds(part, projector(part, camera, size), point));
}

/** A mesh's clickbox as RuneLite builds it: the face bounds, padded, cut to the hull of the model's bounding box. */
export interface ClickboxShape {
  readonly hull: Point[];
  readonly rects: Rect[];
}

/** Returns the mesh's clickbox in canvas pixels, or null when part of its bounding box is behind the camera. */
export function clickboxShape(mesh: Mesh, camera: Camera, size: ViewSize): ClickboxShape | null {
  const box = new Box3().setFromObject(mesh, true);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
    toCanvas(
      new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z),
      camera,
      size,
    ),
  );
  if (corners.some((corner) => corner === null)) {
    return null;
  }
  const rects = modelParts(mesh).flatMap((part) => faceRects(part, projector(part, camera, size)));
  return { hull: convexHull(corners as Point[]), rects };
}

/** Returns the convex hull of the mesh's vertices in canvas pixels, like RuneLite's object hulls. */
export function modelHull(mesh: Mesh, camera: Camera, size: ViewSize): Point[] {
  const points = modelParts(mesh).flatMap((part) => {
    const project = projector(part, camera, size);
    const position = part.geometry.attributes.position!;
    const vertex = new Vector3();
    return Array.from({ length: position.count }, (_, i) => project(vertex.fromBufferAttribute(position, i)));
  });
  return convexHull(points.filter((point): point is Point => point !== null));
}

// the client tests the merged model, which holds the parts drawn as child meshes here (e.g. a worn cape)
function modelParts(mesh: Mesh): Mesh[] {
  return [mesh, ...mesh.children.filter((child): child is Mesh => child instanceof Mesh && child.visible)];
}

function faceRects(mesh: Mesh, project: ReturnType<typeof projector>): Rect[] {
  const { index, attributes } = mesh.geometry;
  const position = attributes.position!;
  const corners = index?.count ?? position.count;
  const vertex = new Vector3();
  const rects: Rect[] = [];
  for (let face = 0; face < corners; face += 3) {
    const projected = [0, 1, 2].map((i) =>
      project(vertex.fromBufferAttribute(position, index?.getX(face + i) ?? face + i)),
    );
    if (projected.every((p) => p !== null)) {
      const xs = projected.map((p) => p!.x);
      const ys = projected.map((p) => p!.y);
      rects.push({
        left: Math.min(...xs) - FACE_PADDING,
        top: Math.min(...ys) - FACE_PADDING,
        right: Math.max(...xs) + FACE_PADDING,
        bottom: Math.max(...ys) + FACE_PADDING,
      });
    }
  }
  return rects;
}

/** Returns a world point's place in canvas pixels, or null when it is behind the camera. Changes the point. */
export function toCanvas(world: Vector3, camera: Camera, { width, height }: ViewSize): Point | null {
  const view = world.applyMatrix4(camera.matrixWorldInverse);
  if (view.z >= 0) {
    return null;
  }
  const ndc = view.applyMatrix4(camera.projectionMatrix);
  return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height };
}

// projects a point to canvas pixels from model or world space
function projector(mesh: Mesh, camera: Camera, size: ViewSize) {
  return (vertex: Vector3, local = true): Point | null =>
    toCanvas(local ? vertex.applyMatrix4(mesh.matrixWorld) : vertex, camera, size);
}

function inFaceBounds(mesh: Mesh, project: ReturnType<typeof projector>, point: Point): boolean {
  const { index, attributes } = mesh.geometry;
  const position = attributes.position!;
  const corners = index?.count ?? position.count;
  const vertex = new Vector3();
  for (let face = 0; face < corners; face += 3) {
    const projected = [0, 1, 2].map((i) =>
      project(vertex.fromBufferAttribute(position, index?.getX(face + i) ?? face + i)),
    );
    if (projected.every((p) => p !== null) && inPaddedBounds(projected as Point[], point)) {
      return true;
    }
  }
  return false;
}

function inPaddedBounds(points: readonly Point[], { x, y }: Point): boolean {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return (
    x >= Math.min(...xs) - FACE_PADDING &&
    x <= Math.max(...xs) + FACE_PADDING &&
    y >= Math.min(...ys) - FACE_PADDING &&
    y <= Math.max(...ys) + FACE_PADDING
  );
}

/** Returns whether a point lies in the convex hull of the points, edges included. */
export function inConvexHull(points: readonly Point[], point: Point): boolean {
  const hull = convexHull(points);
  if (hull.length < 3) {
    return false;
  }
  return hull.every((a, i) => cross(a, hull[(i + 1) % hull.length]!, point) >= 0);
}

/** Returns the points' convex hull by Andrew's monotone chain, whose turns all have a positive cross product. */
export function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: readonly Point[]) => {
    const chain: Point[] = [];
    for (const p of list) {
      while (chain.length >= 2 && cross(chain.at(-2)!, chain.at(-1)!, p) <= 0) {
        chain.pop();
      }
      chain.push(p);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Returns the hits' targets once each, e.g. a ground item pile, though each of its kinds has a model. */
export function uniqueTargets(hits: readonly Clickable[]): ClickTarget[] {
  const targets = new Map<string, ClickTarget>();
  for (const target of hits.flatMap(({ target, lines }) => lines ?? [target])) {
    const key = JSON.stringify(target);
    if (!targets.has(key)) {
      targets.set(key, target);
    }
  }
  return [...targets.values()];
}
