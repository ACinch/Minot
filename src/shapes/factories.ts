import type { fabric } from 'fabric';
import type { ShapeData, ShapeStyles, ShapeType } from '../types';
import { DEFAULT_STYLES, STICKY_COLORS } from '../types';
import { dataToShape, generateShapeId } from './serialization';

export interface CreateShapeOptions {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  radius?: number;
  text?: string;
  styles?: Partial<ShapeStyles>;
}

function addShape(canvas: fabric.Canvas, type: ShapeType, options: CreateShapeOptions, extra: Partial<ShapeData> = {}) {
  const obj = dataToShape({
    id: generateShapeId(),
    type,
    left: options.left ?? 100,
    top: options.top ?? 100,
    angle: 0,
    scaleX: 1,
    scaleY: 1,
    styles: { ...DEFAULT_STYLES, ...options.styles },
    ...extra,
  });
  if (!obj) throw new Error(`Cannot create shape of type ${type}`);
  canvas.add(obj);
  canvas.setActiveObject(obj);
  canvas.requestRenderAll();
  return obj;
}

// Factory functions for creating shapes with consistent defaults
export function createRectangle(canvas: fabric.Canvas, options: CreateShapeOptions = {}) {
  return addShape(canvas, 'rectangle', options, { width: options.width ?? 160, height: options.height ?? 100 });
}

export function createCircle(canvas: fabric.Canvas, options: CreateShapeOptions = {}) {
  return addShape(canvas, 'circle', options, { radius: options.radius ?? 50 });
}

export function createTriangle(canvas: fabric.Canvas, options: CreateShapeOptions = {}) {
  return addShape(canvas, 'triangle', options, { width: options.width ?? 100, height: options.height ?? 100 });
}

export function createText(canvas: fabric.Canvas, options: CreateShapeOptions = {}) {
  return addShape(canvas, 'text', options, { text: options.text ?? 'Text' });
}

export function createSticky(canvas: fabric.Canvas, options: CreateShapeOptions = {}) {
  return addShape(
    canvas,
    'sticky',
    { ...options, styles: { backgroundColor: STICKY_COLORS[0], ...options.styles } },
    { text: options.text ?? '', width: options.width }
  );
}

export function createLine(
  canvas: fabric.Canvas,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  options: CreateShapeOptions = {}
) {
  return addShape(canvas, 'line', options, { points: [{ x: x1, y: y1 }, { x: x2, y: y2 }] });
}

export function createArrowShape(
  canvas: fabric.Canvas,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  options: CreateShapeOptions = {}
) {
  return addShape(canvas, 'arrow', options, { points: [{ x: x1, y: y1 }, { x: x2, y: y2 }] });
}

// Shape factory map for dynamic creation
export const shapeFactories = {
  rectangle: createRectangle,
  circle: createCircle,
  triangle: createTriangle,
  text: createText,
  sticky: createSticky,
} as const;

// Line-based shapes need start/end coordinates
export const lineShapeFactories = {
  line: createLine,
  arrow: createArrowShape,
} as const;
