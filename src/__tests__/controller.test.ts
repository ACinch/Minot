import { fabric } from 'fabric';
import { createWhiteboardController, type ControllerOptions } from '../core/controller';
import { dataToShape, shapeToData } from '../shapes/serialization';
import { getEndpoints, type LineLike, type MinotObject } from '../shapes/classes';
import { useInteractionStore } from '../store/interactionStore';
import { DEFAULT_CATALOG, type CanvasData, type ShapeData } from '../types';

const styles = { borderColor: '#000000', borderWidth: 2, backgroundColor: 'transparent' };

const rect = (id: string, left: number, top: number, extra: Partial<ShapeData> = {}): ShapeData => ({
  id, type: 'rectangle', left, top, width: 100, height: 100, angle: 0, scaleX: 1, scaleY: 1, styles, ...extra,
});

const arrow = (id: string, start: string | null, end: string | null): ShapeData => ({
  id, type: 'arrow', left: 0, top: 0, angle: 0, scaleX: 1, scaleY: 1, styles,
  points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], startBinding: start, endBinding: end,
});

const data = (shapes: ShapeData[]): CanvasData => ({ version: '1.1.0', width: 800, height: 600, backgroundColor: '#fff', shapes });

function setup(extra: Partial<ControllerOptions> = {}) {
  const canvas = new fabric.Canvas(document.createElement('canvas'), { width: 800, height: 600 });
  const onChange = jest.fn();
  const controller = createWhiteboardController(canvas, () => ({
    catalog: DEFAULT_CATALOG,
    onChange,
    changeDebounceMs: 50,
    ...extra,
  }));
  const byId = (id: string) => canvas.getObjects().find((o) => (o as MinotObject).id === id)!;
  return { canvas, controller, onChange, byId };
}

beforeEach(() => {
  jest.useFakeTimers();
  useInteractionStore.getState().clearHistory();
});
afterEach(() => jest.useRealTimers());

describe('onChange', () => {
  it('is not fired by loadData', () => {
    const { controller, onChange } = setup();
    controller.loadData(data([rect('a', 0, 0), rect('b', 200, 0)]));
    jest.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
    expect(controller.getShapes().map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('is not fired by applyRemoteChanges', () => {
    const { controller, onChange } = setup();
    controller.loadData(data([rect('a', 0, 0), rect('b', 200, 0)]));
    controller.applyRemoteChanges({ upserted: [rect('a', 50, 50), rect('c', 400, 0)], deleted: ['b'] });
    jest.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
    const shapes = controller.getShapes();
    expect(shapes.map((s) => s.id).sort()).toEqual(['a', 'c']);
    expect(shapes.find((s) => s.id === 'a')!.left).toBe(50);
  });

  it('is not fired by clear', () => {
    const { controller, onChange } = setup();
    controller.loadData(data([rect('a', 0, 0)]));
    controller.clear();
    jest.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('reports a user edit once, coalesced, with only the changed shape', () => {
    const { canvas, controller, onChange, byId } = setup();
    controller.loadData(data([rect('a', 0, 0), rect('b', 200, 0)]));
    const a = byId('a');
    a.set({ left: 10 });
    canvas.fire('object:modified', { target: a });
    a.set({ left: 20 });
    canvas.fire('object:modified', { target: a });
    jest.advanceTimersByTime(1000);
    expect(onChange).toHaveBeenCalledTimes(1);
    const { upserted, deleted } = onChange.mock.calls[0][0];
    expect(deleted).toEqual([]);
    expect(upserted).toHaveLength(1);
    expect(upserted[0]).toMatchObject({ id: 'a', left: 20 });
  });

  it('reports adds and deletes', () => {
    const { canvas, controller, onChange, byId } = setup();
    controller.loadData(data([rect('a', 0, 0)]));
    canvas.add(dataToShape(rect('n', 300, 300))!);
    canvas.remove(byId('a'));
    jest.advanceTimersByTime(1000);
    expect(onChange).toHaveBeenCalledTimes(1);
    const { upserted, deleted } = onChange.mock.calls[0][0];
    expect(upserted.map((s: ShapeData) => s.id)).toEqual(['n']);
    expect(deleted).toEqual(['a']);
  });

  it('ignores drafts (objects without an id)', () => {
    const { canvas, onChange } = setup();
    canvas.add(dataToShape({ ...rect('', 0, 0) })!);
    jest.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('flushes a pending user edit before applying remote changes', () => {
    const { canvas, controller, onChange, byId } = setup();
    controller.loadData(data([rect('a', 0, 0), rect('b', 200, 0)]));
    const a = byId('a');
    a.set({ left: 10 });
    canvas.fire('object:modified', { target: a });
    controller.applyRemoteChanges({ upserted: [rect('b', 999, 0)], deleted: [] });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].upserted.map((s: ShapeData) => s.id)).toEqual(['a']);
    jest.advanceTimersByTime(1000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('reports undo and redo as changes', () => {
    const { canvas, controller, onChange, byId } = setup();
    controller.loadData(data([rect('a', 0, 0)]));
    const a = byId('a');
    a.set({ left: 50 });
    canvas.fire('object:modified', { target: a });
    jest.advanceTimersByTime(1000);

    controller.undo();
    expect(onChange).toHaveBeenLastCalledWith({ upserted: [expect.objectContaining({ id: 'a', left: 0 })], deleted: [] });
    controller.redo();
    expect(onChange).toHaveBeenLastCalledWith({ upserted: [expect.objectContaining({ id: 'a', left: 50 })], deleted: [] });
  });
});

describe('z-order', () => {
  it('loads in z order and inserts remote shapes by z', () => {
    const { controller } = setup();
    controller.loadData(data([rect('top', 0, 0, { z: 3 }), rect('bottom', 0, 0, { z: 1 })]));
    controller.applyRemoteChanges({ upserted: [rect('middle', 0, 0, { z: 2 })], deleted: [] });
    expect(controller.getShapes().map((s) => s.id)).toEqual(['bottom', 'middle', 'top']);
  });

  it('gives new shapes a z above the rest', () => {
    const { canvas, controller, onChange } = setup();
    controller.loadData(data([rect('a', 0, 0, { z: 7 })]));
    canvas.add(dataToShape(rect('n', 0, 0))!);
    jest.advanceTimersByTime(1000);
    expect(onChange.mock.calls[0][0].upserted[0]).toMatchObject({ id: 'n', z: 8 });
  });
});

describe('bindings', () => {
  it('bound arrows follow their shapes when moved', () => {
    const { canvas, controller, byId } = setup();
    controller.loadData(data([rect('a', 0, 0), rect('b', 400, 0), arrow('x', 'a', 'b')]));

    // a: x 0..100, b: x 400..500, both y 0..100 (plus stroke); the arrow runs between their facing edges.
    const [start, end] = getEndpoints(byId('x') as LineLike);
    expect(start.x).toBeGreaterThan(100);
    expect(start.x).toBeLessThan(115);
    expect(end.x).toBeLessThan(400);
    expect(end.x).toBeGreaterThan(385);

    const b = byId('b');
    b.set({ left: 400, top: 300 });
    canvas.fire('object:moving', { target: b });
    const [, moved] = getEndpoints(byId('x') as LineLike);
    expect(moved.y).toBeGreaterThan(280); // now points at b's new position
    expect(moved.y).toBeLessThan(320);
  });

  it('a moved shape reports its arrow too', () => {
    const { canvas, controller, onChange, byId } = setup();
    controller.loadData(data([rect('a', 0, 0), rect('b', 400, 0), arrow('x', 'a', 'b')]));
    const b = byId('b');
    b.set({ top: 300 });
    canvas.fire('object:moving', { target: b });
    canvas.fire('object:modified', { target: b });
    jest.advanceTimersByTime(1000);
    expect(onChange.mock.calls[0][0].upserted.map((s: ShapeData) => s.id).sort()).toEqual(['b', 'x']);
  });

  it('serializes bindings as shape ids', () => {
    const { controller, byId } = setup();
    controller.loadData(data([rect('a', 0, 0), arrow('x', 'a', null)]));
    expect(shapeToData(byId('x'))).toMatchObject({ startBinding: 'a', endBinding: null });
  });

  it('ignores bindings to missing shapes', () => {
    const { controller } = setup();
    expect(() => controller.loadData(data([arrow('x', 'gone', 'also-gone')]))).not.toThrow();
  });
});

describe('selection operations', () => {
  it('duplicates with new ids and no bindings', () => {
    const { canvas, controller, onChange, byId } = setup();
    controller.loadData(data([rect('a', 0, 0), arrow('x', 'a', null)]));
    canvas.setActiveObject(byId('x'));
    controller.duplicateSelection();
    jest.advanceTimersByTime(1000);
    const [copy] = onChange.mock.calls[0][0].upserted;
    expect(copy.id).not.toBe('x');
    expect(copy).toMatchObject({ type: 'arrow', startBinding: null, endBinding: null });
  });

  it('deletes the selection', () => {
    const { canvas, controller, onChange, byId } = setup();
    controller.loadData(data([rect('a', 0, 0), rect('b', 200, 0)]));
    canvas.setActiveObject(byId('a'));
    controller.deleteSelection();
    jest.advanceTimersByTime(1000);
    expect(onChange.mock.calls[0][0]).toEqual({ upserted: [], deleted: ['a'] });
  });
});
