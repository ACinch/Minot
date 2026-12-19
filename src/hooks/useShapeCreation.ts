import { useCallback } from 'react';
import { useCanvas } from '../context/CanvasContext';
import { useInteractionStore } from '../store/interactionStore';
import {
  createRectangle,
  createCircle,
  createTriangle,
  createLine,
  createArrowShape,
  createText,
  createSticky,
  type CreateShapeOptions,
} from '../shapes/factories';
import type { ShapeType } from '../types';

/** Add shapes from code. They count as user edits (onChange fires). */
export function useShapeCreation() {
  const { canvas } = useCanvas();
  const { currentStyles, setActiveTool } = useInteractionStore();

  const addShape = useCallback(
    (type: ShapeType, options: CreateShapeOptions = {}) => {
      if (!canvas) return null;

      const shapeOptions: CreateShapeOptions = {
        ...options,
        styles: { ...currentStyles, ...options.styles },
      };
      const x = options.left ?? 100;
      const y = options.top ?? 100;

      let shape = null;
      switch (type) {
        case 'rectangle':
          shape = createRectangle(canvas, shapeOptions);
          break;
        case 'circle':
          shape = createCircle(canvas, shapeOptions);
          break;
        case 'triangle':
          shape = createTriangle(canvas, shapeOptions);
          break;
        case 'text':
          shape = createText(canvas, shapeOptions);
          break;
        case 'sticky':
          shape = createSticky(canvas, options);
          break;
        case 'line':
          shape = createLine(canvas, x, y, x + (options.width ?? 100), y + (options.height ?? 0), shapeOptions);
          break;
        case 'arrow':
          shape = createArrowShape(canvas, x, y, x + (options.width ?? 100), y + (options.height ?? 0), shapeOptions);
          break;
        default:
          console.warn(`Minot: addShape does not support ${type}`);
      }

      setActiveTool('select');
      return shape;
    },
    [canvas, currentStyles, setActiveTool]
  );

  const addShapeAtCenter = useCallback(
    (type: ShapeType, options: CreateShapeOptions = {}) => {
      if (!canvas) return null;
      const inv = canvas.viewportTransform ? canvas.viewportTransform : [1, 0, 0, 1, 0, 0];
      const centerX = (canvas.getWidth() / 2 - inv[4]) / inv[0];
      const centerY = (canvas.getHeight() / 2 - inv[5]) / inv[3];

      return addShape(type, {
        ...options,
        left: centerX - (options.width ?? 50),
        top: centerY - (options.height ?? 50),
      });
    },
    [canvas, addShape]
  );

  return {
    addShape,
    addShapeAtCenter,
  };
}
