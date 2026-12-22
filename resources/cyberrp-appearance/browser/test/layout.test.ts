import { describe, expect, it } from 'vitest';
import {
  COLUMN_REM,
  frameFits,
  frameMetrics,
  PANEL_REM,
  REFERENCE_HEIGHT,
} from '../src/lib/layout';

/** The two screens the game runs on: 1920x1080 and 2560x1440. */
const SCREENS = [
  { name: '1080p', width: 1920, height: 1080 },
  { name: '1440p', width: 2560, height: 1440 },
];

describe('creation frame sizes', () => {
  it('keeps one rem at 16px on the reference screen', () => {
    expect(frameMetrics(REFERENCE_HEIGHT).remPx).toBe(16);
  });

  it('scales with the height, so the frame keeps its proportions', () => {
    const metrics = frameMetrics(1440);
    expect(metrics.remPx).toBeCloseTo((1440 / 1080) * 16, 5);
    expect(metrics.columnPx).toBeCloseTo(COLUMN_REM * metrics.remPx, 5);
    expect(metrics.panelPx).toBeCloseTo(PANEL_REM * metrics.remPx, 5);
  });

  it('fits on 1080p and on 1440p', () => {
    for (const screen of SCREENS) {
      expect(frameFits(screen.width, screen.height), screen.name).toBe(true);
    }
  });

  it('does not fit on a screen too narrow for the frame', () => {
    expect(frameFits(1024, 1080)).toBe(false);
  });

  it('keeps the action bar readable on both screens', () => {
    for (const screen of SCREENS) {
      const metrics = frameMetrics(screen.height);
      // the bar holds a text-sm line: never below 12px of real height
      expect(metrics.actionBarPx, screen.name).toBeGreaterThanOrEqual(32);
    }
  });
});
