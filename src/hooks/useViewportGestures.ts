import { useEffect, useState } from 'react';
import type { fabric } from 'fabric';
import { useCanvas } from '../context/CanvasContext';
import { isEditableTarget, isEditingText } from './useKeyboardShortcuts';

function clientPoint(e: Event): { x: number; y: number } {
  const touch = (e as TouchEvent).touches?.[0];
  if (touch) return { x: touch.clientX, y: touch.clientY };
  return { x: (e as MouseEvent).clientX, y: (e as MouseEvent).clientY };
}

/**
 * Infinite-canvas navigation: wheel pans (Shift+wheel pans sideways), Ctrl/Cmd+wheel and trackpad pinch
 * zoom at the pointer, and dragging pans when `panMode` is on, Space is held, or with the middle button.
 */
export function useViewportGestures(canvas: fabric.Canvas | null, panMode: boolean) {
  const { zoomTo, panBy } = useCanvas();
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isEditableTarget(e.target) || isEditingText(canvas)) return;
      e.preventDefault();
      if (!e.repeat) setSpaceHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };
    const blur = () => setSpaceHeld(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [canvas]);

  useEffect(() => {
    if (!canvas) return;
    const onWheel = (opt: fabric.IEvent) => {
      const e = opt.e as WheelEvent;
      e.preventDefault();
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey) {
        const delta = Math.max(-50, Math.min(50, e.deltaY));
        zoomTo(canvas.getZoom() * Math.exp(-delta * 0.004), canvas.getPointer(e, true));
      } else if (e.shiftKey && !e.deltaX) {
        panBy(-e.deltaY, 0);
      } else {
        panBy(-e.deltaX, -e.deltaY);
      }
    };
    canvas.on('mouse:wheel', onWheel);
    return () => {
      canvas.off('mouse:wheel', onWheel);
    };
  }, [canvas, zoomTo, panBy]);

  const panActive = panMode || spaceHeld;

  useEffect(() => {
    if (!canvas) return;
    let last: { x: number; y: number } | null = null;

    const down = (opt: fabric.IEvent) => {
      const e = opt.e as MouseEvent;
      if (!panActive && e.button !== 1) return;
      last = clientPoint(e);
      setDragging(true);
    };
    const move = (opt: fabric.IEvent) => {
      if (!last) return;
      const p = clientPoint(opt.e);
      panBy(p.x - last.x, p.y - last.y);
      last = p;
    };
    const up = () => {
      if (!last) return;
      last = null;
      setDragging(false);
    };

    canvas.on('mouse:down', down);
    canvas.on('mouse:move', move);
    canvas.on('mouse:up', up);
    return () => {
      canvas.off('mouse:down', down);
      canvas.off('mouse:move', move);
      canvas.off('mouse:up', up);
    };
  }, [canvas, panActive, panBy]);

  return { panActive, dragging };
}
