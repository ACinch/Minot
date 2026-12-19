import { useEffect } from 'react';
import type { fabric } from 'fabric';
import { useCanvas } from '../context/CanvasContext';
import { useInteractionStore } from '../store/interactionStore';
import { bringForward, bringToFront, sendBackward, sendToBack } from '../utils/zOrder';
import { SHAPE_CONSTRAINTS, type ToolMode } from '../types';

/** Single-key tool shortcuts (Excalidraw-style), shown in toolbar tooltips. */
export const SHORTCUT_KEYS: Partial<Record<ToolMode, string>> = {
  select: 'V',
  pan: 'H',
  rectangle: 'R',
  circle: 'O',
  arrow: 'A',
  line: 'L',
  text: 'T',
  pen: 'P',
  sticky: 'N',
};

const TOOL_BY_KEY: Record<string, ToolMode> = Object.fromEntries(
  Object.entries(SHORTCUT_KEYS).map(([tool, key]) => [String(key).toLowerCase(), tool as ToolMode])
);

/** True when a key event belongs to a text field rather than the board. */
export function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

export function isEditingText(canvas: fabric.Canvas | null): boolean {
  return !!(canvas?.getActiveObject() as (fabric.Object & { isEditing?: boolean }) | undefined)?.isEditing;
}

/**
 * Board shortcuts. Listens on window and ignores keys typed into inputs, textareas,
 * contenteditable elements and text being edited on the canvas.
 */
export function useKeyboardShortcuts(canvas: fabric.Canvas | null) {
  const {
    catalog,
    readOnly,
    undo,
    redo,
    zoomIn,
    zoomOut,
    resetZoom,
    zoomToFit,
    duplicateSelection,
    deleteSelection,
    selectAll,
  } = useCanvas();
  const setActiveTool = useInteractionStore((s) => s.setActiveTool);

  useEffect(() => {
    if (!canvas) return;

    const nudge = (dx: number, dy: number) => {
      const target = canvas.getActiveObject();
      if (!target) return;
      target.set({ left: (target.left || 0) + dx, top: (target.top || 0) + dy });
      target.setCoords();
      canvas.fire('object:moving', { target });
      canvas.fire('object:modified', { target });
      canvas.requestRenderAll();
    };

    const run = (e: KeyboardEvent, action: () => void) => {
      e.preventDefault();
      action();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || isEditingText(canvas)) return;
      const mod = e.ctrlKey || e.metaKey;

      // Viewport (also in read-only mode)
      if (mod && (e.key === '=' || e.key === '+')) return run(e, zoomIn);
      if (mod && (e.key === '-' || e.key === '_')) return run(e, zoomOut);
      if (mod && e.key === '0') return run(e, resetZoom);
      if (e.shiftKey && e.code === 'Digit1') return run(e, zoomToFit);
      if (readOnly) return;

      if (mod) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) return run(e, undo);
        if (key === 'y' || (key === 'z' && e.shiftKey)) return run(e, redo);
        if (key === 'd') return run(e, duplicateSelection);
        if (key === 'a') return run(e, selectAll);
        if (e.code === 'BracketRight') return run(e, () => (e.shiftKey ? bringToFront : bringForward)(canvas));
        if (e.code === 'BracketLeft') return run(e, () => (e.shiftKey ? sendToBack : sendBackward)(canvas));
        return;
      }
      if (e.altKey) return;

      const step = e.shiftKey ? SHAPE_CONSTRAINTS.nudgeAmountShift : SHAPE_CONSTRAINTS.nudgeAmount;
      switch (e.key) {
        case 'Delete':
        case 'Backspace':
          return run(e, deleteSelection);
        case 'Escape':
          canvas.discardActiveObject();
          canvas.requestRenderAll();
          return setActiveTool('select');
        case 'ArrowUp':
          return run(e, () => nudge(0, -step));
        case 'ArrowDown':
          return run(e, () => nudge(0, step));
        case 'ArrowLeft':
          return run(e, () => nudge(-step, 0));
        case 'ArrowRight':
          return run(e, () => nudge(step, 0));
      }

      const tool = TOOL_BY_KEY[e.key.toLowerCase()];
      if (tool && (tool === 'select' || tool === 'pan' || catalog.shapes.some((s) => s.type === tool))) {
        run(e, () => setActiveTool(tool));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canvas, catalog, readOnly, undo, redo, zoomIn, zoomOut, resetZoom, zoomToFit,
    duplicateSelection, deleteSelection, selectAll, setActiveTool,
  ]);
}
