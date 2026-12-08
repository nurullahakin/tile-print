// Pure layout math. All lengths are millimetres.

export const PAPER = { A4: [210, 297], A3: [297, 420] };
export const UNITS = { mm: 1, cm: 10, m: 1000, in: 25.4 };

function grid({ width, height, paper, orientation, margin, overlap }) {
  const [short, long] = PAPER[paper];
  const [pageWidth, pageHeight] = orientation === 'landscape' ? [long, short] : [short, long];
  const printableWidth = pageWidth - 2 * margin;
  const printableHeight = pageHeight - 2 * margin;
  if (printableWidth <= 0 || printableHeight <= 0) {
    throw new Error('The margins leave no printable area on the paper.');
  }
  if (overlap >= printableWidth || overlap >= printableHeight) {
    throw new Error('Overlap must be smaller than the printable width and height.');
  }
  const stepX = printableWidth - overlap;
  const stepY = printableHeight - overlap;
  const columns = Math.max(1, Math.ceil((width - overlap) / stepX - 1e-9));
  const rows = Math.max(1, Math.ceil((height - overlap) / stepY - 1e-9));
  if (!Number.isSafeInteger(columns * rows)) {
    throw new Error('This layout has too many pages to calculate.');
  }
  return {
    width, height, paper, orientation, pageWidth, pageHeight, printableWidth, printableHeight,
    margin, overlap, stepX, stepY, columns, rows, total: columns * rows,
  };
}

/**
 * orientation: 'portrait' | 'landscape' | 'auto' (picks the one with fewer pages; ties go to portrait).
 */
export function createLayout(options) {
  const { width, height, paper, orientation, margin, overlap } = options;
  if (!PAPER[paper]) throw new Error(`Unknown paper size: ${paper}`);
  if (![width, height, margin, overlap].every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new Error('Enter a positive width and height.');
  }
  if (margin < 0 || overlap < 0) throw new Error('Margin and overlap cannot be negative.');
  if (orientation !== 'auto') return grid(options);
  const candidates = ['portrait', 'landscape'].flatMap(o => {
    try { return [grid({ ...options, orientation: o })]; } catch { return []; }
  });
  if (!candidates.length) return grid({ ...options, orientation: 'portrait' }); // rethrows the reason
  return candidates.reduce((best, c) => (c.total < best.total ? c : best));
}

/**
 * Largest finished size of the given aspect ratio (width / height) that fits a page grid
 * (columns across × rows down).
 * orientation 'auto' picks the one giving the larger print (ties go to portrait).
 * Returns { width, height, orientation }.
 */
export function sizeForPages({ columns, rows, paper, orientation, margin, overlap, aspect }) {
  if (!PAPER[paper]) throw new Error(`Unknown paper size: ${paper}`);
  if (![columns, rows].every(Number.isInteger) || columns < 1 || rows < 1) {
    throw new Error('Enter a whole number of pages, at least 1.');
  }
  if (margin < 0 || overlap < 0) throw new Error('Margin and overlap cannot be negative.');
  const fit = o => {
    const g = grid({ width: 1, height: 1, paper, orientation: o, margin, overlap }); // validates margins/overlap
    let width = columns * g.stepX + overlap;
    let height = rows * g.stepY + overlap;
    if (width / height > aspect) width = height * aspect; else height = width / aspect;
    return { width, height, orientation: o };
  };
  if (orientation !== 'auto') return fit(orientation);
  const candidates = ['portrait', 'landscape'].flatMap(o => { try { return [fit(o)]; } catch { return []; } });
  if (!candidates.length) return fit('portrait'); // rethrows the reason
  return candidates.reduce((best, c) => (c.width * c.height > best.width * best.height + 1e-9 ? c : best));
}

export function tileAt(layout, index) {
  const col = index % layout.columns;
  const row = Math.floor(index / layout.columns);
  const x = col * layout.stepX;
  const y = row * layout.stepY;
  return {
    index, col, row, x, y,
    width: Math.min(layout.printableWidth, layout.width - x),
    height: Math.min(layout.printableHeight, layout.height - y),
  };
}

/** Integer pixel rectangle of the source image that covers the tile. */
export function sourceBounds(layout, tile, imageWidth, imageHeight) {
  const x = Math.max(0, Math.floor(tile.x / layout.width * imageWidth));
  const y = Math.max(0, Math.floor(tile.y / layout.height * imageHeight));
  const right = Math.min(imageWidth, Math.ceil((tile.x + tile.width) / layout.width * imageWidth));
  const bottom = Math.min(imageHeight, Math.ceil((tile.y + tile.height) / layout.height * imageHeight));
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Where to draw a cropped source rectangle on the page (mm, page coordinates), so that it lines up
 * exactly with the tile. The result may extend slightly past the tile and must be clipped.
 */
export function placement(layout, tile, bounds, imageWidth, imageHeight) {
  const sx = layout.width / imageWidth;
  const sy = layout.height / imageHeight;
  return {
    x: layout.margin + bounds.x * sx - tile.x,
    y: layout.margin + bounds.y * sy - tile.y,
    width: bounds.width * sx,
    height: bounds.height * sy,
  };
}

/** Effective print resolution in pixels per inch (the lower of the two axes). */
export function effectiveDpi(layout, imageWidth, imageHeight) {
  return Math.min(imageWidth / (layout.width / 25.4), imageHeight / (layout.height / 25.4));
}

/**
 * Tile indices in print order. Indices themselves are always row-major from the top left.
 * order: 'rows' runs along a row before moving to the next row; 'columns' runs down a column first.
 * start: the corner the first page comes from: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'.
 */
export function pageOrder(layout, order = 'rows', start = 'top-left') {
  const { columns, rows, total } = layout;
  const fromRight = start.endsWith('right');
  const fromBottom = start.startsWith('bottom');
  const index = (row, col) => (fromBottom ? rows - 1 - row : row) * columns + (fromRight ? columns - 1 - col : col);
  const out = new Array(total);
  let n = 0;
  if (order === 'columns') {
    for (let col = 0; col < columns; col++) for (let row = 0; row < rows; row++) out[n++] = index(row, col);
  } else {
    for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) out[n++] = index(row, col);
  }
  return out;
}

/** Arrows for an order/start pair, e.g. '← then ↓' for rows from the top right. */
export function orderArrows(order, start) {
  const h = start.endsWith('right') ? '←' : '→';
  const v = start.startsWith('bottom') ? '↑' : '↓';
  return order === 'columns' ? `${v} then ${h}` : `${h} then ${v}`;
}

export const tileKey = (row, col) => `${row},${col}`;

export const PPI_MIN = 72;    // acceptable only for large prints viewed from 2 m or more
export const PPI_GOOD = 150;  // sharp at arm's length; the usual minimum for posters
export const PPI_IDEAL = 300; // photo quality, holds up to close inspection

/** Image size in pixels needed to print the layout at the given resolution. */
export function resolutionAdvice(layout, ppi) {
  return [Math.ceil(layout.width / 25.4 * ppi), Math.ceil(layout.height / 25.4 * ppi)];
}

export const GUIDE_HEADER = 28; // mm reserved under the top margin for the guide's title, info and assembly lines

/**
 * Assembly-guide page: same paper as the tiles, oriented (independently of the tiles) so the
 * layout map is drawn as large as possible.
 */
export function guidePage(layout) {
  const [short, long] = PAPER[layout.paper];
  const margin = Math.max(layout.margin, 10);
  const coverWidth = (layout.columns - 1) * layout.stepX + layout.printableWidth;
  const coverHeight = (layout.rows - 1) * layout.stepY + layout.printableHeight;
  const option = (orientation, pageWidth, pageHeight) => {
    const areaWidth = pageWidth - 2 * margin;
    const areaHeight = pageHeight - 2 * margin - GUIDE_HEADER;
    const scale = Math.min(areaWidth / coverWidth, areaHeight / coverHeight);
    return { orientation, pageWidth, pageHeight, margin, coverWidth, coverHeight, areaWidth, areaHeight, scale };
  };
  const portrait = option('portrait', short, long);
  const landscape = option('landscape', long, short);
  return landscape.scale > portrait.scale ? landscape : portrait;
}
