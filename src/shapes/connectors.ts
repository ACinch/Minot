import { fabric } from 'fabric';
import type { ShapeType } from '../types';
import { getEndpoints, setEndpoints, type LineLike, type MinotObject } from './classes';

const BINDABLE: ReadonlySet<ShapeType> = new Set(['rectangle', 'circle', 'triangle', 'text', 'sticky', 'image']);
/** Gap between an arrow tip and the shape it points at, in canvas pixels. */
const BINDING_GAP = 6;

export function isShape(obj: fabric.Object): obj is MinotObject & { id: string } {
  return !!(obj as MinotObject).id;
}

export function shapeById(canvas: fabric.Canvas, id: string | null | undefined): MinotObject | undefined {
  if (!id) return undefined;
  return canvas.getObjects().find((o) => (o as MinotObject).id === id) as MinotObject | undefined;
}

/** Topmost bindable shape under an absolute point, ignoring `except`. */
export function bindableShapeAt(
  canvas: fabric.Canvas,
  point: { x: number; y: number },
  except?: fabric.Object
): MinotObject | undefined {
  const pt = new fabric.Point(point.x, point.y);
  const objects = canvas.getObjects();
  for (let i = objects.length - 1; i >= 0; i--) {
    const obj = objects[i] as MinotObject;
    if (obj === except || !obj.id || !obj.shapeType || !BINDABLE.has(obj.shapeType)) continue;
    if (obj.containsPoint(pt, undefined, true, true)) return obj;
  }
  return undefined;
}

function shapeCenter(obj: fabric.Object): fabric.Point {
  return fabric.util.transformPoint(new fabric.Point(0, 0), obj.calcTransformMatrix());
}

/**
 * Point on `shape`'s outline in the direction of `toward`, pushed out by BINDING_GAP.
 * Works in the shape's local space, so rotation and scale are handled; ellipses use the ellipse,
 * everything else its box.
 */
export function edgePoint(shape: MinotObject, toward: { x: number; y: number }): fabric.Point {
  const m = shape.calcTransformMatrix();
  const center = shapeCenter(shape);
  const local = fabric.util.transformPoint(new fabric.Point(toward.x, toward.y), fabric.util.invertTransform(m));
  const dims = (shape as unknown as { _getNonTransformedDimensions: () => { x: number; y: number } })
    ._getNonTransformedDimensions();
  const hw = dims.x / 2;
  const hh = dims.y / 2;
  if ((local.x === 0 && local.y === 0) || hw === 0 || hh === 0) return center;

  let t: number;
  if (shape.shapeType === 'circle') {
    t = 1 / Math.sqrt((local.x / hw) ** 2 + (local.y / hh) ** 2);
  } else {
    t = Math.min(local.x ? hw / Math.abs(local.x) : Infinity, local.y ? hh / Math.abs(local.y) : Infinity);
  }
  // The target point is inside the shape: no visible edge to snap to.
  if (t >= 1) return center;
  const edge = fabric.util.transformPoint(new fabric.Point(local.x * t, local.y * t), m);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const len = Math.hypot(dx, dy) || 1;
  return new fabric.Point(edge.x + (dx / len) * BINDING_GAP, edge.y + (dy / len) * BINDING_GAP);
}

/** Re-snap a bound arrow's endpoints to its shapes. Returns true when it moved. */
export function updateConnector(canvas: fabric.Canvas, arrow: LineLike): boolean {
  if (arrow.group) return false; // moves with its selection
  const start = shapeById(canvas, arrow.startBinding);
  const end = shapeById(canvas, arrow.endBinding);
  if (!start && !end) return false;

  let [a, b] = getEndpoints(arrow);
  const refA = start ? shapeCenter(start) : a;
  const refB = end ? shapeCenter(end) : b;
  if (start) a = edgePoint(start, refB);
  if (end) b = edgePoint(end, refA);
  setEndpoints(arrow, a, b);
  return true;
}

/** Re-snap every arrow bound to one of `ids` (all bound arrows when `ids` is omitted). */
export function updateConnectorsFor(canvas: fabric.Canvas, ids?: Iterable<string>): boolean {
  const wanted = ids ? new Set(ids) : null;
  let moved = false;
  for (const obj of canvas.getObjects() as MinotObject[]) {
    if (obj.shapeType !== 'arrow' || (!obj.startBinding && !obj.endBinding)) continue;
    if (
      wanted &&
      !(obj.startBinding && wanted.has(obj.startBinding)) &&
      !(obj.endBinding && wanted.has(obj.endBinding))
    ) {
      continue;
    }
    moved = updateConnector(canvas, obj as LineLike) || moved;
  }
  return moved;
}
