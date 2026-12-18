import { useEffect, useState, useCallback } from 'react';
import { fabric } from 'fabric';
import { useInteractionStore } from '../store/interactionStore';
import type { ShapeStyles, ShapeType } from '../types';
import { DEFAULT_STYLES } from '../types';
import { applyStyles, extractStyles, getShapeType } from '../shapes/serialization';

export interface SelectionProperties {
  borderColor: string | 'mixed';
  borderWidth: number | 'mixed';
  backgroundColor: string | 'mixed';
  fontFamily: string | 'mixed';
  fontSize: number | 'mixed';
  fontColor: string | 'mixed';
  hasSelection: boolean;
  hasTextSelection: boolean;
  /** Selection includes a shape with an outline (not only text/notes/images). */
  hasOutlineSelection: boolean;
  hasStickySelection: boolean;
}

const TEXT_TYPES: ShapeType[] = ['text', 'sticky'];
const OUTLINE_TYPES: ShapeType[] = ['rectangle', 'circle', 'triangle', 'line', 'arrow', 'pen'];

function same<T>(values: T[]): T | 'mixed' {
  return values.every((v) => v === values[0]) ? values[0] : 'mixed';
}

function selectedObjects(canvas: fabric.Canvas | null): fabric.Object[] {
  const active = canvas?.getActiveObject();
  if (!active) return [];
  return active instanceof fabric.ActiveSelection ? active.getObjects() : [active];
}

/**
 * Hook to read and update properties of selected shapes. With nothing selected it edits the
 * styles used for the next new shape.
 */
export function useSelectionProperties(canvas: fabric.Canvas | null) {
  const { selectedIds, currentStyles, setCurrentStyles } = useInteractionStore();
  const [version, setVersion] = useState(0);
  const [properties, setProperties] = useState<SelectionProperties>(() => fromStyles(currentStyles));

  useEffect(() => {
    const objects = selectedObjects(canvas);
    if (objects.length === 0) {
      setProperties(fromStyles(currentStyles));
      return;
    }
    const types = objects.map((o) => getShapeType(o));
    const styles = objects.map((o, i) => extractStyles(o, types[i]));
    const outline = styles.filter((_, i) => OUTLINE_TYPES.includes(types[i]));
    const text = styles.filter((_, i) => TEXT_TYPES.includes(types[i]));
    const fills = styles.filter((_, i) => types[i] !== 'line' && types[i] !== 'arrow' && types[i] !== 'pen' && types[i] !== 'text');
    setProperties({
      borderColor: outline.length ? same(outline.map((s) => s.borderColor)) : currentStyles.borderColor,
      borderWidth: outline.length ? same(outline.map((s) => s.borderWidth)) : currentStyles.borderWidth,
      backgroundColor: fills.length ? same(fills.map((s) => s.backgroundColor)) : currentStyles.backgroundColor,
      fontFamily: text.length ? same(text.map((s) => s.fontFamily ?? 'Arial')) : currentStyles.fontFamily ?? 'Arial',
      fontSize: text.length ? same(text.map((s) => s.fontSize ?? 20)) : currentStyles.fontSize ?? 20,
      fontColor: text.length ? same(text.map((s) => s.fontColor ?? '#000000')) : currentStyles.fontColor ?? '#000000',
      hasSelection: true,
      hasTextSelection: text.length > 0,
      hasOutlineSelection: outline.length > 0,
      hasStickySelection: types.includes('sticky'),
    });
  }, [canvas, selectedIds, currentStyles, version]);

  const update = useCallback(
    (styles: Partial<ShapeStyles>) => {
      const objects = selectedObjects(canvas);
      if (objects.length === 0) {
        setCurrentStyles(styles);
        return;
      }
      objects.forEach((obj) => {
        applyStyles(obj, styles);
        canvas!.fire('object:modified', { target: obj });
      });
      canvas!.requestRenderAll();
      setVersion((v) => v + 1);
    },
    [canvas, setCurrentStyles]
  );

  return {
    properties,
    setBorderColor: useCallback((borderColor: string) => update({ borderColor }), [update]),
    setBorderWidth: useCallback((borderWidth: number) => update({ borderWidth }), [update]),
    setBackgroundColor: useCallback((backgroundColor: string) => update({ backgroundColor }), [update]),
    setFontFamily: useCallback((fontFamily: string) => update({ fontFamily }), [update]),
    setFontSize: useCallback((fontSize: number) => update({ fontSize }), [update]),
    setFontColor: useCallback((fontColor: string) => update({ fontColor }), [update]),
  };
}

function fromStyles(s: ShapeStyles): SelectionProperties {
  return {
    borderColor: s.borderColor,
    borderWidth: s.borderWidth,
    backgroundColor: s.backgroundColor,
    fontFamily: s.fontFamily ?? DEFAULT_STYLES.fontFamily!,
    fontSize: s.fontSize ?? DEFAULT_STYLES.fontSize!,
    fontColor: s.fontColor ?? DEFAULT_STYLES.fontColor!,
    hasSelection: false,
    hasTextSelection: false,
    hasOutlineSelection: false,
    hasStickySelection: false,
  };
}
