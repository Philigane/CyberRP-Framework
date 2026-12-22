/**
 * The sizes of the creation frame, in `rem`. The page scales with the height
 * of the window (`html { font-size: calc(100vh / 1080 * 16) }`), so a `rem` is
 * 16px on a 1080px high screen and more on a taller one: the frame keeps its
 * proportions on 1080p and on 1440p.
 */

/** Width of the left column of the core frame (the creation shell). */
export const COLUMN_REM = 42;
/** Max width of the appearance / wardrobe panel, on the right of the column. */
export const PANEL_REM = 34;
/** Padding of the panel, in `rem` (Tailwind `p-14` is 3.5rem). */
export const PANEL_PADDING_REM = 3.5;
/** Height of the screen the sizes are computed for, in pixels. */
export const REFERENCE_HEIGHT = 1080;
/** Font size of one `rem`, in pixels, on the reference screen. */
export const REFERENCE_REM_PX = 16;

export interface FrameMetrics {
  /** viewport height the metrics were computed for */
  height: number;
  /** size of one `rem`, in pixels */
  remPx: number;
  /** width of the left column, in pixels */
  columnPx: number;
  /** width of the right panel, in pixels */
  panelPx: number;
  /** width the frame takes on the screen, in pixels */
  totalPx: number;
  /** height of the action bar of the core frame, in pixels (two rows of text) */
  actionBarPx: number;
}

/**
 * The frame sizes on a screen of the given height. The height of the window
 * drives everything: the same proportions on 1080p and on 1440p.
 */
export function frameMetrics(height: number): FrameMetrics {
  const remPx = (height / REFERENCE_HEIGHT) * REFERENCE_REM_PX;
  const columnPx = COLUMN_REM * remPx;
  const panelPx = PANEL_REM * remPx;
  return {
    height,
    remPx,
    columnPx,
    panelPx,
    totalPx: columnPx + panelPx,
    // the bar holds a `text-sm` line (1.5rem) plus its padding (2.5rem)
    actionBarPx: 4 * remPx,
  };
}

/**
 * True when the frame fits on a screen of the given width and height: the
 * column and the panel must not overlap.
 */
export function frameFits(width: number, height: number): boolean {
  return frameMetrics(height).totalPx <= width;
}
