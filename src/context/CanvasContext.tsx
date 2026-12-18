import {
  createContext,
  useContext,
  useRef,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';
import type { fabric } from 'fabric';
import type {
  CanvasContextValue,
  CanvasData,
  ComponentCatalog,
  ExportOptions,
  GridConfig,
  ShapeChanges,
  ViewportState,
} from '../types';
import { DEFAULT_VIEWPORT, DEFAULT_GRID_CONFIG, ZOOM_LIMITS } from '../types';
import { DEFAULT_LABELS, type MinotLabels } from '../labels';
import {
  CANVAS_DATA_VERSION,
  createWhiteboardController,
  type ControllerOptions,
  type WhiteboardController,
} from '../core/controller';
import { useInteractionStore } from '../store/interactionStore';

const CanvasContext = createContext<CanvasContextValue | null>(null);

export interface CanvasProviderProps {
  children: ReactNode;
  catalog: ComponentCatalog;
  /** Canvas size until the Whiteboard has measured its container. */
  width?: number;
  height?: number;
  /** Canvas background. The `--minot-canvas-bg` CSS variable overrides it (use that for theming). */
  backgroundColor?: string;
  initialGridConfig?: Partial<GridConfig>;
  initialViewport?: Partial<ViewportState>;
  /** View only: pan and zoom work, nothing can be selected or edited. */
  readOnly?: boolean;
  /**
   * Called once per user interaction (a drag, a typing pause, a delete, an undo...) with the shapes it
   * changed. Never called for loadData, clearCanvas or applyRemoteChanges.
   */
  onChange?: (changes: ShapeChanges) => void;
  /** Quiet period before an interaction is reported to onChange. Default 100 ms. */
  changeDebounceMs?: number;
  /** Resolve an image shape's `imageRef` to a URL (e.g. a short-lived signed URL). */
  resolveImageUrl?: (imageRef: string) => Promise<string>;
  /** Image tool: let the user pick an image and return its `imageRef` (or nothing to cancel). */
  onRequestImage?: () => Promise<string | null | undefined>;
  /** Translated UI strings; omitted keys fall back to English. */
  labels?: Partial<MinotLabels>;
}

export function CanvasProvider({
  children,
  catalog,
  width = 800,
  height = 600,
  backgroundColor = '#ffffff',
  initialGridConfig,
  initialViewport,
  readOnly = false,
  onChange,
  changeDebounceMs,
  resolveImageUrl,
  onRequestImage,
  labels,
}: CanvasProviderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvas, setCanvas] = useState<fabric.Canvas | null>(null);
  const controllerRef = useRef<WhiteboardController | null>(null);
  const pendingDataRef = useRef<CanvasData | null>(null);
  const [viewport, setViewportState] = useState<ViewportState>({
    ...DEFAULT_VIEWPORT,
    ...initialViewport,
  });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const [gridConfig, setGridConfigState] = useState<GridConfig>({
    ...DEFAULT_GRID_CONFIG,
    ...initialGridConfig,
  });

  // Viewport changes arrive per pointer move; publish them to React once per frame.
  const frameRef = useRef(0);
  const latestViewportRef = useRef<ViewportState | null>(null);
  const onViewportChange = useCallback((vp: ViewportState) => {
    latestViewportRef.current = vp;
    if (frameRef.current) return;
    const publish = () => {
      frameRef.current = 0;
      if (latestViewportRef.current) setViewportState(latestViewportRef.current);
    };
    frameRef.current = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(publish)
      : (setTimeout(publish, 16) as unknown as number);
  }, []);

  const optionsRef = useRef<ControllerOptions>({ catalog });
  optionsRef.current = { catalog, onChange, changeDebounceMs, resolveImageUrl, backgroundColor, onViewportChange };

  const emptyData = useCallback(
    (): CanvasData => ({ version: CANVAS_DATA_VERSION, width, height, backgroundColor, shapes: [] }),
    [width, height, backgroundColor]
  );

  const registerCanvas = useCallback((next: fabric.Canvas | null) => {
    controllerRef.current?.dispose();
    controllerRef.current = null;
    if (next) {
      const controller = createWhiteboardController(next, () => optionsRef.current);
      controllerRef.current = controller;
      controller.setViewport(viewportRef.current);
      if (pendingDataRef.current) {
        controller.loadData(pendingDataRef.current);
        pendingDataRef.current = null;
      }
    }
    setCanvas(next);
  }, []);

  // Calls made before the Whiteboard mounted are kept and applied when it registers.
  const loadData = useCallback((data: CanvasData) => {
    if (controllerRef.current) controllerRef.current.loadData(data);
    else pendingDataRef.current = data;
  }, []);

  const applyRemoteChanges = useCallback((changes: ShapeChanges) => {
    if (controllerRef.current) {
      controllerRef.current.applyRemoteChanges(changes);
      return;
    }
    const pending = pendingDataRef.current ?? emptyData();
    const gone = new Set([...changes.deleted, ...changes.upserted.map((s) => s.id)]);
    pendingDataRef.current = {
      ...pending,
      shapes: [...pending.shapes.filter((s) => !gone.has(s.id)), ...changes.upserted],
    };
  }, [emptyData]);

  const getData = useCallback(
    (): CanvasData => controllerRef.current?.getData() ?? pendingDataRef.current ?? emptyData(),
    [emptyData]
  );

  const clearCanvas = useCallback(() => {
    pendingDataRef.current = null;
    controllerRef.current?.clear();
  }, []);

  const undo = useCallback(() => controllerRef.current?.undo(), []);
  const redo = useCallback(() => controllerRef.current?.redo(), []);
  const duplicateSelection = useCallback(() => controllerRef.current?.duplicateSelection(), []);
  const deleteSelection = useCallback(() => controllerRef.current?.deleteSelection(), []);
  const selectAll = useCallback(() => controllerRef.current?.selectAll(), []);

  const addImage = useCallback(
    async (imageRef: string) => (controllerRef.current ? controllerRef.current.addImage(imageRef) : null),
    []
  );

  const requestImage = useMemo(() => {
    if (!onRequestImage) return undefined;
    return () => {
      useInteractionStore.getState().setActiveTool('select');
      onRequestImage()
        .then((ref) => (ref ? controllerRef.current?.addImage(ref) : null))
        .catch((err) => console.error('Minot: adding image failed', err));
    };
  }, [onRequestImage]);

  const exportPNG = useCallback(async (options?: ExportOptions) => {
    if (!controllerRef.current) throw new Error('Whiteboard is not mounted');
    return controllerRef.current.exportPNG(options);
  }, []);

  const exportSVG = useCallback((options?: ExportOptions) => {
    if (!controllerRef.current) throw new Error('Whiteboard is not mounted');
    return controllerRef.current.exportSVG(options);
  }, []);

  const setViewport = useCallback((updates: Partial<ViewportState>) => {
    if (controllerRef.current) controllerRef.current.setViewport(updates);
    else setViewportState((prev) => ({ ...prev, ...updates }));
  }, []);

  const zoomIn = useCallback(() => {
    const c = controllerRef.current;
    c?.zoomTo(c.getViewport().zoom * ZOOM_LIMITS.step);
  }, []);
  const zoomOut = useCallback(() => {
    const c = controllerRef.current;
    c?.zoomTo(c.getViewport().zoom / ZOOM_LIMITS.step);
  }, []);
  const resetZoom = useCallback(() => controllerRef.current?.zoomTo(1), []);
  const zoomToFit = useCallback(() => controllerRef.current?.zoomToFit(), []);
  const zoomTo = useCallback(
    (zoom: number, screenPoint?: { x: number; y: number }) => controllerRef.current?.zoomTo(zoom, screenPoint),
    []
  );
  const panBy = useCallback((dx: number, dy: number) => controllerRef.current?.panBy(dx, dy), []);

  const setGridConfig = useCallback((updates: Partial<GridConfig>) => {
    setGridConfigState((prev) => ({ ...prev, ...updates }));
  }, []);

  const mergedLabels = useMemo(() => ({ ...DEFAULT_LABELS, ...labels }), [labels]);

  const value: CanvasContextValue = {
    canvas,
    canvasRef,
    catalog,
    readOnly,
    labels: mergedLabels,
    backgroundColor,
    loadData,
    getData,
    clearCanvas,
    applyRemoteChanges,
    addImage,
    undo,
    redo,
    duplicateSelection,
    deleteSelection,
    selectAll,
    requestImage,
    exportPNG,
    exportSVG,
    viewport,
    setViewport,
    zoomIn,
    zoomOut,
    resetZoom,
    zoomToFit,
    zoomTo,
    panBy,
    gridConfig,
    setGridConfig,
    registerCanvas,
  };

  return (
    <CanvasContext.Provider value={value}>
      {children}
    </CanvasContext.Provider>
  );
}

export function useCanvas(): CanvasContextValue {
  const context = useContext(CanvasContext);
  if (!context) {
    throw new Error('useCanvas must be used within a CanvasProvider');
  }
  return context;
}

export { CanvasContext };
