import { useCallback } from 'react';
import { useCanvas } from '../context/CanvasContext';
import { useInteractionStore } from '../store/interactionStore';
import { SHORTCUT_KEYS } from '../hooks/useKeyboardShortcuts';
import { formatLabel } from '../labels';
import type { ToolMode, ShapeType, CatalogItem } from '../types';

export interface ToolbarProps {
  orientation?: 'horizontal' | 'vertical';
  className?: string;
  style?: React.CSSProperties;
  // Class name overrides
  classNames?: {
    root?: string;
    button?: string;
    buttonActive?: string;
    divider?: string;
    shapeSection?: string;
  };
  // Whether to show built-in tools (select, pan)
  showSelectTool?: boolean;
  showPanTool?: boolean;
}

const defaultStyles = {
  root: {
    display: 'flex',
    gap: 'var(--toolbar-gap, 4px)',
    padding: 'var(--toolbar-padding, 8px)',
    backgroundColor: 'var(--toolbar-bg, #ffffff)',
    color: 'var(--toolbar-color, #1e1e1e)',
    border: 'var(--toolbar-border, 1px solid #e0e0e0)',
    borderRadius: 'var(--toolbar-radius, 8px)',
  } as React.CSSProperties,
  button: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 'var(--toolbar-button-size, 36px)',
    height: 'var(--toolbar-button-size, 36px)',
    padding: 'var(--toolbar-button-padding, 6px)',
    color: 'var(--toolbar-button-color, inherit)',
    backgroundColor: 'var(--toolbar-button-bg, transparent)',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'var(--toolbar-button-border-color, transparent)',
    borderRadius: 'var(--toolbar-button-radius, 6px)',
    cursor: 'pointer',
    transition: 'background-color 0.15s, border-color 0.15s',
  } as React.CSSProperties,
  buttonActive: {
    color: 'var(--toolbar-button-active-color, inherit)',
    backgroundColor: 'var(--toolbar-button-active-bg, #e0e7ff)',
    borderColor: 'var(--toolbar-button-active-border, #4f46e5)',
  } as React.CSSProperties,
  divider: {
    width: 'var(--toolbar-divider-size, 1px)',
    height: 'var(--toolbar-divider-length, 24px)',
    backgroundColor: 'var(--toolbar-divider-color, #e0e0e0)',
    margin: 'var(--toolbar-divider-margin, 0 4px)',
    alignSelf: 'center',
  } as React.CSSProperties,
};

const svg = (children: React.ReactNode) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const SelectIcon = () => svg(<path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z" />);
const PanIcon = () => svg(<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8a8 8 0 0 0 16 0v-3a2 2 0 0 0-4 0" />);

// Default shape icons
const shapeIcons: Record<ShapeType, React.ReactNode> = {
  rectangle: svg(<rect x="3" y="5" width="18" height="14" rx="2" />),
  circle: svg(<ellipse cx="12" cy="12" rx="9" ry="8" />),
  triangle: svg(<path d="M12 3L22 21H2L12 3z" />),
  line: svg(<line x1="4" y1="20" x2="20" y2="4" />),
  arrow: svg(<><line x1="4" y1="20" x2="20" y2="4" /><polyline points="10,4 20,4 20,14" /></>),
  text: svg(<path d="M4 7V4h16v3M9 20h6M12 4v16" />),
  sticky: svg(<path d="M4 4h16v10l-6 6H4z M14 20v-6h6" />),
  pen: svg(<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />),
  image: svg(<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></>),
};

export function Toolbar({
  orientation = 'horizontal',
  className,
  style,
  classNames = {},
  showSelectTool = true,
  showPanTool = true,
}: ToolbarProps) {
  const { catalog, labels, readOnly, requestImage } = useCanvas();
  const activeTool = useInteractionStore((s) => s.activeTool);
  const setActiveTool = useInteractionStore((s) => s.setActiveTool);

  const selectTool = useCallback((tool: ToolMode) => {
    if (tool === 'image') requestImage?.();
    else setActiveTool(tool);
  }, [requestImage, setActiveTool]);

  if (readOnly) return null;

  const shapes = catalog.shapes.filter((item) => item.type !== 'image' || requestImage);

  const title = (tool: ToolMode, label: string) => {
    const key = SHORTCUT_KEYS[tool];
    return key ? formatLabel(labels.toolWithShortcut, { label, key }) : label;
  };

  const button = (tool: ToolMode, label: string, icon: React.ReactNode, key?: string) => {
    const active = activeTool === tool;
    return (
      <button
        key={key ?? tool}
        type="button"
        className={[classNames.button, active && classNames.buttonActive].filter(Boolean).join(' ') || undefined}
        style={{ ...defaultStyles.button, ...(active && defaultStyles.buttonActive) }}
        onClick={() => selectTool(tool)}
        title={title(tool, label)}
        aria-label={label}
        aria-pressed={active}
      >
        {icon}
      </button>
    );
  };

  const vertical = orientation === 'vertical';

  return (
    <div
      className={`${className || ''} ${classNames.root || ''}`.trim() || undefined}
      style={{ ...defaultStyles.root, flexDirection: vertical ? 'column' : 'row', ...style }}
      role="toolbar"
      aria-label={labels.toolbar}
      aria-orientation={orientation}
    >
      {showSelectTool && button('select', labels.select, <SelectIcon />)}
      {showPanTool && button('pan', labels.pan, <PanIcon />)}

      {(showSelectTool || showPanTool) && shapes.length > 0 && (
        <div
          className={classNames.divider}
          style={{
            ...defaultStyles.divider,
            ...(vertical && {
              width: 'var(--toolbar-divider-length, 24px)',
              height: 'var(--toolbar-divider-size, 1px)',
              margin: 'var(--toolbar-divider-margin, 4px 0)',
            }),
          }}
          role="separator"
        />
      )}

      <div
        className={classNames.shapeSection}
        style={{ display: 'flex', flexDirection: vertical ? 'column' : 'row', gap: 'var(--toolbar-gap, 4px)' }}
      >
        {shapes.map((item: CatalogItem) => {
          const label = item.label ?? labels[item.type];
          return button(item.type, label, item.icon || shapeIcons[item.type] || label.charAt(0));
        })}
      </div>
    </div>
  );
}
