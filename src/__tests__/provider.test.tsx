import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { CanvasProvider, useCanvas } from '../context/CanvasContext';
import { Whiteboard } from '../components/Whiteboard';
import { Toolbar } from '../components/Toolbar';
import { DEFAULT_CATALOG, type ShapeData } from '../types';

const shape: ShapeData = {
  id: 'a', type: 'rectangle', left: 0, top: 0, width: 50, height: 50, angle: 0, scaleX: 1, scaleY: 1,
  styles: { borderColor: '#000000', borderWidth: 2, backgroundColor: 'transparent' },
};

function Loader({ onData }: { onData: (ids: string[]) => void }) {
  const { loadData, getData } = useCanvas();
  useEffect(() => {
    // Called before the Whiteboard registers its canvas: must be kept and applied later.
    loadData({ version: '1.1.0', width: 800, height: 600, backgroundColor: '#fff', shapes: [shape] });
  }, [loadData]);
  return <button onClick={() => onData(getData().shapes.map((s) => s.id))}>read</button>;
}

describe('CanvasProvider', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('renders translated tool labels with shortcut hints', () => {
    render(
      <CanvasProvider catalog={DEFAULT_CATALOG} labels={{ rectangle: 'Rechteck', toolWithShortcut: '{label} – {key}' }}>
        <Toolbar />
        <Whiteboard />
      </CanvasProvider>
    );
    expect(screen.getByRole('button', { name: 'Rechteck' })).toHaveAttribute('title', 'Rechteck – R');
    expect(screen.getByRole('button', { name: 'Sticky note' })).toHaveAttribute('title', 'Sticky note – N');
    // No onRequestImage: no image tool.
    expect(screen.queryByRole('button', { name: 'Image' })).toBeNull();
  });

  it('hides editing UI when readOnly', () => {
    render(
      <CanvasProvider catalog={DEFAULT_CATALOG} readOnly>
        <Toolbar />
        <Whiteboard />
      </CanvasProvider>
    );
    expect(screen.queryByRole('toolbar')).toBeNull();
  });

  it('applies loadData issued before mount, without firing onChange', () => {
    const onChange = jest.fn();
    const onData = jest.fn();
    render(
      <CanvasProvider catalog={DEFAULT_CATALOG} onChange={onChange}>
        <Loader onData={onData} />
        <Whiteboard />
      </CanvasProvider>
    );
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    act(() => screen.getByRole('button', { name: 'read' }).click());
    expect(onData).toHaveBeenCalledWith(['a']);
    expect(onChange).not.toHaveBeenCalled();
  });
});
