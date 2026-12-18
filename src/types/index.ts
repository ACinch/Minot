import type { fabric } from 'fabric';
import type { MinotLabels } from '../labels';

// Shape types supported by the library
export type ShapeType =
  | 'rectangle'
  | 'circle'
  | 'triangle'
  | 'line'
  | 'arrow'
  | 'text'
  | 'sticky'
  | 'pen'
  | 'image';

// Shape property configuration
export interface ShapeStyles {
  borderColor: string;
  borderWidth: number;
  backgroundColor: string;
  fontFamily?: string;
  fontSize?: number;
  fontColor?: string;
}

/** One SVG path command as Fabric stores it, e.g. `['M', 10, 20]` or `['Q', 1, 2, 3, 4]`. */
export type PathCommand = (string | number)[];

/**
 * Serialized shape. Plain JSON, so it can live in a Y.Map keyed by `id`.
 * Never contains URLs: images carry an opaque `imageRef` the host resolves.
 */
export interface ShapeData {
  id: string;
  type: ShapeType;
  left: number;
  top: number;
  width?: number;
  height?: number;
  radius?: number;
  angle: number;
  scaleX: number;
  scaleY: number;
  styles: ShapeStyles;
  /** Stacking order (fractional). Higher is in front. */
  z?: number;
  // Type-specific data
  text?: string;
  /** line/arrow: absolute start and end points. */
  points?: { x: number; y: number }[];
  /** pen: path commands in the path's own coordinates. */
  path?: PathCommand[];
  /** image: opaque reference passed to `resolveImageUrl`. */
  imageRef?: string;
  /** arrow: id of the shape the start point is bound to. */
  startBinding?: string | null;
  /** arrow: id of the shape the end point is bound to. */
  endBinding?: string | null;
}

/** What changed in one user interaction. `deleted` holds shape ids. */
export interface ShapeChanges {
  upserted: ShapeData[];
  deleted: string[];
}

// Canvas data for JSON import/export
export interface CanvasData {
  version: string;
  width: number;
  height: number;
  backgroundColor: string;
  shapes: ShapeData[];
}

// Component catalog item for shape picker
export interface CatalogItem {
  type: ShapeType;
  /** Toolbar label. Falls back to `labels[type]`. */
  label?: string;
  icon?: React.ReactNode;
  defaultStyles?: Partial<ShapeStyles>;
  // Custom factory for complex shapes
  factory?: (canvas: fabric.Canvas, options: Partial<ShapeData>) => fabric.Object;
}

// Component catalog configuration
export interface ComponentCatalog {
  shapes: CatalogItem[];
}

// Tool modes for canvas interaction
export type ToolMode = 'select' | 'pan' | 'draw' | ShapeType;

// Viewport state for zoom/pan. panX/panY are the viewport translation in screen pixels.
export interface ViewportState {
  zoom: number;
  panX: number;
  panY: number;
}

// Grid configuration
export interface GridConfig {
  enabled: boolean;
  size: number;
  snapToGrid: boolean;
  color: string;
}

// History entry: per-shape state before and after one interaction,
// JSON of Record<shapeId, ShapeData | null> (null = shape absent).
export interface HistoryAction {
  type: 'add' | 'remove' | 'modify' | 'batch';
  timestamp: number;
  before: string;
  after: string;
}

export interface ExportOptions {
  /** Space around the content, in canvas pixels. Default 16. */
  padding?: number;
  /** Background fill. Default white; pass `null` for transparent. */
  background?: string | null;
  /** PNG only: pixel ratio. Default 2. */
  scale?: number;
}

// Canvas context value
export interface CanvasContextValue {
  canvas: fabric.Canvas | null;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  catalog: ComponentCatalog;
  readOnly: boolean;
  labels: MinotLabels;
  backgroundColor: string;
  // Data operations (programmatic: never fire onChange)
  loadData: (data: CanvasData) => void;
  getData: () => CanvasData;
  clearCanvas: () => void;
  applyRemoteChanges: (changes: ShapeChanges) => void;
  // User-level operations (fire onChange)
  addImage: (imageRef: string) => Promise<string | null>;
  undo: () => void;
  redo: () => void;
  duplicateSelection: () => void;
  deleteSelection: () => void;
  selectAll: () => void;
  /** Image tool action; undefined when the host passed no `onRequestImage` (the tool is hidden). */
  requestImage?: () => void;
  // Export
  exportPNG: (options?: ExportOptions) => Promise<Blob>;
  exportSVG: (options?: ExportOptions) => string;
  // Viewport
  viewport: ViewportState;
  setViewport: (viewport: Partial<ViewportState>) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  zoomToFit: () => void;
  /** Zoom keeping a screen point (default: the canvas centre) fixed. */
  zoomTo: (zoom: number, screenPoint?: { x: number; y: number }) => void;
  /** Pan by screen pixels. */
  panBy: (dx: number, dy: number) => void;
  // Grid
  gridConfig: GridConfig;
  setGridConfig: (config: Partial<GridConfig>) => void;
  /** @internal Whiteboard registers its Fabric canvas here. */
  registerCanvas: (canvas: fabric.Canvas | null) => void;
}

// Interaction store state (Zustand)
export interface InteractionState {
  // Current tool
  activeTool: ToolMode;
  setActiveTool: (tool: ToolMode) => void;

  // Selection
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  clearSelection: () => void;

  // Shape styles (applied to new shapes and selection)
  currentStyles: ShapeStyles;
  setCurrentStyles: (styles: Partial<ShapeStyles>) => void;

  // History
  history: HistoryAction[];
  historyIndex: number;
  pushHistory: (action: HistoryAction) => void;
  clearHistory: () => void;
  undo: () => HistoryAction | null;
  redo: () => HistoryAction | null;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Canvas state flags
  isPanning: boolean;
  setIsPanning: (panning: boolean) => void;
  isDrawing: boolean;
  setIsDrawing: (drawing: boolean) => void;
}

// Default styles
export const DEFAULT_STYLES: ShapeStyles = {
  borderColor: '#1e1e1e',
  borderWidth: 2,
  backgroundColor: 'transparent',
  fontFamily: 'Arial',
  fontSize: 20,
  fontColor: '#1e1e1e',
};

/** Every built-in tool. The image tool only shows when the provider has `onRequestImage`. */
export const DEFAULT_CATALOG: ComponentCatalog = {
  shapes: [
    { type: 'rectangle' },
    { type: 'circle' },
    { type: 'arrow' },
    { type: 'line' },
    { type: 'pen' },
    { type: 'text' },
    { type: 'sticky' },
    { type: 'image' },
  ],
};

/** Sticky-note colours offered by the property panel; the first is the default. */
export const STICKY_COLORS = ['#fff3a3', '#ffd6a5', '#ffc6d9', '#c7f0d0', '#c9e4ff', '#e2d4ff'] as const;

// Default viewport state
export const DEFAULT_VIEWPORT: ViewportState = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

export const ZOOM_LIMITS = { min: 0.1, max: 5, step: 1.2 } as const;

// Default grid configuration
export const DEFAULT_GRID_CONFIG: GridConfig = {
  enabled: false,
  size: 20,
  snapToGrid: false,
  color: '#e5e5e5',
};

// Selection styling constant
export const SELECTION_STYLE = {
  borderColor: '#4f46e5',
  cornerColor: '#ffffff',
  cornerStrokeColor: '#4f46e5',
  cornerStyle: 'rect' as const,
  transparentCorners: false,
};

// Shape interaction constraints
export const SHAPE_CONSTRAINTS = {
  minWidth: 16,
  minHeight: 16,
  nudgeAmount: 1,
  nudgeAmountShift: 10,
};

// Preset fonts for text shapes
export const PRESET_FONTS = [
  'Arial',
  'Helvetica',
  'Times New Roman',
  'Georgia',
  'Verdana',
  'Courier New',
  'Comic Sans MS',
  'Impact',
  'Trebuchet MS',
  'Palatino Linotype',
] as const;

export type PresetFont = typeof PRESET_FONTS[number];
