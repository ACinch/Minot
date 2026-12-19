import { useEffect, useRef } from 'react';
import { fabric } from 'fabric';
import { useCanvas } from '../context/CanvasContext';
import { useInteractionStore } from '../store/interactionStore';
import { dataToShape, generateShapeId, prepareObject } from '../shapes/serialization';
import { setEndpoints, STICKY_SIZE, type LineLike, type MinotObject } from '../shapes/classes';
import { bindableShapeAt } from '../shapes/connectors';
import type { ShapeData, ShapeStyles, ShapeType } from '../types';
import { STICKY_COLORS } from '../types';

const BOX_TYPES: ReadonlySet<ShapeType> = new Set(['rectangle', 'circle', 'triangle']);
/** Size used when a box tool is clicked without dragging. */
const DEFAULT_SIZE: Record<string, { w: number; h: number }> = {
  rectangle: { w: 160, h: 100 },
  circle: { w: 100, h: 100 },
  triangle: { w: 100, h: 100 },
};
const CIRCLE_RADIUS = 50;
const DRAG_THRESHOLD = 4;

function draftData(type: ShapeType, styles: ShapeStyles, extra: Partial<ShapeData>): ShapeData {
  return { id: '', type, left: 0, top: 0, angle: 0, scaleX: 1, scaleY: 1, styles, ...extra };
}

/**
 * Pointer handling for the creation tools. Shapes are drafts (no id) until the gesture ends, so one
 * gesture reports one change. Box shapes are drag-to-size (click = default size, Shift = square);
 * line/arrow are drag start→end and arrows bind to the shapes under their ends; text and sticky notes
 * are placed on click and open for typing; pen uses Fabric's free drawing. After a shape the tool goes
 * back to select, except pen.
 */
export function useCreationTools(canvas: fabric.Canvas | null, disabled: boolean) {
  const { catalog, readOnly } = useCanvas();
  const activeTool = useInteractionStore((s) => s.activeTool);
  const currentStyles = useInteractionStore((s) => s.currentStyles);
  const setActiveTool = useInteractionStore((s) => s.setActiveTool);
  const setSelectedIds = useInteractionStore((s) => s.setSelectedIds);
  const stylesRef = useRef(currentStyles);
  stylesRef.current = currentStyles;

  const off = disabled || readOnly;

  // Pen
  useEffect(() => {
    if (!canvas || off || activeTool !== 'pen') return;
    const brush = new fabric.PencilBrush(canvas);
    brush.color = currentStyles.borderColor;
    brush.width = currentStyles.borderWidth;
    (brush as fabric.PencilBrush & { decimate: number }).decimate = 2;
    canvas.freeDrawingBrush = brush;

    const onPath = (e: fabric.IEvent & { path?: fabric.Path }) => {
      const path = e.path as (fabric.Path & MinotObject) | undefined;
      if (!path) return;
      path.id = generateShapeId();
      path.shapeType = 'pen';
      prepareObject(path, 'pen');
    };
    canvas.on('path:created', onPath as (e: fabric.IEvent) => void);
    return () => {
      canvas.off('path:created', onPath as (e: fabric.IEvent) => void);
    };
  }, [canvas, off, activeTool, currentStyles.borderColor, currentStyles.borderWidth]);

  // Box, line, arrow, text, sticky
  useEffect(() => {
    const tool = activeTool as ShapeType;
    const isBox = BOX_TYPES.has(tool);
    const isLine = tool === 'line' || tool === 'arrow';
    const isPlaced = tool === 'text' || tool === 'sticky';
    if (!canvas || off || !(isBox || isLine || isPlaced)) return;

    const styles = (): ShapeStyles => ({
      ...stylesRef.current,
      ...catalog.shapes.find((item) => item.type === tool)?.defaultStyles,
    });

    let draft: MinotObject | null = null;
    let start: fabric.Point | null = null;
    let startBinding: string | null = null;

    const finish = (obj: MinotObject) => {
      setActiveTool('select');
      canvas.setActiveObject(obj);
      setSelectedIds(obj.id ? [obj.id] : []);
      canvas.requestRenderAll();
    };

    const place = (p: fabric.Point) => {
      const s = styles();
      if (tool === 'sticky') {
        const note = dataToShape(draftData('sticky', { ...s, backgroundColor: s.backgroundColor === 'transparent' ? STICKY_COLORS[0] : s.backgroundColor }, {
          left: p.x - STICKY_SIZE / 2,
          top: p.y - STICKY_SIZE / 2,
          text: '',
        })) as fabric.Textbox & MinotObject;
        note.id = generateShapeId();
        canvas.add(note);
        finish(note);
        note.enterEditing();
        return;
      }
      const text = dataToShape(draftData('text', s, { left: p.x, top: p.y - (s.fontSize ?? 20) / 2, text: '' })) as fabric.IText & MinotObject;
      canvas.add(text);
      // A text box becomes a shape when it has text; an empty one disappears (it was never reported).
      text.on('editing:exited', () => {
        if (!(text.text ?? '').trim()) {
          canvas.remove(text);
        } else if (!text.id) {
          text.id = generateShapeId();
          canvas.fire('object:modified', { target: text });
        }
      });
      finish(text);
      text.enterEditing();
    };

    const down = (opt: fabric.IEvent) => {
      const e = opt.e as MouseEvent;
      if (e.button === 1 || e.button === 2 || isPlaced) return;
      const p = canvas.getPointer(e);
      start = new fabric.Point(p.x, p.y);
      if (isLine) {
        startBinding = tool === 'arrow' ? bindableShapeAt(canvas, p)?.id ?? null : null;
        draft = dataToShape(draftData(tool, styles(), { points: [{ x: p.x, y: p.y }, { x: p.x, y: p.y }] })) as MinotObject;
      } else {
        draft = dataToShape(draftData(tool, styles(), {
          left: p.x,
          top: p.y,
          width: 1,
          height: 1,
          radius: CIRCLE_RADIUS,
          scaleX: tool === 'circle' ? 0.01 : 1,
          scaleY: tool === 'circle' ? 0.01 : 1,
        })) as MinotObject;
      }
      draft.set({ selectable: false, evented: false });
      canvas.add(draft);
    };

    const sizeBox = (obj: MinotObject, left: number, top: number, w: number, h: number) => {
      if (tool === 'circle') {
        obj.set({ left, top, scaleX: w / (2 * CIRCLE_RADIUS), scaleY: h / (2 * CIRCLE_RADIUS) });
      } else {
        obj.set({ left, top, width: w, height: h });
      }
      obj.setCoords();
    };

    const move = (opt: fabric.IEvent) => {
      if (!draft || !start) return;
      const p = canvas.getPointer(opt.e);
      if (isLine) {
        setEndpoints(draft as LineLike, start, p);
      } else {
        let w = p.x - start.x;
        let h = p.y - start.y;
        if ((opt.e as MouseEvent).shiftKey) {
          const m = Math.max(Math.abs(w), Math.abs(h));
          w = Math.sign(w || 1) * m;
          h = Math.sign(h || 1) * m;
        }
        sizeBox(draft, Math.min(start.x, start.x + w), Math.min(start.y, start.y + h), Math.max(Math.abs(w), 1), Math.max(Math.abs(h), 1));
      }
      canvas.requestRenderAll();
    };

    const up = (opt: fabric.IEvent) => {
      if (isPlaced) {
        const e = opt.e as MouseEvent;
        if (e.button !== 1 && e.button !== 2) {
          const p = canvas.getPointer(e);
          place(new fabric.Point(p.x, p.y));
        }
        return;
      }
      if (!draft || !start) return;
      const obj = draft;
      const p = canvas.getPointer(opt.e);
      const dragged = Math.hypot(p.x - start.x, p.y - start.y) > DRAG_THRESHOLD;
      draft = null;

      if (isLine) {
        if (!dragged) {
          canvas.remove(obj);
          start = null;
          return;
        }
        if (tool === 'arrow') {
          obj.startBinding = startBinding;
          const end = bindableShapeAt(canvas, p, obj)?.id ?? null;
          obj.endBinding = end && end !== startBinding ? end : null;
        }
      } else if (!dragged) {
        const size = DEFAULT_SIZE[tool];
        sizeBox(obj, p.x - size.w / 2, p.y - size.h / 2, size.w, size.h);
      }
      start = null;
      obj.set({ selectable: true, evented: true });
      obj.id = generateShapeId();
      // Fires the same path as a finished edit: arrows snap to their shapes and the change is reported.
      canvas.fire('object:modified', { target: obj });
      finish(obj);
    };

    canvas.on('mouse:down', down);
    canvas.on('mouse:move', move);
    canvas.on('mouse:up', up);
    return () => {
      canvas.off('mouse:down', down);
      canvas.off('mouse:move', move);
      canvas.off('mouse:up', up);
      if (draft) canvas.remove(draft);
    };
  }, [canvas, off, activeTool, catalog, setActiveTool, setSelectedIds]);
}
