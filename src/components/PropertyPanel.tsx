import { useCallback } from 'react';
import { useSelectionProperties } from '../hooks/useSelectionProperties';
import { useCanvas } from '../context/CanvasContext';
import { PRESET_FONTS, STICKY_COLORS } from '../types';

export interface PropertyPanelProps {
  className?: string;
  style?: React.CSSProperties;
  classNames?: {
    root?: string;
    section?: string;
    sectionTitle?: string;
    row?: string;
    label?: string;
    input?: string;
    select?: string;
  };
}

const inputBase = {
  border: 'var(--panel-input-border, 1px solid #ccc)',
  borderRadius: 'var(--panel-input-radius, 4px)',
  backgroundColor: 'var(--panel-input-bg, #ffffff)',
  color: 'var(--panel-input-color, inherit)',
  fontSize: 'inherit',
};

const defaultStyles = {
  root: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 'var(--panel-gap, 16px)',
    padding: 'var(--panel-padding, 12px)',
    backgroundColor: 'var(--panel-bg, #ffffff)',
    color: 'var(--panel-color, #1e1e1e)',
    border: 'var(--panel-border, 1px solid #e0e0e0)',
    borderRadius: 'var(--panel-radius, 8px)',
    minWidth: 'var(--panel-min-width, 200px)',
    fontSize: 'var(--panel-font-size, 14px)',
  },
  section: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 'var(--panel-section-gap, 8px)',
  },
  sectionTitle: {
    fontWeight: 600,
    fontSize: 'var(--panel-title-size, 12px)',
    textTransform: 'uppercase' as const,
    color: 'var(--panel-title-color, #666)',
    marginBottom: '4px',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
  },
  label: {
    color: 'var(--panel-label-color, inherit)',
    flex: '0 0 auto',
  },
  input: { ...inputBase, flex: '1 1 auto', minWidth: '60px', maxWidth: '100px', padding: '4px 8px' },
  colorInput: { ...inputBase, width: '32px', height: '32px', padding: '2px', cursor: 'pointer' },
  select: { ...inputBase, flex: '1 1 auto', minWidth: '100px', padding: '4px 8px' },
  swatch: { width: '24px', height: '24px', borderRadius: '4px', cursor: 'pointer', padding: 0 },
  textButton: { ...inputBase, padding: '2px 6px', cursor: 'pointer', fontSize: '12px' },
};

const asColor = (value: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

export function PropertyPanel({
  className,
  style,
  classNames = {},
}: PropertyPanelProps) {
  const { canvas, labels, readOnly } = useCanvas();
  const {
    properties,
    setBorderColor,
    setBorderWidth,
    setBackgroundColor,
    setFontFamily,
    setFontSize,
    setFontColor,
  } = useSelectionProperties(canvas);

  const handleBorderWidthChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value, 10);
    if (!isNaN(value) && value >= 0) setBorderWidth(value);
  }, [setBorderWidth]);

  const handleFontSizeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value, 10);
    if (!isNaN(value) && value > 0) setFontSize(value);
  }, [setFontSize]);

  if (readOnly) return null;

  const { hasSelection } = properties;
  const showShape = !hasSelection || properties.hasOutlineSelection;
  const showText = !hasSelection || properties.hasTextSelection;
  const mixed = (v: unknown) => v === 'mixed';
  if (!showShape && !showText && !properties.hasStickySelection) return null;

  const row = (label: string, control: React.ReactNode) => (
    <div className={classNames.row} style={defaultStyles.row}>
      <label className={classNames.label} style={defaultStyles.label}>{label}</label>
      {control}
    </div>
  );

  return (
    <div
      className={`${className || ''} ${classNames.root || ''}`.trim() || undefined}
      style={{ ...defaultStyles.root, ...style }}
    >
      {properties.hasStickySelection && (
        <div className={classNames.section} style={defaultStyles.section}>
          <div className={classNames.sectionTitle} style={defaultStyles.sectionTitle}>{labels.noteSection}</div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }} role="group" aria-label={labels.noteColor}>
            {STICKY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                title={labels.noteColor}
                aria-label={`${labels.noteColor} ${c}`}
                aria-pressed={properties.backgroundColor === c}
                onClick={() => setBackgroundColor(c)}
                style={{
                  ...defaultStyles.swatch,
                  backgroundColor: c,
                  border: properties.backgroundColor === c
                    ? '2px solid var(--panel-accent, #4f46e5)'
                    : 'var(--panel-input-border, 1px solid #ccc)',
                }}
              />
            ))}
          </div>
        </div>
      )}

      {showShape && (
        <div className={classNames.section} style={defaultStyles.section}>
          <div className={classNames.sectionTitle} style={defaultStyles.sectionTitle}>{labels.shapeSection}</div>
          {row(labels.border, (
            <input
              type="color"
              value={asColor(String(properties.borderColor), '#1e1e1e')}
              onChange={(e) => setBorderColor(e.target.value)}
              className={classNames.input}
              style={defaultStyles.colorInput}
              title={labels.borderColor}
              aria-label={labels.borderColor}
            />
          ))}
          {row(labels.borderWidth, (
            <input
              type="number"
              min={0}
              max={20}
              value={mixed(properties.borderWidth) ? '' : properties.borderWidth}
              onChange={handleBorderWidthChange}
              placeholder={mixed(properties.borderWidth) ? labels.mixed : undefined}
              className={classNames.input}
              style={defaultStyles.input}
              title={labels.borderWidthTitle}
              aria-label={labels.borderWidthTitle}
            />
          ))}
          {!properties.hasStickySelection && row(labels.fill, (
            <span style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setBackgroundColor('transparent')}
                aria-pressed={properties.backgroundColor === 'transparent'}
                style={defaultStyles.textButton}
              >
                {labels.noFill}
              </button>
              <input
                type="color"
                value={asColor(String(properties.backgroundColor), '#ffffff')}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className={classNames.input}
                style={defaultStyles.colorInput}
                title={labels.fillColor}
                aria-label={labels.fillColor}
              />
            </span>
          ))}
        </div>
      )}

      {showText && (
        <div className={classNames.section} style={defaultStyles.section}>
          <div className={classNames.sectionTitle} style={defaultStyles.sectionTitle}>{labels.textSection}</div>
          {row(labels.font, (
            <select
              value={mixed(properties.fontFamily) ? '' : properties.fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
              className={classNames.select}
              style={defaultStyles.select}
              title={labels.fontFamily}
              aria-label={labels.fontFamily}
            >
              {mixed(properties.fontFamily) && <option value="" disabled>{labels.mixed}</option>}
              {PRESET_FONTS.map((font) => (
                <option key={font} value={font} style={{ fontFamily: font }}>{font}</option>
              ))}
            </select>
          ))}
          {row(labels.fontSize, (
            <input
              type="number"
              min={8}
              max={200}
              value={mixed(properties.fontSize) ? '' : properties.fontSize}
              onChange={handleFontSizeChange}
              placeholder={mixed(properties.fontSize) ? labels.mixed : undefined}
              className={classNames.input}
              style={defaultStyles.input}
              title={labels.fontSizeTitle}
              aria-label={labels.fontSizeTitle}
            />
          ))}
          {row(labels.fontColor, (
            <input
              type="color"
              value={asColor(String(properties.fontColor), '#1e1e1e')}
              onChange={(e) => setFontColor(e.target.value)}
              className={classNames.input}
              style={defaultStyles.colorInput}
              title={labels.fontColorTitle}
              aria-label={labels.fontColorTitle}
            />
          ))}
        </div>
      )}
    </div>
  );
}
