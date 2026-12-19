import { useCanvas } from '../context/CanvasContext';
import { useInteractionStore } from '../store/interactionStore';

/** Undo/redo of this user's own edits. Undo and redo are reported through onChange like any edit. */
export function useHistory() {
  const { undo, redo } = useCanvas();
  const history = useInteractionStore((s) => s.history);
  const historyIndex = useInteractionStore((s) => s.historyIndex);

  return {
    undo,
    redo,
    canUndo: historyIndex >= 0,
    canRedo: historyIndex < history.length - 1,
    historyLength: history.length,
    historyIndex,
  };
}
