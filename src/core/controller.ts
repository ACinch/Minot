import { fabric } from 'fabric';
import type {
  CanvasData,
  ComponentCatalog,
  ExportOptions,
  ShapeChanges,
  ShapeData,
  ViewportState,
} from '../types';
import { ZOOM_LIMITS } from '../types';
import { dataToShape, generateShapeId, prepareObject, shapeToData } from '../shapes/serialization';
import { getEndpoints, setEndpoints, type LineLike, type MinotObject } from '../shapes/classes';
import { isShape, shapeById, updateConnector, updateConnectorsFor } from '../shapes/connectors';
import { getContentBounds } from '../utils/infiniteCanvas';
import { useInteractionStore } from '../store/interactionStore';

export const CANVAS_DATA_VERSION = '1.1.0';
const MAX_IMAGE_SIZE = 480;

export interface ControllerOptions {
  catalog: ComponentCatalog;
  /** Fired once per user interaction with the shapes it changed. Never fired by programmatic calls. */
  onChange?: (changes: ShapeChanges) => void;
  /** Quiet period before a user interaction is reported. Default 100 ms. */
  changeDebounceMs?: number;
  resolveImageUrl?: (imageRef: string) => Promise<string>;
  backgroundColor?: string;
  onViewportChange?: (viewport: ViewportState) => void;
}

export interface WhiteboardController {
  getData(): CanvasData;
  getShapes(): ShapeData[];
  /** Replace everything. Programmatic: no onChange, clears undo history. */
  loadData(data: CanvasData): void;
  /** Remove everything. Programmatic: no onChange, clears undo history. */
  clear(): void;
  /** Mirror changes made elsewhere (e.g. a Yjs update). Programmatic: no onChange. */
  applyRemoteChanges(changes: ShapeChanges): void;
  /** Report pending user changes now instead of after the debounce. */
  flush(): void;
  undo(): void;
  redo(): void;
  addImage(imageRef: string, at?: { x: number; y: number }): Promise<string | null>;
  /** Copy the selected shapes (offset by 20px) and select the copies. */
  duplicateSelection(): void;
  /** Remove the selected shapes. */
  deleteSelection(): void;
  selectAll(): void;
  exportPNG(options?: ExportOptions): Promise<Blob>;
  exportSVG(options?: ExportOptions): string;
  getViewport(): ViewportState;
  setViewport(viewport: Partial<ViewportState>): void;
  /** Zoom keeping `screenPoint` (default: canvas centre) fixed. */
  zoomTo(zoom: number, screenPoint?: { x: number; y: number }): void;
  panBy(dx: number, dy: number): void;
  zoomToFit(): void;
  /** Canvas-space point at the centre of the visible area. */
  viewportCenter(): fabric.Point;
  dispose(): void;
}

type Entry = { data: ShapeData; json: string };
type Handler = (e: fabric.IEvent) => void;

const clampZoom = (z: number) => Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, z));

export function createWhiteboardController(
  canvas: fabric.Canvas,
  getOptions: () => ControllerOptions
): WhiteboardController {
  let snapshot = new Map<string, Entry>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const shapes = () => canvas.getObjects().filter(isShape) as (MinotObject & { id: string })[];

  const build = (data: ShapeData) =>
    dataToShape(
      data,
      getOptions().catalog.shapes.find((item) => item.type === data.type),
      { resolveImageUrl: getOptions().resolveImageUrl }
    );

  // New shapes go on top: z = current max + 1.
  function ensureZ() {
    const all = shapes();
    let max = 0;
    for (const o of all) if (o.z !== undefined && o.z > max) max = o.z;
    for (const o of all) if (o.z === undefined) o.z = ++max;
  }

  function readShapes(): ShapeData[] {
    ensureZ();
    return shapes().map((o) => shapeToData(o));
  }

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function reset() {
    clearTimer();
    snapshot = new Map(readShapes().map((d) => [d.id, { data: d, json: JSON.stringify(d) }]));
  }

  function commit(recordHistory = true): ShapeChanges | null {
    clearTimer();
    const next = new Map<string, Entry>();
    const upserted: ShapeData[] = [];
    const before: Record<string, ShapeData | null> = {};
    const after: Record<string, ShapeData | null> = {};

    for (const data of readShapes()) {
      const json = JSON.stringify(data);
      const prev = snapshot.get(data.id);
      next.set(data.id, { data, json });
      if (!prev || prev.json !== json) {
        upserted.push(data);
        before[data.id] = prev?.data ?? null;
        after[data.id] = data;
      }
    }
    const deleted: string[] = [];
    for (const [id, prev] of snapshot) {
      if (!next.has(id)) {
        deleted.push(id);
        before[id] = prev.data;
        after[id] = null;
      }
    }
    snapshot = next;

    if (upserted.length === 0 && deleted.length === 0) return null;
    if (recordHistory) {
      useInteractionStore.getState().pushHistory({
        type: 'batch',
        timestamp: Date.now(),
        before: JSON.stringify(before),
        after: JSON.stringify(after),
      });
    }
    const changes = { upserted, deleted };
    getOptions().onChange?.(changes);
    return changes;
  }

  function schedule() {
    clearTimer();
    timer = setTimeout(() => commit(), getOptions().changeDebounceMs ?? 100);
  }

  /** Run a programmatic mutation: report pending user edits first, then absorb the mutation silently. */
  function programmatic(mutate: () => void) {
    if (timer) commit();
    mutate();
    reset();
    canvas.requestRenderAll();
  }

  function insertByZ(obj: MinotObject) {
    const objects = canvas.getObjects() as MinotObject[];
    const index = obj.z === undefined ? -1 : objects.findIndex((o) => o.id && o.z !== undefined && o.z > obj.z!);
    if (index < 0) canvas.add(obj);
    else canvas.insertAt(obj, index, false);
  }

  function applyChanges({ upserted, deleted }: ShapeChanges) {
    const affected = new Set([...deleted, ...upserted.map((d) => d.id)]);
    const active = canvas.getActiveObject();
    if (active instanceof fabric.ActiveSelection && active.getObjects().some((o) => affected.has((o as MinotObject).id!))) {
      canvas.discardActiveObject();
    }

    for (const id of deleted) {
      const obj = shapeById(canvas, id);
      if (!obj) continue;
      if (canvas.getActiveObject() === obj) canvas.discardActiveObject();
      canvas.remove(obj);
    }

    for (const data of upserted) {
      const existing = shapeById(canvas, data.id);
      // ponytail: last writer wins; a remote edit to text being typed locally is skipped, the local edit is then reported.
      if (existing && (existing as fabric.IText).isEditing) continue;
      const obj = build(data) as MinotObject | null;
      if (!obj) continue;
      if (existing) {
        const index = canvas.getObjects().indexOf(existing);
        const wasActive = canvas.getActiveObject() === existing;
        canvas.remove(existing);
        canvas.insertAt(obj, index, false);
        if (wasActive) canvas.setActiveObject(obj);
      } else {
        insertByZ(obj);
      }
    }
    updateConnectorsFor(canvas, affected);
  }

  function applyRecord(record: Record<string, ShapeData | null>) {
    const changes: ShapeChanges = { upserted: [], deleted: [] };
    for (const [id, data] of Object.entries(record)) {
      if (data) changes.upserted.push(data);
      else changes.deleted.push(id);
    }
    applyChanges(changes);
    canvas.requestRenderAll();
    commit(false); // undo/redo are user edits: report them, but don't record them again
  }

  function selectedShapes(): MinotObject[] {
    const active = canvas.getActiveObject();
    if (!active) return [];
    const objs = active instanceof fabric.ActiveSelection ? active.getObjects() : [active];
    return objs.filter(isShape);
  }

  function select(objs: fabric.Object[]) {
    canvas.discardActiveObject();
    if (objs.length === 1) canvas.setActiveObject(objs[0]);
    else if (objs.length > 1) canvas.setActiveObject(new fabric.ActiveSelection(objs, { canvas }));
    canvas.requestRenderAll();
  }

  // --- canvas events -------------------------------------------------------

  const idsOf = (target: fabric.Object | undefined): string[] => {
    if (!target) return [];
    const objs = target instanceof fabric.ActiveSelection ? target.getObjects() : [target];
    return objs.map((o) => (o as MinotObject).id).filter((id): id is string => !!id);
  };

  const followConnectors: Handler = (e) => {
    if (updateConnectorsFor(canvas, idsOf(e.target))) canvas.requestRenderAll();
  };

  const onModified: Handler = (e) => {
    const target = e.target as MinotObject | undefined;
    if (target instanceof fabric.Line && !target.group) {
      // Bake a drag into the endpoints so x1..y2 stay the source of truth.
      const [a, b] = getEndpoints(target);
      setEndpoints(target, a, b);
      if (target.shapeType === 'arrow') updateConnector(canvas, target as LineLike);
    }
    followConnectors(e);
    schedule();
  };

  const onTextChanged: Handler = (e) => {
    followConnectors(e);
    schedule();
  };

  const handlers: [string, Handler][] = [
    ['object:added', schedule],
    ['object:removed', schedule],
    ['object:modified', onModified],
    ['text:changed', onTextChanged],
    ['path:created', schedule],
    ['object:moving', followConnectors],
    ['object:scaling', followConnectors],
    ['object:rotating', followConnectors],
    ['object:resizing', followConnectors],
  ];
  for (const [name, handler] of handlers) canvas.on(name, handler);

  // --- viewport ------------------------------------------------------------

  function getViewport(): ViewportState {
    const v = canvas.viewportTransform ?? [1, 0, 0, 1, 0, 0];
    return { zoom: v[0], panX: v[4], panY: v[5] };
  }

  function notifyViewport() {
    getOptions().onViewportChange?.(getViewport());
  }

  function setViewport(update: Partial<ViewportState>) {
    const current = getViewport();
    const zoom = clampZoom(update.zoom ?? current.zoom);
    canvas.setViewportTransform([zoom, 0, 0, zoom, update.panX ?? current.panX, update.panY ?? current.panY]);
    notifyViewport();
  }

  function viewportCenter(): fabric.Point {
    const inv = fabric.util.invertTransform(canvas.viewportTransform ?? [1, 0, 0, 1, 0, 0]);
    return fabric.util.transformPoint(new fabric.Point(canvas.getWidth() / 2, canvas.getHeight() / 2), inv);
  }

  // --- export --------------------------------------------------------------

  function exportArea(padding: number) {
    const b = getContentBounds(canvas) ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 };
    return {
      left: b.minX - padding,
      top: b.minY - padding,
      width: b.maxX - b.minX + 2 * padding,
      height: b.maxY - b.minY + 2 * padding,
    };
  }

  function withExportState<T>(background: string | null | undefined, render: () => T): T {
    const vpt = canvas.viewportTransform;
    const bg = canvas.backgroundColor;
    canvas.viewportTransform = [1, 0, 0, 1, 0, 0];
    canvas.backgroundColor = background === undefined ? '#ffffff' : background ?? '';
    try {
      return render();
    } finally {
      canvas.viewportTransform = vpt;
      canvas.backgroundColor = bg;
    }
  }

  return {
    getShapes: readShapes,

    getData() {
      return {
        version: CANVAS_DATA_VERSION,
        width: canvas.getWidth(),
        height: canvas.getHeight(),
        backgroundColor: getOptions().backgroundColor ?? '#ffffff',
        shapes: readShapes(),
      };
    },

    loadData(data) {
      programmatic(() => {
        canvas.discardActiveObject();
        canvas.remove(...canvas.getObjects());
        const list = data.shapes.every((s) => s.z !== undefined)
          ? [...data.shapes].sort((a, b) => a.z! - b.z!)
          : data.shapes;
        for (const shape of list) {
          const obj = build(shape);
          if (obj) canvas.add(obj);
        }
        updateConnectorsFor(canvas);
      });
      useInteractionStore.getState().clearHistory();
    },

    clear() {
      programmatic(() => {
        canvas.discardActiveObject();
        canvas.remove(...canvas.getObjects());
      });
      useInteractionStore.getState().clearHistory();
    },

    applyRemoteChanges(changes) {
      programmatic(() => applyChanges(changes));
    },

    flush() {
      if (timer) commit();
    },

    undo() {
      if (timer) commit();
      const action = useInteractionStore.getState().undo();
      if (action) applyRecord(JSON.parse(action.before));
    },

    redo() {
      if (timer) commit();
      const action = useInteractionStore.getState().redo();
      if (action) applyRecord(JSON.parse(action.after));
    },

    async addImage(imageRef, at) {
      const resolve = getOptions().resolveImageUrl;
      if (!resolve) throw new Error('addImage needs a resolveImageUrl prop on CanvasProvider');
      const url = await resolve(imageRef);
      const el = await new Promise<HTMLImageElement | null>((done) =>
        (fabric.util.loadImage as unknown as (
          url: string,
          cb: (img: HTMLImageElement | null, isError?: boolean) => void,
          ctx: null,
          crossOrigin: string
        ) => void)(url, (img, isError) => done(isError || !img ? null : img), null, 'anonymous')
      );
      if (!el) return null;
      const w = el.naturalWidth || el.width;
      const h = el.naturalHeight || el.height;
      const scale = Math.min(1, MAX_IMAGE_SIZE / Math.max(w, h, 1));
      const center = at ?? viewportCenter();
      const image = new fabric.Image(el, {
        left: center.x - (w * scale) / 2,
        top: center.y - (h * scale) / 2,
        scaleX: scale,
        scaleY: scale,
      }) as fabric.Image & MinotObject;
      image.id = generateShapeId();
      image.shapeType = 'image';
      image.imageRef = imageRef;
      prepareObject(image, 'image');
      canvas.add(image);
      canvas.setActiveObject(image);
      canvas.requestRenderAll();
      return image.id;
    },

    duplicateSelection() {
      const offset = 20;
      const copies = selectedShapes()
        .map((obj) => {
          const data = shapeToData(obj);
          return build({
            ...data,
            id: generateShapeId(),
            z: undefined,
            left: data.left + offset,
            top: data.top + offset,
            points: data.points?.map((p) => ({ x: p.x + offset, y: p.y + offset })),
            // ponytail: copies drop their bindings; remap them when both ends are copied if users ask.
            startBinding: data.type === 'arrow' ? null : undefined,
            endBinding: data.type === 'arrow' ? null : undefined,
          });
        })
        .filter((o): o is fabric.Object => !!o);
      copies.forEach((o) => canvas.add(o));
      select(copies);
    },

    deleteSelection() {
      const objs = selectedShapes();
      canvas.discardActiveObject();
      if (objs.length) canvas.remove(...objs);
      canvas.requestRenderAll();
    },

    selectAll() {
      select(shapes());
    },

    async exportPNG(options = {}) {
      const area = exportArea(options.padding ?? 16);
      const el = withExportState(options.background, () =>
        (canvas as unknown as { toCanvasElement: (m: number, c: object) => HTMLCanvasElement })
          .toCanvasElement(options.scale ?? 2, area)
      );
      return new Promise<Blob>((resolve, reject) =>
        el.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png')
      );
    },

    exportSVG(options = {}) {
      const area = exportArea(options.padding ?? 16);
      return withExportState(options.background, () =>
        canvas.toSVG({
          viewBox: { x: area.left, y: area.top, width: area.width, height: area.height },
          width: String(area.width),
          height: String(area.height),
        } as fabric.IToSVGOptions)
      );
    },

    getViewport,
    setViewport,

    zoomTo(zoom, screenPoint) {
      const p = screenPoint ?? { x: canvas.getWidth() / 2, y: canvas.getHeight() / 2 };
      canvas.zoomToPoint(new fabric.Point(p.x, p.y), clampZoom(zoom));
      notifyViewport();
    },

    panBy(dx, dy) {
      canvas.relativePan(new fabric.Point(dx, dy));
      notifyViewport();
    },

    zoomToFit() {
      const b = getContentBounds(canvas);
      if (!b) {
        setViewport({ zoom: 1, panX: 0, panY: 0 });
        return;
      }
      const margin = 48;
      const w = canvas.getWidth();
      const h = canvas.getHeight();
      const zoom = clampZoom(
        Math.min((w - 2 * margin) / Math.max(b.maxX - b.minX, 1), (h - 2 * margin) / Math.max(b.maxY - b.minY, 1), 1)
      );
      setViewport({
        zoom,
        panX: w / 2 - ((b.minX + b.maxX) / 2) * zoom,
        panY: h / 2 - ((b.minY + b.maxY) / 2) * zoom,
      });
    },

    viewportCenter,

    dispose() {
      if (timer) commit(); // don't lose the last edit on unmount
      for (const [name, handler] of handlers) canvas.off(name, handler);
    },
  };
}
