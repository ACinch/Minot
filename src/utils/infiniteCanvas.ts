import type { fabric } from 'fabric';

export interface CanvasBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Bounding box of all shapes, in canvas (scene) coordinates, independent of zoom and pan.
 * Objects without an id (drafts, previews) are ignored.
 */
export function getContentBounds(canvas: fabric.Canvas): CanvasBounds | null {
  const objects = canvas.getObjects().filter((obj) => !!(obj as fabric.Object & { id?: string }).id);
  if (objects.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  objects.forEach((obj) => {
    const bound = obj.getBoundingRect(true, true);
    minX = Math.min(minX, bound.left);
    minY = Math.min(minY, bound.top);
    maxX = Math.max(maxX, bound.left + bound.width);
    maxY = Math.max(maxY, bound.top + bound.height);
  });

  return { minX, minY, maxX, maxY };
}
