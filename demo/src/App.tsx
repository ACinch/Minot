import { useCallback, useRef, useState } from 'react';
import {
  CanvasProvider,
  Whiteboard,
  Toolbar,
  PropertyPanel,
  ViewportControls,
  useCanvas,
  DEFAULT_CATALOG,
  type ShapeChanges,
} from 'minot';

// Stand-in for a drive: image refs resolve to URLs on demand (the host would return a signed URL).
const DEMO_IMAGES: Record<string, string> = {
  'demo-chart': `data:image/svg+xml;utf8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#eef2ff"/>' +
      '<rect x="30" y="110" width="40" height="60" fill="#6366f1"/><rect x="100" y="70" width="40" height="100" fill="#6366f1"/>' +
      '<rect x="170" y="40" width="40" height="130" fill="#6366f1"/><rect x="240" y="90" width="40" height="80" fill="#6366f1"/></svg>'
  )}`,
};
const resolveImageUrl = async (ref: string) => DEMO_IMAGES[ref] ?? '';
const pickImage = async () => 'demo-chart';

// The "remote" side: a read-only board that mirrors the editor through onChange → applyRemoteChanges,
// the same path a host takes through a Yjs Y.Map.
type Mirror = { apply: (c: ShapeChanges) => void };

function MirrorBinder({ mirrorRef }: { mirrorRef: React.MutableRefObject<Mirror | null> }) {
  const { applyRemoteChanges } = useCanvas();
  mirrorRef.current = { apply: applyRemoteChanges };
  return null;
}

function Actions({ log }: { log: (line: string) => void }) {
  const { exportPNG, exportSVG, getData, zoomToFit } = useCanvas();
  // Handy for poking at the board from devtools / e2e.
  (window as unknown as { minot: object }).minot = { exportPNG, exportSVG, getData };

  const download = (name: string, blob: Blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <button className="demo" onClick={() => exportPNG().then((b) => download('board.png', b))}>Export PNG</button>
      <button className="demo" onClick={() => download('board.svg', new Blob([exportSVG()], { type: 'image/svg+xml' }))}>
        Export SVG
      </button>
      <button className="demo" onClick={() => log(`getData: ${getData().shapes.length} shapes`)}>Count</button>
      <button className="demo" onClick={zoomToFit}>Fit</button>
    </div>
  );
}

export default function App() {
  const [dark, setDark] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const mirrorRef = useRef<Mirror | null>(null);

  const log = useCallback((line: string) => setLines((prev) => [line, ...prev].slice(0, 12)), []);

  const onChange = useCallback(
    (changes: ShapeChanges) => {
      const ups = changes.upserted.map((s) => `${s.type}:${s.id.slice(0, 6)}`).join(', ');
      log(`onChange ↑${changes.upserted.length} ✕${changes.deleted.length} ${ups}`);
      mirrorRef.current?.apply(changes);
    },
    [log]
  );

  return (
    <div className={dark ? 'dark' : undefined} style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--demo-bg)', color: 'var(--demo-text)' }}>
      <CanvasProvider
        catalog={DEFAULT_CATALOG}
        initialGridConfig={{ enabled: true }}
        onChange={onChange}
        resolveImageUrl={resolveImageUrl}
        onRequestImage={pickImage}
      >
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '10px 16px', borderBottom: '1px solid var(--demo-border)', background: 'var(--demo-surface)' }}>
          <h1 style={{ fontSize: 18, fontWeight: 600 }}>Minot 0.2 demo</h1>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <Actions log={log} />
            <button className="demo" onClick={() => setDark((d) => !d)}>{dark ? 'Light' : 'Dark'}</button>
          </div>
        </header>

        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <main style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <Whiteboard />
            <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)' }}>
              <Toolbar />
            </div>
            <div style={{ position: 'absolute', bottom: 12, left: 12 }}>
              <ViewportControls />
            </div>
          </main>

          <aside style={{ width: 300, display: 'flex', flexDirection: 'column', gap: 12, padding: 12, borderLeft: '1px solid var(--demo-border)', background: 'var(--demo-surface)' }}>
            <PropertyPanel />
            <div style={{ fontSize: 12, fontWeight: 600 }}>Read-only mirror (onChange → applyRemoteChanges)</div>
            <div style={{ height: 200, border: '1px solid var(--demo-border)', borderRadius: 8, overflow: 'hidden' }}>
              <CanvasProvider catalog={DEFAULT_CATALOG} readOnly resolveImageUrl={resolveImageUrl} initialViewport={{ zoom: 0.25 }}>
                <MirrorBinder mirrorRef={mirrorRef} />
                <Whiteboard />
              </CanvasProvider>
            </div>
            <pre data-testid="change-log" style={{ fontSize: 11, whiteSpace: 'pre-wrap', overflow: 'auto', flex: 1 }}>{lines.join('\n')}</pre>
          </aside>
        </div>
      </CanvasProvider>
    </div>
  );
}
