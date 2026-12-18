/**
 * Every user-visible string Minot renders. Hosts pass translated values through
 * `<CanvasProvider labels={...}>`; anything omitted falls back to English.
 */
export const DEFAULT_LABELS = {
  // Toolbar
  toolbar: 'Canvas tools',
  select: 'Select',
  pan: 'Pan',
  rectangle: 'Rectangle',
  circle: 'Ellipse',
  triangle: 'Triangle',
  line: 'Line',
  arrow: 'Arrow',
  text: 'Text',
  sticky: 'Sticky note',
  pen: 'Pen',
  image: 'Image',
  /** Tooltip for a tool with a shortcut. `{label}` and `{key}` are replaced. */
  toolWithShortcut: '{label} ({key})',
  // Property panel
  shapeSection: 'Shape',
  textSection: 'Text',
  noteSection: 'Note',
  border: 'Border',
  borderColor: 'Border color',
  borderWidth: 'Width',
  borderWidthTitle: 'Border width',
  fill: 'Fill',
  fillColor: 'Fill color',
  noFill: 'No fill',
  noteColor: 'Note color',
  font: 'Font',
  fontFamily: 'Font family',
  fontSize: 'Size',
  fontSizeTitle: 'Font size',
  fontColor: 'Color',
  fontColorTitle: 'Text color',
  mixed: 'Mixed',
  // Viewport controls
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetZoom: 'Reset zoom',
  zoomToFit: 'Zoom to fit',
};

export type MinotLabels = typeof DEFAULT_LABELS;

/** Fill a `{name}` template. */
export function formatLabel(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}
