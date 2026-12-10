import {
  BufferAttribute,
  type BufferGeometry,
  CustomBlending,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";

// the client's units per tile, which its face distances count in
const UNITS_PER_TILE = 128;
// keeps distances positive, as the client's model radius does, so integer means round the same way
const DISTANCE_OFFSET = 1 << 16;
// the dynamic priorities, whose faces go between the others by distance
const DYNAMIC = [10, 11] as const;
// before priorities 0, 3 and 5, the client draws the dynamic faces farther than the mean of these priorities' faces
const BREAKS: Readonly<Record<number, readonly number[]>> = { 0: [1, 2], 3: [3, 4], 5: [6, 8] };

const DEPTH_ONLY = new MeshBasicMaterial({ colorWrite: false });
const modelView = new Matrix4();

/**
 * Draws the actor's faces in the client's order without writing depth, as the client draws players, so a cape's outer
 * faces cover the body under them. A depth-only copy drawn next keeps later models behind it hidden.
 */
export function drawInClientOrder(body: Mesh): void {
  sortFacesEachFrame(body);
  // blends see-through faces in the opaque pass, so a fading emote doesn't move the body after its depth copy
  (body.material as Material).blending = CustomBlending;
  const depth = new Mesh(body.geometry, DEPTH_ONLY);
  depth.renderOrder = 1;
  body.add(depth);
}

/** Draws the model's faces in the client's order without writing depth, so its translucent faces all blend. */
export function sortFacesEachFrame(model: Mesh): void {
  (model.material as Material).depthWrite = false;
  model.onBeforeRender = (_renderer, _scene, camera) =>
    orderFaces(model.geometry, modelView.multiplyMatrices(camera.matrixWorldInverse, model.matrixWorld));
}

/** Returns the face render priorities the cache export gave the model, if any. */
export function prioritiesOf(geometry: BufferGeometry): Uint8Array | undefined {
  return geometry.userData.priorities as Uint8Array | undefined;
}

/**
 * Orders a model's faces as the client draws an actor (RuneLite's GPU plugin ModelUploader.uploadSortedModel): front
 * faces far to near within each priority, priorities low to high, and the dynamic ones (10 and 11) between by distance.
 * The front faces fill the start of the index and the draw range, and back faces follow for clickbox tests.
 */
export function orderFaces(geometry: BufferGeometry, modelView: Matrix4): void {
  const position = geometry.getAttribute("position");
  const faces = position.count / 3;
  const { front, back } = frontFacesByDistance(position, faces, modelView);
  const priorities = prioritiesOf(geometry);
  const ordered = priorities === undefined ? front.map(({ face }) => face) : byPriority(front, priorities);
  let index = geometry.getIndex();
  if (index === null || index.count !== faces * 3) {
    index = new BufferAttribute(new Uint32Array(faces * 3), 1);
    geometry.setIndex(index);
  }
  const array = index.array as Uint32Array;
  [...ordered, ...back].forEach((face, i) => array.set([face * 3, face * 3 + 1, face * 3 + 2], i * 3));
  index.needsUpdate = true;
  geometry.setDrawRange(0, ordered.length * 3);
}

interface FaceDistance {
  readonly face: number;
  readonly distance: number;
}

const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
const edge = new Vector3();
const normal = new Vector3();

// the client keeps faces with a corner behind the camera, and drops back faces from the sort
function frontFacesByDistance(
  position: ReturnType<BufferGeometry["getAttribute"]>,
  faces: number,
  modelView: Matrix4,
): { front: FaceDistance[]; back: number[] } {
  const origin = depthOf(new Vector3().applyMatrix4(modelView));
  const front: FaceDistance[] = [];
  const back: number[] = [];
  for (let face = 0; face < faces; face++) {
    corners.forEach((corner, i) => corner.fromBufferAttribute(position, face * 3 + i).applyMatrix4(modelView));
    const [a, b, c] = corners;
    normal.subVectors(b, a).cross(edge.subVectors(c, a));
    if (normal.dot(a) >= 0 && a.z < 0 && b.z < 0 && c.z < 0) {
      back.push(face);
      continue;
    }
    const sum = depthOf(a) + depthOf(b) + depthOf(c) - origin * 3;
    front.push({ face, distance: DISTANCE_OFFSET + Math.trunc(sum / 3) });
  }
  // far to near, and in face order at the same distance
  front.sort((x, y) => y.distance - x.distance || x.face - y.face);
  return { front, back };
}

function byPriority(sorted: readonly FaceDistance[], priorities: Uint8Array): number[] {
  const groups = Array.from({ length: 12 }, (): FaceDistance[] => []);
  sorted.forEach((entry) => groups[priorities[entry.face]!]?.push(entry));
  const dynamic = DYNAMIC.flatMap((priority) => groups[priority]!);
  const ordered: number[] = [];
  let next = 0;
  for (let priority = 0; priority < 10; priority++) {
    const breakAt = BREAKS[priority];
    if (breakAt !== undefined) {
      const mean = meanDistance(breakAt.map((p) => groups[p]!));
      while (next < dynamic.length && dynamic[next]!.distance > mean) {
        ordered.push(dynamic[next++]!.face);
      }
    }
    groups[priority]!.forEach(({ face }) => ordered.push(face));
  }
  dynamic.slice(next).forEach(({ face }) => ordered.push(face));
  return ordered;
}

// a view space point's depth in whole client units
function depthOf(point: Vector3): number {
  return Math.trunc(-point.z * UNITS_PER_TILE);
}

// the client's integer mean, or 0 without faces
function meanDistance(groups: readonly (readonly FaceDistance[])[]): number {
  const all = groups.flat();
  return all.length === 0 ? 0 : Math.trunc(all.reduce((sum, { distance }) => sum + distance, 0) / all.length);
}
