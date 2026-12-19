import { useCanvas } from '../context/CanvasContext';

export interface ViewportControlsProps {
  className?: string;
  style?: React.CSSProperties;
}

const buttonStyle: React.CSSProperties = {
  minWidth: '28px',
  height: '28px',
  padding: '0 6px',
  color: 'var(--toolbar-button-color, inherit)',
  backgroundColor: 'var(--toolbar-button-bg, transparent)',
  border: 'var(--toolbar-border, 1px solid #e0e0e0)',
  borderRadius: 'var(--toolbar-button-radius, 6px)',
  cursor: 'pointer',
};

/** Zoom out / zoom level (click to reset) / zoom in / zoom to fit. Shown in read-only mode too. */
export function ViewportControls({ className, style }: ViewportControlsProps) {
  const { viewport, labels, zoomIn, zoomOut, resetZoom, zoomToFit } = useCanvas();

  return (
    <div className={className} style={{ display: 'flex', gap: '4px', alignItems: 'center', ...style }}>
      <button type="button" style={buttonStyle} onClick={zoomOut} title={labels.zoomOut} aria-label={labels.zoomOut}>
        −
      </button>
      <button
        type="button"
        style={{ ...buttonStyle, minWidth: '56px' }}
        onClick={resetZoom}
        title={labels.resetZoom}
        aria-label={labels.resetZoom}
      >
        {Math.round(viewport.zoom * 100)}%
      </button>
      <button type="button" style={buttonStyle} onClick={zoomIn} title={labels.zoomIn} aria-label={labels.zoomIn}>
        +
      </button>
      <button type="button" style={buttonStyle} onClick={zoomToFit} title={labels.zoomToFit} aria-label={labels.zoomToFit}>
        ⤢
      </button>
    </div>
  );
}
