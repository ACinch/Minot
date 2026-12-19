import type { ShapeStyles } from '../types';
import { DEFAULT_STYLES } from '../types';
import type { LineLike } from './classes';
import { dataToShape } from './serialization';

/** An arrow from (x1, y1) to (x2, y2). It has no id until added through a factory or a tool. */
export function createArrow(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  styles: Partial<ShapeStyles> = {}
): LineLike {
  return dataToShape({
    id: '',
    type: 'arrow',
    left: 0,
    top: 0,
    angle: 0,
    scaleX: 1,
    scaleY: 1,
    styles: { ...DEFAULT_STYLES, ...styles },
    points: [{ x: x1, y: y1 }, { x: x2, y: y2 }],
  }) as LineLike;
}
