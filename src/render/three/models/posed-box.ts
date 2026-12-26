import { Box3, type BufferAttribute, Matrix4, type Mesh, type Object3D } from "three";

/** A model part's box, and the pose and place it was measured in. */
interface MeasuredPart {
  readonly box: Box3;
  readonly matrix: Matrix4;
  position: BufferAttribute | null;
  version: number;
}

const measured = new WeakMap<Object3D, MeasuredPart>();

/**
 * Returns the world bounds of a model's vertices in its current pose, children included. Matches
 * `Box3.setFromObject(model, true)`, but keeps each part's box until it moves or its position attribute updates.
 */
export function posedBox(model: Object3D): Box3 {
  const box = new Box3();
  addParts(box, model);
  return box;
}

function addParts(box: Box3, object: Object3D, parent: Object3D | null = null): void {
  object.updateWorldMatrix(false, false);
  if (hasVertices(object) && !(parent !== null && drawsSame(object, parent))) {
    box.union(partBox(object));
  }
  object.children.forEach((child) => addParts(box, child, object));
}

function hasVertices(object: Object3D): object is Mesh {
  return (object as Partial<Mesh>).geometry?.attributes.position !== undefined;
}

// whether a child only repeats its parent's vertices, as an actor's depth copy does
function drawsSame(child: Mesh, parent: Object3D): boolean {
  return child.geometry === (parent as Partial<Mesh>).geometry && child.matrixWorld.equals(parent.matrixWorld);
}

function partBox(part: Mesh): Box3 {
  const position = part.geometry.attributes.position as BufferAttribute;
  let known = measured.get(part);
  if (known === undefined) {
    known = { box: new Box3(), matrix: new Matrix4(), position: null, version: 0 };
    measured.set(part, known);
  }
  const current =
    known.position === position && known.version === position.version && known.matrix.equals(part.matrixWorld);
  if (!current) {
    measure(known.box, position, part.matrixWorld);
    known.matrix.copy(part.matrixWorld);
    known.position = position;
    known.version = position.version;
  }
  return known.box;
}

// plain numbers rather than vectors, since this runs for every vertex of each moving model on every frame
function measure(box: Box3, position: BufferAttribute, { elements: m }: Matrix4): void {
  const { array, count, itemSize } = position;
  box.makeEmpty();
  const { min, max } = box;
  for (let i = 0; i < count * itemSize; i += itemSize) {
    const [vx, vy, vz] = [array[i]!, array[i + 1]!, array[i + 2]!];
    const x = m[0]! * vx + m[4]! * vy + m[8]! * vz + m[12]!;
    const y = m[1]! * vx + m[5]! * vy + m[9]! * vz + m[13]!;
    const z = m[2]! * vx + m[6]! * vy + m[10]! * vz + m[14]!;
    min.set(Math.min(min.x, x), Math.min(min.y, y), Math.min(min.z, z));
    max.set(Math.max(max.x, x), Math.max(max.y, y), Math.max(max.z, z));
  }
}
