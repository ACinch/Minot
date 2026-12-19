import { useEffect, useRef, useState } from 'react';
import { fabric } from 'fabric';
import { useCanvas } from '../context/CanvasContext';
import { useCanvasEvents } from '../hooks/useCanvasEvents';
import { useShapeInteractions } from '../hooks/useShapeInteractions';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useCreationTools } from '../hooks/useCreationTools';
import { useViewportGestures } from '../hooks/useViewportGestures';
import { useInteractionStore } from '../store/interactionStore';
import { SELECTION_STYLE } from '../types';
import { gridBackground } from '../utils/grid';

/**
 * Images are drawn into the same canvas as the shapes, so `--minot-canvas-filter` would recolour photos too.
 * `--minot-image-filter` is a counter-filter applied while an image is drawn on the live canvas only
 * (keyed by canvas element, so exports to another canvas are untouched).
 * ponytail: needs CanvasRenderingContext2D.filter; browsers without it (Safari before 18) still show
 * filtered images. Upgrade path: a Fabric ColorMatrix filter per image.
 */
const imageFilters = new WeakMap<HTMLCanvasElement, string>();
const renderImage = fabric.Image.prototype.render;
fabric.Image.prototype.render = function (this: fabric.Image, ctx: CanvasRenderingContext2D) {
  const filter = imageFilters.get(ctx.canvas);
  if (!filter) return renderImage.call(this, ctx);
  ctx.save();
  ctx.filter = filter;
  renderImage.call(this, ctx);
  ctx.restore();
};

export interface WhiteboardProps {
  className?: string;
  style?: React.CSSProperties;
  onReady?: (canvas: fabric.Canvas) => void;
}

/**
 * The board. Fills its parent (give the parent a size) and is infinite: pan and zoom move the view.
 *
 * Theming (CSS custom properties, set them on any ancestor):
 * - `--minot-canvas-bg`: board background
 * - `--minot-grid-color`: grid lines
 * - `--minot-canvas-filter`: filter applied to the drawing, e.g. `invert(93%) hue-rotate(180deg)` for
 *   dark mode, so stored colours stay light-mode colours and exports don't change.
 * - `--minot-image-filter`: the inverse of that filter, applied to images only so photos keep their colours,
 *   e.g. `hue-rotate(180deg) invert(100%)`.
 */
export function Whiteboard({ className, style, onReady }: WhiteboardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasElementRef = useRef<HTMLCanvasElement>(null);
  const [fabricCanvas, setFabricCanvas] = useState<fabric.Canvas | null>(null);
  const { canvasRef, registerCanvas, gridConfig, readOnly, backgroundColor } = useCanvas();
  const activeTool = useInteractionStore((s) => s.activeTool);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const gridRef = useRef(gridConfig);
  gridRef.current = gridConfig;

  // Create the Fabric canvas once and hand it to the provider.
  useEffect(() => {
    const element = canvasElementRef.current;
    const container = containerRef.current;
    if (!element || !container) return;

    const canvas = new fabric.Canvas(element, {
      width: container.clientWidth || 800,
      height: container.clientHeight || 600,
      backgroundColor: '',
      selection: true,
      preserveObjectStacking: true,
      uniformScaling: false,
      fireMiddleClick: true,
      stopContextMenu: true,
      targetFindTolerance: 6,
      selectionColor: 'rgba(79, 70, 229, 0.08)',
      selectionBorderColor: SELECTION_STYLE.borderColor,
      selectionLineWidth: 1,
    });

    // Read the counter-filter on every theme change (a class or data attribute on any ancestor).
    const readImageFilter = () => {
      const value = getComputedStyle(container).getPropertyValue('--minot-image-filter').trim();
      imageFilters.set(canvas.getElement(), value && value !== 'none' ? value : '');
      canvas.requestRenderAll();
    };
    readImageFilter();
    const themeObserver = new MutationObserver(readImageFilter);
    themeObserver.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['class', 'data-theme', 'data-wb-theme'] });

    const paintGrid = () => {
      Object.assign(container.style, gridBackground(gridRef.current, canvas.viewportTransform ?? [1, 0, 0, 1, 0, 0]));
    };
    canvas.on('after:render', paintGrid);

    const resize = new (globalThis.ResizeObserver ?? class { observe() {} disconnect() {} })(() => {
      if (!container.clientWidth || !container.clientHeight) return;
      canvas.setDimensions({ width: container.clientWidth, height: container.clientHeight });
    });
    resize.observe(container);

    (canvasRef as React.MutableRefObject<HTMLCanvasElement | null>).current = element;
    registerCanvas(canvas);
    setFabricCanvas(canvas);
    onReadyRef.current?.(canvas);

    return () => {
      themeObserver.disconnect();
      resize.disconnect();
      registerCanvas(null);
      setFabricCanvas(null);
      canvas.dispose();
    };
  }, [canvasRef, registerCanvas]);

  useEffect(() => {
    if (fabricCanvas && containerRef.current) {
      Object.assign(containerRef.current.style, gridBackground(gridConfig, fabricCanvas.viewportTransform ?? [1, 0, 0, 1, 0, 0]));
    }
  }, [fabricCanvas, gridConfig]);

  const { panActive, dragging } = useViewportGestures(fabricCanvas, readOnly || activeTool === 'pan');
  useCanvasEvents();
  useShapeInteractions(fabricCanvas);
  useKeyboardShortcuts(fabricCanvas);
  useCreationTools(fabricCanvas, panActive);

  // What a pointer press does: select/move, draw, or pan.
  useEffect(() => {
    const canvas = fabricCanvas;
    if (!canvas) return;
    const selecting = !panActive && activeTool === 'select';
    canvas.selection = selecting;
    canvas.skipTargetFind = !selecting;
    canvas.isDrawingMode = !panActive && !readOnly && activeTool === 'pen';
    canvas.defaultCursor = panActive ? (dragging ? 'grabbing' : 'grab') : selecting ? 'default' : 'crosshair';
    canvas.hoverCursor = selecting ? 'move' : canvas.defaultCursor;
    canvas.setCursor(canvas.defaultCursor);
    if (readOnly || (activeTool !== 'select' && !panActive)) {
      canvas.discardActiveObject();
      canvas.requestRenderAll();
    }
  }, [fabricCanvas, activeTool, panActive, dragging, readOnly]);

  return (
    <div
      ref={containerRef}
      className={className}
      data-minot-whiteboard=""
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        backgroundColor: `var(--minot-canvas-bg, ${backgroundColor})`,
        touchAction: 'none',
        ...style,
      }}
    >
      <div style={{ position: 'absolute', inset: 0, filter: 'var(--minot-canvas-filter, none)' }}>
        <canvas ref={canvasElementRef} />
      </div>
    </div>
  );
}
