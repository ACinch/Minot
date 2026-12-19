import { useEffect } from 'react';
import { fabric } from 'fabric';
import { useCanvas } from '../context/CanvasContext';
import { snapToGrid } from '../utils/grid';
import { SHAPE_CONSTRAINTS, SELECTION_STYLE } from '../types';

/**
 * Selection handle styling, minimum size and snap-to-grid.
 * Free resize by default; hold Shift to keep the aspect ratio (Fabric's uniScaleKey).
 */
export function useShapeInteractions(canvas: fabric.Canvas | null) {
  const { gridConfig } = useCanvas();

  useEffect(() => {
    if (!canvas) return;
    fabric.Object.prototype.set({
      borderColor: SELECTION_STYLE.borderColor,
      cornerColor: SELECTION_STYLE.cornerColor,
      cornerStrokeColor: SELECTION_STYLE.cornerStrokeColor,
      cornerStyle: SELECTION_STYLE.cornerStyle,
      transparentCorners: SELECTION_STYLE.transparentCorners,
      cornerSize: 9,
      borderScaleFactor: 1.5,
      padding: 4,
    });
    fabric.Object.prototype.minScaleLimit = 0.05;
  }, [canvas]);

  useEffect(() => {
    if (!canvas) return;

    const handleScaling = (e: fabric.IEvent) => {
      const obj = e.target;
      if (!obj || !obj.width || !obj.height) return;
      if (obj.width * (obj.scaleX || 1) < SHAPE_CONSTRAINTS.minWidth) {
        obj.scaleX = SHAPE_CONSTRAINTS.minWidth / obj.width;
      }
      if (obj.height * (obj.scaleY || 1) < SHAPE_CONSTRAINTS.minHeight) {
        obj.scaleY = SHAPE_CONSTRAINTS.minHeight / obj.height;
      }
      if (gridConfig.snapToGrid) {
        const w = snapToGrid(obj.width * (obj.scaleX || 1), gridConfig.size);
        const h = snapToGrid(obj.height * (obj.scaleY || 1), gridConfig.size);
        if (w >= SHAPE_CONSTRAINTS.minWidth) obj.scaleX = w / obj.width;
        if (h >= SHAPE_CONSTRAINTS.minHeight) obj.scaleY = h / obj.height;
      }
    };

    const handleMoving = (e: fabric.IEvent) => {
      if (!gridConfig.snapToGrid || !e.target) return;
      e.target.set({
        left: snapToGrid(e.target.left || 0, gridConfig.size),
        top: snapToGrid(e.target.top || 0, gridConfig.size),
      });
    };

    canvas.on('object:scaling', handleScaling);
    canvas.on('object:moving', handleMoving);
    return () => {
      canvas.off('object:scaling', handleScaling);
      canvas.off('object:moving', handleMoving);
    };
  }, [canvas, gridConfig]);

  return null;
}
