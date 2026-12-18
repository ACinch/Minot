import { fabric } from 'fabric';
import type { ShapeData, ShapeType, CatalogItem, ShapeStyles, PathCommand } from '../types';
import { DEFAULT_STYLES, STICKY_COLORS } from '../types';
import {
  MinotArrow,
  MinotSticky,
  STICKY_PADDING,
  STICKY_SIZE,
  endpointControls,
  getEndpoints,
  type MinotObject,
} from './classes';
import { bindableShapeAt } from './connectors';

export interface DataToShapeOptions {
  /** Turns an image's `imageRef` into a URL when the image is drawn. */
  resolveImageUrl?: (imageRef: string) => Promise<string>;
}

// Generate unique ID for shapes
export function generateShapeId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `shape_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

// Sub-pixel noise would otherwise show up as changes and bloat the stored data.
const round = (n: number | undefined, places = 2) => {
  const f = 10 ** places;
  return Math.round((n ?? 0) * f) / f;
};

const color = (value: unknown, fallback: string) =>
  typeof value === 'string' && value !== '' ? value : fallback;

// Determine shape type from Fabric object
export function getShapeType(obj: fabric.Object): ShapeType {
  const custom = (obj as MinotObject).shapeType;
  if (custom) return custom;
  if (obj instanceof MinotArrow) return 'arrow';
  if (obj instanceof MinotSticky) return 'sticky';
  if (obj instanceof fabric.Rect) return 'rectangle';
  if (obj instanceof fabric.Circle) return 'circle';
  if (obj instanceof fabric.Triangle) return 'triangle';
  if (obj instanceof fabric.Line) return 'line';
  if (obj instanceof fabric.IText) return 'text';
  if (obj instanceof fabric.Path) return 'pen';
  if (obj instanceof fabric.Image) return 'image';
  return 'rectangle'; // Default fallback
}

/** Style values of an object, read the way its type stores them. */
export function extractStyles(obj: fabric.Object, type: ShapeType = getShapeType(obj)): ShapeStyles {
  const base: ShapeStyles = {
    borderColor: color(obj.stroke, DEFAULT_STYLES.borderColor),
    borderWidth: obj.strokeWidth ?? DEFAULT_STYLES.borderWidth,
    backgroundColor: color(obj.fill, 'transparent'),
  };
  const text = obj as fabric.IText;
  switch (type) {
    case 'line':
    case 'arrow':
    case 'pen':
      return { ...base, backgroundColor: 'transparent' };
    case 'text':
      return {
        borderColor: DEFAULT_STYLES.borderColor,
        borderWidth: DEFAULT_STYLES.borderWidth,
        backgroundColor: 'transparent',
        fontFamily: text.fontFamily ?? DEFAULT_STYLES.fontFamily,
        fontSize: text.fontSize ?? DEFAULT_STYLES.fontSize,
        fontColor: color(text.fill, DEFAULT_STYLES.fontColor!),
      };
    case 'sticky':
      return {
        borderColor: DEFAULT_STYLES.borderColor,
        borderWidth: DEFAULT_STYLES.borderWidth,
        backgroundColor: color((obj as MinotObject).noteColor, STICKY_COLORS[0]),
        fontFamily: text.fontFamily ?? DEFAULT_STYLES.fontFamily,
        fontSize: text.fontSize ?? DEFAULT_STYLES.fontSize,
        fontColor: color(text.fill, DEFAULT_STYLES.fontColor!),
      };
    case 'image':
      return { borderColor: DEFAULT_STYLES.borderColor, borderWidth: 0, backgroundColor: 'transparent' };
    default:
      return base;
  }
}

/** Apply style values to an object the way its type stores them. */
export function applyStyles(obj: fabric.Object, styles: Partial<ShapeStyles>): void {
  const type = getShapeType(obj);
  const set: Record<string, unknown> = {};
  const isText = type === 'text' || type === 'sticky';
  if (!isText && type !== 'image') {
    if (styles.borderColor !== undefined) set.stroke = styles.borderColor;
    if (styles.borderWidth !== undefined) set.strokeWidth = styles.borderWidth;
  }
  if (styles.backgroundColor !== undefined) {
    if (type === 'sticky') set.noteColor = styles.backgroundColor;
    else if (type === 'rectangle' || type === 'circle' || type === 'triangle') set.fill = styles.backgroundColor;
  }
  if (isText) {
    if (styles.fontFamily !== undefined) set.fontFamily = styles.fontFamily;
    if (styles.fontSize !== undefined) set.fontSize = styles.fontSize;
    if (styles.fontColor !== undefined) set.fill = styles.fontColor;
  }
  obj.set(set);
}

/** left/top/angle/scale in canvas space, also for objects inside an active selection. */
function absoluteTransform(obj: fabric.Object) {
  if (!obj.group) {
    return { left: obj.left ?? 0, top: obj.top ?? 0, angle: obj.angle ?? 0, scaleX: obj.scaleX ?? 1, scaleY: obj.scaleY ?? 1 };
  }
  const saved = {
    left: obj.left, top: obj.top, angle: obj.angle, scaleX: obj.scaleX, scaleY: obj.scaleY,
    skewX: obj.skewX, skewY: obj.skewY, flipX: obj.flipX, flipY: obj.flipY,
  };
  (fabric.util as unknown as { applyTransformToObject: (o: fabric.Object, m: number[]) => void })
    .applyTransformToObject(obj, obj.calcTransformMatrix());
  const result = { left: obj.left ?? 0, top: obj.top ?? 0, angle: obj.angle ?? 0, scaleX: obj.scaleX ?? 1, scaleY: obj.scaleY ?? 1 };
  obj.set(saved);
  return result;
}

// Convert Fabric object to serializable data
export function shapeToData(obj: fabric.Object): ShapeData {
  const meta = obj as MinotObject;
  const type = getShapeType(obj);
  const t = absoluteTransform(obj);

  const data: ShapeData = {
    id: meta.id || generateShapeId(),
    type,
    left: round(t.left),
    top: round(t.top),
    angle: round(t.angle),
    scaleX: round(t.scaleX, 4),
    scaleY: round(t.scaleY, 4),
    styles: extractStyles(obj, type),
  };
  if (meta.z !== undefined) data.z = meta.z;

  switch (type) {
    case 'rectangle':
    case 'triangle':
      data.width = round(obj.width);
      data.height = round(obj.height);
      break;
    case 'circle':
      data.radius = round((obj as fabric.Circle).radius);
      break;
    case 'line':
    case 'arrow': {
      const [a, b] = getEndpoints(obj as fabric.Line);
      data.points = [
        { x: round(a.x), y: round(a.y) },
        { x: round(b.x), y: round(b.y) },
      ];
      // Points carry the geometry; normalise the rest so round-trips are exact.
      data.left = round((a.x + b.x) / 2);
      data.top = round((a.y + b.y) / 2);
      data.angle = 0;
      data.scaleX = 1;
      data.scaleY = 1;
      if (type === 'arrow') {
        data.startBinding = meta.startBinding ?? null;
        data.endBinding = meta.endBinding ?? null;
      }
      break;
    }
    case 'text':
      data.text = (obj as fabric.IText).text ?? '';
      break;
    case 'sticky':
      data.text = (obj as fabric.Textbox).text ?? '';
      data.width = round(obj.width);
      break;
    case 'pen':
      data.path = ((obj as fabric.Path).path as unknown as PathCommand[]).map((cmd) =>
        cmd.map((v) => (typeof v === 'number' ? round(v) : v))
      );
      break;
    case 'image':
      data.imageRef = meta.imageRef ?? '';
      data.width = round(obj.width);
      data.height = round(obj.height);
      break;
  }

  return data;
}

const arrowControls = endpointControls((line, which, p) => {
  if (line.shapeType !== 'arrow' || !line.canvas) return;
  const hit = bindableShapeAt(line.canvas, p, line);
  line[which === 'start' ? 'startBinding' : 'endBinding'] = hit?.id ?? null;
});

/** Interaction defaults per type. Also used for drafts created by the tools. */
export function prepareObject(obj: fabric.Object, type: ShapeType): void {
  if (type === 'line' || type === 'arrow') {
    obj.set({ hasBorders: false, perPixelTargetFind: true, padding: 8, strokeLineCap: 'round' } as Partial<fabric.Object>);
    (obj as fabric.Object & { controls: Record<string, fabric.Control> }).controls = arrowControls;
  } else if (type === 'pen') {
    obj.set({ perPixelTargetFind: true });
  }
}

function placeholderImage(): HTMLCanvasElement {
  const el = fabric.util.createCanvasElement();
  el.width = 1;
  el.height = 1;
  const ctx = el.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, 1, 1);
  }
  return el;
}

// Convert serialized data back to Fabric object
export function dataToShape(
  data: ShapeData,
  catalogItem?: CatalogItem,
  options: DataToShapeOptions = {}
): fabric.Object | null {
  // Use custom factory if provided
  if (catalogItem?.factory) {
    const obj = catalogItem.factory({} as fabric.Canvas, data) as MinotObject;
    obj.id = data.id;
    obj.shapeType = data.type;
    if (data.z !== undefined) obj.z = data.z;
    return obj;
  }

  const s = { ...DEFAULT_STYLES, ...data.styles };
  const transform = {
    left: data.left,
    top: data.top,
    angle: data.angle ?? 0,
    scaleX: data.scaleX ?? 1,
    scaleY: data.scaleY ?? 1,
  };
  const outline = { stroke: s.borderColor, strokeWidth: s.borderWidth, fill: s.backgroundColor, strokeUniform: true };

  let obj: fabric.Object | null = null;

  switch (data.type) {
    case 'rectangle':
      obj = new fabric.Rect({ ...transform, ...outline, width: data.width ?? 100, height: data.height ?? 100 });
      break;
    case 'circle':
      obj = new fabric.Circle({ ...transform, ...outline, radius: data.radius ?? 50 });
      break;
    case 'triangle':
      obj = new fabric.Triangle({ ...transform, ...outline, width: data.width ?? 100, height: data.height ?? 100 });
      break;
    case 'line':
    case 'arrow': {
      if (!data.points || data.points.length < 2) return null;
      const [a, b] = data.points;
      const Ctor = data.type === 'arrow' ? MinotArrow : fabric.Line;
      obj = new Ctor([a.x, a.y, b.x, b.y], {
        originX: 'center',
        originY: 'center',
        stroke: s.borderColor,
        strokeWidth: s.borderWidth,
      });
      if (data.type === 'arrow') {
        (obj as MinotObject).startBinding = data.startBinding ?? null;
        (obj as MinotObject).endBinding = data.endBinding ?? null;
      }
      break;
    }
    case 'text':
      obj = new fabric.IText(data.text ?? '', {
        ...transform,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fill: s.fontColor,
      });
      break;
    case 'sticky':
      obj = new MinotSticky(data.text ?? '', {
        ...transform,
        width: data.width ?? STICKY_SIZE - 2 * STICKY_PADDING,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fill: s.fontColor,
        noteColor: data.styles.backgroundColor && data.styles.backgroundColor !== 'transparent'
          ? data.styles.backgroundColor
          : STICKY_COLORS[0],
      });
      break;
    case 'pen':
      if (!data.path || data.path.length === 0) return null;
      obj = new fabric.Path(data.path as unknown as fabric.Point[], {
        ...transform,
        stroke: s.borderColor,
        strokeWidth: s.borderWidth,
        fill: '',
        strokeLineCap: 'round',
        strokeLineJoin: 'round',
      });
      break;
    case 'image': {
      // Draw a placeholder of the stored size right away so the data never changes while loading.
      const width = data.width ?? 100;
      const height = data.height ?? 100;
      const image = new fabric.Image(placeholderImage(), { ...transform, width, height }) as fabric.Image & MinotObject;
      image.imageRef = data.imageRef;
      obj = image;
      if (data.imageRef && options.resolveImageUrl) {
        options
          .resolveImageUrl(data.imageRef)
          .then((url) => {
            fabric.util.loadImage(
              url,
              (el) => {
                if (!el) return;
                image.setElement(el, { width, height });
                image.canvas?.requestRenderAll();
              },
              null,
              'anonymous'
            );
          })
          .catch(() => {
            // Leave the placeholder; the host decides how to report a missing image.
          });
      }
      break;
    }
  }

  if (obj) {
    const meta = obj as MinotObject;
    meta.id = data.id;
    meta.shapeType = data.type;
    if (data.z !== undefined) meta.z = data.z;
    prepareObject(obj, data.type);
  }

  return obj;
}
