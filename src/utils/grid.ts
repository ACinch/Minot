import type { GridConfig } from '../types';

/**
 * CSS background that draws the grid behind the canvas and follows the viewport.
 * Native CSS keeps the grid out of exports and lets the host theme it with `--minot-grid-color`.
 */
export function gridBackground(config: GridConfig, viewportTransform: number[]): Record<string, string> {
  if (!config.enabled) return { backgroundImage: 'none' };
  const zoom = viewportTransform[0];
  const size = config.size * zoom;
  const line = `var(--minot-grid-color, ${config.color})`;
  return {
    backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
    backgroundSize: `${size}px ${size}px`,
    backgroundPosition: `${viewportTransform[4]}px ${viewportTransform[5]}px`,
  };
}

/**
 * Snaps a coordinate to the nearest grid point
 */
export function snapToGrid(value: number, gridSize: number): number {
  return Math.round(value / gridSize) * gridSize;
}

/**
 * Snaps an object's position to the grid
 */
export function snapObjectToGrid(
  obj: { left?: number; top?: number },
  gridSize: number
): { left: number; top: number } {
  return {
    left: snapToGrid(obj.left || 0, gridSize),
    top: snapToGrid(obj.top || 0, gridSize),
  };
}
