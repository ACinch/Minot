import { fabric } from 'fabric';
import type { ShapeType } from '../types';

// Fabric 5 APIs that @types/fabric does not declare.
const util = fabric.util as typeof fabric.util & { matrixToSVG: (m: number[]) => string };
const controlsUtils = (fabric as unknown as {
  controlsUtils: { renderCircleControl: fabric.Control['render'] };
}).controlsUtils;

/** Fields Minot keeps on Fabric objects. */
export type MinotObject = fabric.Object & {
  /** Set once the shape is committed; drafts (mid-creation) have none. */
  id?: string;
  shapeType?: ShapeType;
  z?: number;
  startBinding?: string | null;
  endBinding?: string | null;
  imageRef?: string;
  noteColor?: string;
};

export type LineLike = fabric.Line & MinotObject;

export const STICKY_PADDING = 16;
export const STICKY_SIZE = 200;

/** Arrow head length for a stroke width. */
function headLength(strokeWidth: number): number {
  return Math.max(10, strokeWidth * 5);
}

function headPoints(p: { x1: number; y1: number; x2: number; y2: number }, strokeWidth: number) {
  const angle = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
  const len = headLength(strokeWidth);
  const spread = Math.PI / 7;
  return [
    { x: p.x2 - len * Math.cos(angle - spread), y: p.y2 - len * Math.sin(angle - spread) },
    { x: p.x2, y: p.y2 },
    { x: p.x2 - len * Math.cos(angle + spread), y: p.y2 - len * Math.sin(angle + spread) },
  ];
}

/** A Line with an open arrow head at (x2, y2). Endpoints are what bindings move. */
export const MinotArrow: new (points?: number[], options?: fabric.ILineOptions) => LineLike =
  fabric.util.createClass(fabric.Line, {
    type: 'minotArrow',
    objectCaching: false, // the head is drawn outside the line's bounding box

    _render(this: LineLike, ctx: CanvasRenderingContext2D) {
      (this as unknown as { callSuper: (name: string, ...args: unknown[]) => void }).callSuper('_render', ctx);
      const [a, b, c] = headPoints(this.calcLinePoints(), this.strokeWidth || 1);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineWidth = this.strokeWidth || 1;
      ctx.strokeStyle = (this.stroke as string) || '#000';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    },

    toSVG(this: LineLike) {
      const line = (this as unknown as { callSuper: (name: string) => string }).callSuper('toSVG');
      const pts = headPoints(this.calcLinePoints(), this.strokeWidth || 1)
        .map((p) => `${p.x},${p.y}`)
        .join(' ');
      const matrix = util.matrixToSVG(this.calcTransformMatrix());
      return (
        line +
        `<polyline transform="${matrix}" points="${pts}" fill="none" stroke="${this.stroke}" ` +
        `stroke-width="${this.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" />\n`
      );
    },
  });

type StickyLike = fabric.Textbox & MinotObject & { minNoteHeight: number };

/**
 * Sticky note: a Textbox drawn on a coloured square. Width is fixed (wraps), height grows with text.
 * The padding is part of the object's dimensions so clicks anywhere on the note hit it.
 */
export const MinotSticky: new (text: string, options?: fabric.ITextboxOptions & { noteColor?: string }) => StickyLike =
  fabric.util.createClass(fabric.Textbox, {
    type: 'minotSticky',
    noteColor: '#fff3a3',
    minNoteHeight: STICKY_SIZE - 2 * STICKY_PADDING,
    objectCaching: false, // the note is drawn outside the text box
    splitByGrapheme: false,

    initDimensions(this: StickyLike) {
      (this as unknown as { callSuper: (name: string) => void }).callSuper('initDimensions');
      if (this.height !== undefined && this.height < this.minNoteHeight) {
        this.height = this.minNoteHeight;
      }
    },

    _getNonTransformedDimensions(this: StickyLike) {
      const d = (this as unknown as { callSuper: (name: string) => { x: number; y: number } })
        .callSuper('_getNonTransformedDimensions');
      return { x: d.x + 2 * STICKY_PADDING, y: d.y + 2 * STICKY_PADDING };
    },

    // Text hit-testing measures from the object's top-left; the text starts inside the padding.
    getLocalPointer(this: StickyLike, e: Event, pointer?: { x: number; y: number }) {
      const p = (this as unknown as { callSuper: (name: string, ...a: unknown[]) => { x: number; y: number } })
        .callSuper('getLocalPointer', e, pointer);
      return { x: p.x - STICKY_PADDING * (this.scaleX || 1), y: p.y - STICKY_PADDING * (this.scaleY || 1) };
    },

    _renderBackground(this: StickyLike, ctx: CanvasRenderingContext2D) {
      const d = this._getNonTransformedDimensions();
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = this.noteColor || '#fff3a3';
      ctx.fillRect(-d.x / 2, -d.y / 2, d.x, d.y);
      ctx.restore();
    },

    toSVG(this: StickyLike, reviver?: (s: string) => string) {
      const d = this._getNonTransformedDimensions();
      const matrix = util.matrixToSVG(this.calcTransformMatrix());
      const text = (this as unknown as { callSuper: (name: string, r?: unknown) => string }).callSuper('toSVG', reviver);
      return (
        `<rect transform="${matrix}" x="${-d.x / 2}" y="${-d.y / 2}" width="${d.x}" height="${d.y}" ` +
        `fill="${this.noteColor}" />\n` +
        text
      );
    },
  });

/** Absolute (canvas-space) endpoints of a line or arrow, wherever it has been moved, scaled or grouped. */
export function getEndpoints(line: fabric.Line): [fabric.Point, fabric.Point] {
  const p = line.calcLinePoints();
  const m = line.calcTransformMatrix();
  return [
    fabric.util.transformPoint(new fabric.Point(p.x1, p.y1), m),
    fabric.util.transformPoint(new fabric.Point(p.x2, p.y2), m),
  ];
}

/** Move a (non-grouped) line's endpoints to absolute points; resets rotation and scale. */
export function setEndpoints(line: fabric.Line, a: { x: number; y: number }, b: { x: number; y: number }): void {
  line.set({ angle: 0, scaleX: 1, scaleY: 1, flipX: false, flipY: false });
  line.set({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  line.setCoords();
}

/** Endpoint handles for lines and arrows (instead of scale/rotate handles). */
export function endpointControls(onDrag?: (line: LineLike, which: 'start' | 'end', p: fabric.Point) => void) {
  const make = (which: 'start' | 'end') =>
    new fabric.Control({
      cursorStyle: 'crosshair',
      actionName: 'modifyLine',
      positionHandler(_dim, _finalMatrix, obj: fabric.Object) {
        const [a, b] = getEndpoints(obj as fabric.Line);
        const p = which === 'start' ? a : b;
        const vpt = obj.canvas?.viewportTransform ?? [1, 0, 0, 1, 0, 0];
        return fabric.util.transformPoint(p, vpt);
      },
      actionHandler(_e, transform, x, y) {
        const line = transform.target as LineLike;
        const [a, b] = getEndpoints(line);
        const p = new fabric.Point(x, y);
        setEndpoints(line, which === 'start' ? p : a, which === 'start' ? b : p);
        onDrag?.(line, which, p);
        return true;
      },
      render: controlsUtils.renderCircleControl,
    });
  return { start: make('start'), end: make('end') };
}
