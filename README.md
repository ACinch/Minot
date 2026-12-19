# Minot

A React whiteboard on Fabric.js: infinite canvas, shapes, arrows that stay attached to shapes, sticky
notes, freehand pen, images, undo/redo, PNG/SVG export, and a small host API for syncing boards
(e.g. through Yjs). React 18 and 19.

## Installation

```bash
pnpm add minot
```

## Quick start

```tsx
import { CanvasProvider, Whiteboard, Toolbar, PropertyPanel, ViewportControls, DEFAULT_CATALOG } from 'minot';

function Board() {
  return (
    <CanvasProvider catalog={DEFAULT_CATALOG}>
      <div style={{ position: 'relative', height: '100vh' }}>
        <Whiteboard /> {/* fills its parent */}
        <Toolbar style={{ position: 'absolute', top: 12, left: 12 }} />
        <ViewportControls style={{ position: 'absolute', bottom: 12, left: 12 }} />
      </div>
      <PropertyPanel />
    </CanvasProvider>
  );
}
```

`Whiteboard` fills its parent, so give the parent a height. Pick tools with `catalog`
(`{ shapes: [{ type: 'rectangle' }, { type: 'arrow', label: 'Connector' }, ...] }`); `DEFAULT_CATALOG`
has all of them.

## Shapes

| Type | Tool key | Notes |
|---|---|---|
| `rectangle`, `circle` (ellipse), `triangle` | R, O | Drag to size, click for a default size, Shift = square. |
| `line`, `arrow` | L, A | Drag start → end. Arrows started or ended on a shape bind to it (`startBinding` / `endBinding` hold shape ids) and follow it when it moves, resizes or rotates. Endpoint handles re-bind. |
| `text` | T | Click to type. An empty text box disappears. |
| `sticky` | N | Coloured note, fixed width, grows with its text. |
| `pen` | P | Freehand; stored as path commands. |
| `image` | (toolbar) | Stored as an opaque `imageRef`; see below. |

## Host integration (collaboration, persistence)

All shapes serialize to plain-JSON `ShapeData` keyed by `id`, so a host can mirror them into a
`Y.Map('shapes')`:

```tsx
<CanvasProvider
  catalog={DEFAULT_CATALOG}
  onChange={({ upserted, deleted }) => {
    // Once per user interaction (drag, typing pause, delete, undo...), debounced (changeDebounceMs, default 100).
    doc.transact(() => {
      upserted.forEach((s) => shapes.set(s.id, s));
      deleted.forEach((id) => shapes.delete(id));
    }, LOCAL);
  }}
  resolveImageUrl={(ref) => api.signedUrl(ref)}  // called when an image is drawn; the URL is never stored
  onRequestImage={() => pickFromDrive()}          // image tool: return an imageRef, or nothing to cancel
  readOnly={!canEdit}                             // pan/zoom only
  labels={t('whiteboard')}                        // translated UI strings
>
```

```tsx
const { loadData, applyRemoteChanges, exportPNG, exportSVG } = useCanvas();

loadData({ version: '1.1.0', width: 0, height: 0, backgroundColor: '', shapes: [...shapes.values()] });

shapes.observe((event, tx) => {
  if (tx.origin === LOCAL) return;
  applyRemoteChanges({
    upserted: [...event.keysChanged].filter((k) => shapes.has(k)).map((k) => shapes.get(k)),
    deleted: [...event.keysChanged].filter((k) => !shapes.has(k)),
  });
});

const png: Blob = await exportPNG({ scale: 2, padding: 16, background: '#fff' }); // background: null = transparent
const svg: string = exportSVG();
```

- `loadData`, `clearCanvas` and `applyRemoteChanges` are programmatic: they never fire `onChange`.
  Calls made before the `Whiteboard` mounts are kept and applied when it does.
- Undo/redo (Ctrl+Z / Ctrl+Y) only undo the local user's edits, and are reported through `onChange`.
- `ShapeData.z` is a fractional stacking order, so z-order survives an unordered map; reordering one
  shape changes only that shape.
- Remote edits to a text box the local user is typing in are skipped (last writer wins).
- Exported images: `resolveImageUrl` must return CORS-enabled URLs (images load with
  `crossOrigin="anonymous"`), or PNG export fails on a tainted canvas.

Also on `useCanvas()`: `getData`, `undo`, `redo`, `duplicateSelection`, `deleteSelection`, `selectAll`,
`addImage(ref)`, `zoomIn`, `zoomOut`, `resetZoom`, `zoomToFit`, `zoomTo(zoom, point?)`, `panBy(dx, dy)`,
`setViewport`, `viewport`, `gridConfig`, `setGridConfig`, `canvas` (the Fabric canvas).

The same logic is available without React: `createWhiteboardController(fabricCanvas, () => options)`.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| V / H | Select / pan tool |
| R, O, A, L, T, P, N | Rectangle, ellipse, arrow, line, text, pen, sticky note |
| Space + drag, middle-drag | Pan |
| Wheel / Shift+wheel | Pan vertically / horizontally |
| Ctrl/⌘ + wheel, pinch | Zoom at the pointer |
| Ctrl/⌘ + `=` / `-` / `0` | Zoom in / out / to 100% |
| Shift + 1 | Zoom to fit |
| Ctrl/⌘ + Z, Ctrl/⌘ + Y or Shift+Z | Undo, redo |
| Delete / Backspace | Delete selection |
| Ctrl/⌘ + D | Duplicate |
| Ctrl/⌘ + A | Select all |
| Ctrl/⌘ + ] / [ (with Shift: to front / back) | Bring forward / send backward |
| Arrow keys (Shift = 10px) | Nudge |
| Esc | Deselect, back to select tool |
| Shift while resizing | Keep aspect ratio |

Shortcuts are ignored while typing in inputs, textareas, contenteditable elements, or text on the board.
In `readOnly` mode only the zoom shortcuts work.

## Labels (i18n)

Every visible string comes from `labels` (see `DEFAULT_LABELS` for the keys and English defaults).
Omitted keys fall back to English. Tooltips use `toolWithShortcut` (`'{label} ({key})'`).
A catalog item's `label` overrides its tool label.

## Theming

CSS custom properties, set on any ancestor:

| Variable | Default | Purpose |
|---|---|---|
| `--minot-canvas-bg` | `backgroundColor` prop (`#ffffff`) | Board background |
| `--minot-grid-color` | `#e5e5e5` | Grid lines (grid is a CSS background, never exported) |
| `--minot-canvas-filter` | `none` | Filter on the drawing. Dark mode: `invert(93%) hue-rotate(180deg)` keeps stored colours light and exports unchanged |
| `--minot-image-filter` | `none` | The inverse of the canvas filter, applied to images only so photos keep their colours, e.g. `hue-rotate(180deg) invert(100%)` |
| `--toolbar-*` | | `bg`, `color`, `border`, `radius`, `gap`, `padding`, `button-size`, `button-color`, `button-bg`, `button-border-color`, `button-radius`, `button-active-bg`, `button-active-border`, `button-active-color`, `divider-color` |
| `--panel-*` | | `bg`, `color`, `border`, `radius`, `title-color`, `label-color`, `input-bg`, `input-color`, `input-border`, `accent` |

```css
.dark {
  --minot-canvas-bg: #121212;
  --minot-grid-color: #222;
  --minot-canvas-filter: invert(93%) hue-rotate(180deg);
  --toolbar-bg: #18181b;
  --toolbar-color: #f4f4f5;
  --panel-bg: #18181b;
  --panel-color: #f4f4f5;
}
```

All components also accept `className` / `classNames` / `style`.

## Development

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm demo          # demo app on http://localhost:3000 (uses ../src)
```

## License

MIT
