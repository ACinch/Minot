import { fabric } from 'fabric';
import type { MinotObject } from '../shapes/classes';

function selected(canvas: fabric.Canvas): fabric.Object[] {
  const active = canvas.getActiveObject();
  if (!active) return [];
  return active instanceof fabric.ActiveSelection ? active.getObjects() : [active];
}

const byIndex = (canvas: fabric.Canvas, dir: 1 | -1) => (a: fabric.Object, b: fabric.Object) =>
  dir * (canvas.getObjects().indexOf(a) - canvas.getObjects().indexOf(b));

/**
 * Give moved shapes a `z` between their new neighbours, so a reorder changes only the moved
 * shapes' data (it syncs as small upserts). Then report them as modified.
 * ponytail: midpoints run out of float precision after ~50 reorders into the same gap; renumber if that bites.
 */
function restack(canvas: fabric.Canvas, moved: fabric.Object[]): void {
  const shapes = canvas.getObjects().filter((o) => (o as MinotObject).id) as MinotObject[];
  const movedSet = new Set<fabric.Object>(moved);
  if (shapes.some((s) => s.z === undefined && !movedSet.has(s))) shapes.forEach((s, i) => { s.z = i; });

  for (let i = 0; i < shapes.length; i++) {
    if (!movedSet.has(shapes[i])) continue;
    let end = i;
    while (end + 1 < shapes.length && movedSet.has(shapes[end + 1])) end++;
    const lo = i > 0 ? shapes[i - 1].z : undefined;
    const hi = end + 1 < shapes.length ? shapes[end + 1].z : undefined;
    const n = end - i + 1;
    for (let k = 0; k < n; k++) {
      shapes[i + k].z =
        lo !== undefined && hi !== undefined ? lo + ((hi - lo) * (k + 1)) / (n + 1)
        : lo !== undefined ? lo + k + 1
        : hi !== undefined ? hi - (n - k)
        : k;
    }
    i = end;
  }
  moved.forEach((target) => canvas.fire('object:modified', { target }));
  canvas.requestRenderAll();
}

/**
 * Bring selected object(s) forward one level
 */
export function bringForward(canvas: fabric.Canvas): void {
  const objects = selected(canvas).sort(byIndex(canvas, -1));
  objects.forEach((obj) => canvas.bringForward(obj));
  restack(canvas, objects);
}

/**
 * Send selected object(s) backward one level
 */
export function sendBackward(canvas: fabric.Canvas): void {
  const objects = selected(canvas).sort(byIndex(canvas, 1));
  objects.forEach((obj) => canvas.sendBackwards(obj));
  restack(canvas, objects);
}

/**
 * Bring selected object(s) to front
 */
export function bringToFront(canvas: fabric.Canvas): void {
  const objects = selected(canvas).sort(byIndex(canvas, 1));
  objects.forEach((obj) => canvas.bringToFront(obj));
  restack(canvas, objects);
}

/**
 * Send selected object(s) to back
 */
export function sendToBack(canvas: fabric.Canvas): void {
  const objects = selected(canvas).sort(byIndex(canvas, -1));
  objects.forEach((obj) => canvas.sendToBack(obj));
  restack(canvas, objects);
}
