import { useEffect } from 'react';
import { fabric } from 'fabric';
import { useInteractionStore } from '../store/interactionStore';
import { useCanvas } from '../context/CanvasContext';

/** Mirrors the Fabric selection into the interaction store. */
export function useCanvasEvents() {
  const { canvas } = useCanvas();
  const setSelectedIds = useInteractionStore((s) => s.setSelectedIds);

  useEffect(() => {
    if (!canvas) return;

    const sync = () => {
      const active = canvas.getActiveObject();
      const objs = !active ? [] : active instanceof fabric.ActiveSelection ? active.getObjects() : [active];
      setSelectedIds(objs.map((o) => (o as fabric.Object & { id?: string }).id).filter((id): id is string => !!id));
    };

    canvas.on('selection:created', sync);
    canvas.on('selection:updated', sync);
    canvas.on('selection:cleared', sync);
    return () => {
      canvas.off('selection:created', sync);
      canvas.off('selection:updated', sync);
      canvas.off('selection:cleared', sync);
    };
  }, [canvas, setSelectedIds]);

  return { canvas };
}
