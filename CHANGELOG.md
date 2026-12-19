# Changelog

## 0.2.0 (2026-10-15)

Built for ACinch Drive whiteboards. Plan: `docs/plans/2026-10-15-acinch-whiteboard.md`.

### Added

- `--minot-image-filter`: a counter-filter for images, so a dark-mode `--minot-canvas-filter` does not recolour photos (needs `CanvasRenderingContext2D.filter`).
- Controller (`src/core/controller.ts`): the host-facing logic in plain TypeScript around one `fabric.Canvas`, testable without React.
- Change tracking: `onChange` receives `{ upserted, deleted }` once per interaction (debounced, `changeDebounceMs`); `applyRemoteChanges` applies another client's changes without emitting.
- Shapes: sticky note, pen (free drawing), arrow with shape bindings that follow the bound shape, image by `imageRef` with a host `resolveImageUrl`.
- Fractional z-order on `ShapeData.z`: a reorder changes one shape.
- Infinite canvas: the board fills its parent; wheel pans, Ctrl/⌘+wheel and pinch zoom at the pointer, space / H / middle-drag pan.
- Host API on `CanvasProvider`: `readOnly`, `onRequestImage`, `labels` (i18n, English defaults in `DEFAULT_LABELS`); on `useCanvas()`: `exportPNG`, `exportSVG`, `addImage`, `undo` / `redo`, zoom helpers.
- Theming through CSS variables (`--minot-canvas-bg`, `--minot-grid-color`, `--minot-canvas-filter` for dark mode).
- Keyboard shortcuts for tools, duplicate, select all, zoom, nudge and z-order.
- React 19 is supported alongside React 18.

### Changed

- One `activeTool` replaces the separate placement mode. Shapes are drag-to-size (a click gives the default size); the tool returns to select after a shape, except pen.
- `useDrawingMode` and `usePlacementMode` are removed; `useCreationTools` and `useViewportGestures` replace them.

### Note on history

The individual October 2026 commits for this release were lost from the local repository on 2026-12-17 before they were pushed. This release is recorded as one commit on top of 0.1.0. The changelog text written in October was lost with them; this entry was rewritten from the plan and the code.

## 0.1.0 (2026-02-05)

First published version.
