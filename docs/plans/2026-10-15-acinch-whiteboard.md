# Minot 0.2.0 — ACinch whiteboard

Date: 2026-10-15. Branch: `feature/acinch-whiteboard`. Not pushed, not published.

Source: ACinch Drive spec §8 and decisions D1 (whiteboards store Yjs state from day one; the host keeps a
`Y.Map('shapes')` keyed by shape id holding `ShapeData`) and D8 (Minot is the engine, we own it;
Excalidraw is the bar for tools, shortcuts and feel, never a dependency or a code source).

## Findings in 0.1.0 that shape the plan

- `CanvasProvider` never receives the Fabric canvas: `Whiteboard` creates its own, so `useCanvas().canvas`
  is always `null` and `loadData`/`getData`/`PropertyPanel`/history do nothing. Fix: `Whiteboard`
  registers its canvas with the provider.
- History pushes `canvas.toJSON()` with an empty `before`, so undo never works. Replace with per-shape
  before/after records taken from the same diff that feeds `onChange`.
- Line/arrow serialization reads `x1..y2`, which go stale after a drag; arrows are Groups (no `x1`).
  Placement clones use `originX: 'center'` but load with `left/top` origin, so shapes jump on reload.
  Text gets a 2px stroke on reload. All fixed by a per-type serializer.
- Grid is hundreds of Fabric lines inside a fixed-size canvas that grows; it does not follow pan/zoom.

## Design

- **Controller** (`src/core/controller.ts`): plain TypeScript around one `fabric.Canvas`, so the
  host-facing logic is unit-testable without React. Owns load/get, change tracking, remote apply,
  undo/redo, connectors, images, viewport, export.
- **Change tracking**: snapshot `Map<id, json>` of `ShapeData`. User-facing canvas events schedule a
  debounced commit (default 100 ms); the commit diffs canvas vs snapshot → `{ upserted, deleted }` →
  `onChange` + one history entry. Programmatic calls (`loadData`, `clearCanvas`, `applyRemoteChanges`)
  flush any pending user commit, mutate, then reset the snapshot, so they never emit. Drafts (shapes
  mid-creation) carry no id and are invisible to the diff, so one interaction emits once.
- **Z-order**: `ShapeData.z` (fractional). New shapes get `max + 1`; reorder sets the midpoint of the
  new neighbours, so a reorder upserts one shape. Remote upserts insert by `z`.
- **Shapes**: `sticky` (Textbox subclass, coloured note, grows with text), `pen` (Fabric free drawing,
  serialized as path commands), `arrow` (Line subclass with head; `startBinding`/`endBinding` shape ids;
  endpoints snap to the bound shape's edge and follow it on move/scale/rotate), `image` (`imageRef`
  only; host `resolveImageUrl(ref)` gives the URL at render time; a 1×1 placeholder keeps the data
  stable while loading).
- **Host API** on `CanvasProvider`: `onChange`, `changeDebounceMs`, `readOnly`, `resolveImageUrl`,
  `onRequestImage`, `labels`. On `useCanvas()`: `applyRemoteChanges`, `exportPNG`, `exportSVG`,
  `addImage`, `undo`/`redo`, zoom helpers.
- **Infinite canvas**: `Whiteboard` fills its parent; pan/zoom via viewport transform (wheel pans,
  Ctrl/⌘+wheel and pinch zoom at the pointer, space/H/middle-drag pans). Grid is a CSS background that
  follows the viewport, so it is themeable and never exported.
- **Theming**: canvas background and grid via `--minot-canvas-bg` / `--minot-grid-color`; dark mode via
  `--minot-canvas-filter` (e.g. `invert(93%) hue-rotate(180deg)`), so stored colours stay light-mode
  colours and exports are unchanged. Toolbar/panel already use `--toolbar-*` / `--panel-*`; remaining
  hard-coded colours move to variables.
- **i18n**: `labels` prop, flat keys, English defaults (`DEFAULT_LABELS`).
- **Shortcuts**: V R O A L T P N H, space-drag, Esc, Del/Backspace, Ctrl+Z/Y/Shift+Z, Ctrl+D, Ctrl+A,
  Ctrl+±/0, Shift+1 (fit), arrows (nudge), Ctrl+]/[ and Ctrl+Shift+]/[ (z-order).
- **Tool model**: one `activeTool`; the separate `placementShape` mode is removed. Shapes are drag-to-size
  (click = default size); text and sticky enter editing on click; the tool returns to select after a
  shape, except pen.

## Steps (one commit each)

1. This plan.
2. React 19: peers `^18 || ^19`, dev deps 19, Testing Library 16, demo on workspace link. Fabric stays on
   v5 (v6 is a rewrite of the API with no feature we need).
3. Canvas registration + controller + change tracking + serializer rewrite.
4. New shapes: sticky, pen, arrow bindings, image.
5. Tools/infinite canvas/shortcuts, readOnly, labels, theming.
6. Export PNG/SVG.
7. Tests (round-trip per type, bindings follow, no onChange on load/remote).
8. Demo, README, CHANGELOG, version 0.2.0.

## Out of scope (recorded, not built)

Multi-point/elbow arrows, diamond, hand-drawn (rough) style, tool lock, copy/paste between boards,
collaborator cursors, comments (host side), image inversion exemption in dark mode.
