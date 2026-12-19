// Components
export { Whiteboard, type WhiteboardProps, ViewportControls, type ViewportControlsProps, Toolbar, type ToolbarProps, PropertyPanel, type PropertyPanelProps } from './components';

// Context
export { CanvasProvider, useCanvas, type CanvasProviderProps } from './context/CanvasContext';

// Controller (framework-free core used by CanvasProvider)
export {
  createWhiteboardController,
  CANVAS_DATA_VERSION,
  type WhiteboardController,
  type ControllerOptions,
} from './core/controller';

// Labels (i18n)
export { DEFAULT_LABELS, formatLabel, type MinotLabels } from './labels';

// Store
export { useInteractionStore } from './store/interactionStore';

// Hooks
export {
  useCanvasEvents,
  useShapeCreation,
  useHistory,
  useShapeInteractions,
  useKeyboardShortcuts,
  useSelectionProperties,
  useCreationTools,
  useViewportGestures,
  SHORTCUT_KEYS,
  type SelectionProperties,
} from './hooks';

// Shapes
export {
  createArrow,
  createRectangle,
  createCircle,
  createTriangle,
  createLine,
  createArrowShape,
  createText,
  createSticky,
  shapeFactories,
  lineShapeFactories,
  generateShapeId,
  shapeToData,
  dataToShape,
  extractStyles,
  applyStyles,
  getShapeType,
  MinotArrow,
  MinotSticky,
  getEndpoints,
  setEndpoints,
  updateConnector,
  updateConnectorsFor,
  edgePoint,
  bindableShapeAt,
  type CreateShapeOptions,
  type DataToShapeOptions,
  type MinotObject,
} from './shapes';

// Utils
export {
  gridBackground,
  snapToGrid,
  snapObjectToGrid,
  getContentBounds,
  bringForward,
  sendBackward,
  bringToFront,
  sendToBack,
  type CanvasBounds,
} from './utils';

// Types
export type {
  ShapeType,
  ShapeStyles,
  ShapeData,
  ShapeChanges,
  PathCommand,
  CanvasData,
  CatalogItem,
  ComponentCatalog,
  ToolMode,
  HistoryAction,
  CanvasContextValue,
  InteractionState,
  ViewportState,
  GridConfig,
  ExportOptions,
  PresetFont,
} from './types';

export {
  DEFAULT_STYLES,
  DEFAULT_VIEWPORT,
  DEFAULT_GRID_CONFIG,
  DEFAULT_CATALOG,
  SELECTION_STYLE,
  SHAPE_CONSTRAINTS,
  PRESET_FONTS,
  STICKY_COLORS,
  ZOOM_LIMITS,
} from './types';
