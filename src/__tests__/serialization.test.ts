import { fabric } from 'fabric';
import { dataToShape, shapeToData } from '../shapes/serialization';
import { MinotArrow, MinotSticky } from '../shapes/classes';
import type { ShapeData } from '../types';
import { DEFAULT_STYLES } from '../types';

const base = { angle: 0, scaleX: 1, scaleY: 1, z: 1 };
const outline = { borderColor: '#ff0000', borderWidth: 3, backgroundColor: '#00ff00' };
const lineStyles = { ...outline, backgroundColor: 'transparent' };
const textStyles = {
  borderColor: DEFAULT_STYLES.borderColor,
  borderWidth: DEFAULT_STYLES.borderWidth,
  backgroundColor: 'transparent',
  fontFamily: 'Georgia',
  fontSize: 24,
  fontColor: '#123456',
};

const cases: ShapeData[] = [
  { ...base, id: 'r', type: 'rectangle', left: 10, top: 20, width: 160, height: 100, angle: 30, scaleX: 1.5, styles: outline },
  { ...base, id: 'c', type: 'circle', left: 5, top: 6, radius: 50, scaleY: 0.5, styles: outline },
  { ...base, id: 't', type: 'triangle', left: 1, top: 2, width: 80, height: 60, styles: outline },
  { ...base, id: 'l', type: 'line', left: 60, top: 50, points: [{ x: 10, y: 20 }, { x: 110, y: 80 }], styles: lineStyles },
  {
    ...base, id: 'a', type: 'arrow', left: 60, top: 50,
    points: [{ x: 110, y: 80 }, { x: 10, y: 20 }], startBinding: 'r', endBinding: null, styles: lineStyles,
  },
  { ...base, id: 'x', type: 'text', left: 40, top: 40, text: 'Hello\nworld', styles: textStyles },
  {
    ...base, id: 's', type: 'sticky', left: 300, top: 100, width: 168, text: 'Remember the milk',
    styles: { ...textStyles, backgroundColor: '#ffc6d9' },
  },
  {
    ...base, id: 'p', type: 'pen', left: 12.5, top: 7.25, angle: 10,
    path: [['M', 0, 0], ['Q', 10, 5, 20, 10], ['L', 30, 40]],
    styles: lineStyles,
  },
  {
    ...base, id: 'i', type: 'image', left: 0, top: 0, width: 640, height: 480, scaleX: 0.5, scaleY: 0.5,
    imageRef: 'drive-item-123',
    styles: { borderColor: DEFAULT_STYLES.borderColor, borderWidth: 0, backgroundColor: 'transparent' },
  },
];

describe('shape serialization round-trip', () => {
  it.each(cases.map((c) => [c.type, c] as const))('%s', (_type, data) => {
    const obj = dataToShape(data);
    expect(obj).not.toBeNull();
    expect(shapeToData(obj!)).toEqual(data);
  });

  it('builds the right Fabric classes', () => {
    expect(dataToShape(cases.find((c) => c.type === 'arrow')!)).toBeInstanceOf(MinotArrow);
    expect(dataToShape(cases.find((c) => c.type === 'sticky')!)).toBeInstanceOf(MinotSticky);
    expect(dataToShape(cases.find((c) => c.type === 'pen')!)).toBeInstanceOf(fabric.Path);
  });

  it('keeps line endpoints after the line is dragged', () => {
    const line = dataToShape(cases.find((c) => c.type === 'line')!)!;
    line.set({ left: (line.left ?? 0) + 100, top: (line.top ?? 0) + 10 });
    expect(shapeToData(line).points).toEqual([{ x: 110, y: 30 }, { x: 210, y: 90 }]);
  });

  it('never stores an image URL, only the ref', async () => {
    const resolveImageUrl = jest.fn(async () => 'https://signed.example/abc?sig=secret');
    const obj = dataToShape(cases.find((c) => c.type === 'image')!, undefined, { resolveImageUrl });
    await Promise.resolve();
    expect(resolveImageUrl).toHaveBeenCalledWith('drive-item-123');
    expect(JSON.stringify(shapeToData(obj!))).not.toContain('signed.example');
  });

  it('emits plain JSON (Yjs-safe)', () => {
    for (const c of cases) {
      const data = shapeToData(dataToShape(c)!);
      expect(JSON.parse(JSON.stringify(data))).toEqual(data);
    }
  });
});
