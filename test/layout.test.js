import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayout, tileAt, sourceBounds, placement, effectiveDpi, guidePage, resolutionAdvice, pageOrder, sizeForPages } from '../src/layout.js';

const config = { width: 400, height: 500, paper: 'A4', orientation: 'portrait', margin: 10, overlap: 10 };

test('tiles cover the target at physical size with the requested overlap', () => {
  const layout = createLayout(config);
  assert.equal(layout.columns, 3);
  assert.equal(layout.rows, 2);
  assert.equal(layout.stepX, 180);
  assert.equal(layout.stepY, 267);
  assert.deepEqual(tileAt(layout, 5), { index: 5, col: 2, row: 1, x: 360, y: 267, width: 40, height: 233 });
});

test('exact boundaries do not add an extra page, even with float noise', () => {
  assert.equal(createLayout({ ...config, width: 370, height: 277 }).total, 2);
  assert.equal(createLayout({ ...config, width: 370 + 1e-12, height: 277 }).total, 2);
  assert.equal(createLayout({ ...config, width: 190, height: 277 }).total, 1);
});

test('A3 landscape swaps dimensions and rejects impossible settings', () => {
  const layout = createLayout({ ...config, paper: 'A3', orientation: 'landscape' });
  assert.deepEqual([layout.pageWidth, layout.pageHeight], [420, 297]);
  assert.throws(() => createLayout({ ...config, overlap: 190 }), /Overlap/);
  assert.throws(() => createLayout({ ...config, margin: 105 }), /margins/);
  assert.throws(() => createLayout({ ...config, width: 0 }), /positive/);
  assert.throws(() => createLayout({ ...config, overlap: -1 }), /negative/);
});

test('auto orientation picks the layout with fewer pages', () => {
  // 1000 x 190 mm strip: landscape A4 (277 printable wide) needs far fewer pages than portrait.
  const layout = createLayout({ ...config, width: 1000, height: 180, orientation: 'auto' });
  assert.equal(layout.orientation, 'landscape');
  const tall = createLayout({ ...config, width: 180, height: 1000, orientation: 'auto' });
  assert.equal(tall.orientation, 'portrait');
});

test('very large targets are supported', () => {
  const layout = createLayout({ ...config, width: 20000, height: 10000 });
  assert.equal(layout.total, layout.columns * layout.rows);
  assert.ok(layout.total > 3000);
});

test('source bounds include pixels intersecting the tile', () => {
  const layout = createLayout(config);
  assert.deepEqual(sourceBounds(layout, tileAt(layout, 5), 400, 500), { x: 360, y: 267, width: 40, height: 233 });
});

test('placement aligns a cropped source rectangle with its tile', () => {
  const layout = createLayout(config);
  const tile = tileAt(layout, 4); // row 1, col 1
  const bounds = sourceBounds(layout, tile, 123, 77); // awkward pixel grid -> fractional edges
  const p = placement(layout, tile, bounds, 123, 77);
  // The drawn image must start at or before the tile's top-left and end at or after its bottom-right.
  assert.ok(p.x <= layout.margin + 1e-9 && p.y <= layout.margin + 1e-9);
  assert.ok(p.x + p.width >= layout.margin + tile.width - 1e-9);
  assert.ok(p.y + p.height >= layout.margin + tile.height - 1e-9);
  // ...and by less than one source pixel.
  assert.ok(layout.margin - p.x < 400 / 123 && layout.margin - p.y < 500 / 77);
});

test('effective dpi uses the lower axis', () => {
  const layout = createLayout({ ...config, width: 254, height: 254 });
  assert.equal(effectiveDpi(layout, 3000, 1500), 150);
});

test('guide page orients to fit the layout map largest, independent of tile orientation', () => {
  // Wide layout on portrait tiles -> landscape guide.
  const wide = guidePage(createLayout({ ...config, width: 600, height: 375 }));
  assert.equal(wide.orientation, 'landscape');
  assert.deepEqual([wide.pageWidth, wide.pageHeight], [297, 210]);
  // Tall layout on landscape tiles -> portrait guide.
  const tall = guidePage(createLayout({ ...config, width: 300, height: 1500, orientation: 'landscape' }));
  assert.equal(tall.orientation, 'portrait');
  // The map always fits inside the area under the header.
  for (const g of [wide, tall]) {
    assert.ok(g.coverWidth * g.scale <= g.areaWidth + 1e-9 && g.coverHeight * g.scale <= g.areaHeight + 1e-9);
  }
});

test('resolution advice: pixels needed for a target ppi', () => {
  const layout = createLayout({ ...config, width: 254, height: 127 }); // 10 x 5 inches
  assert.deepEqual(resolutionAdvice(layout, 150), [1500, 750]);
  assert.deepEqual(resolutionAdvice(layout, 300), [3000, 1500]);
});

test('page order: rows-first or columns-first', () => {
  const layout = createLayout(config); // 3 columns x 2 rows
  assert.deepEqual(pageOrder(layout, 'rows'), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(pageOrder(layout, 'columns'), [0, 3, 1, 4, 2, 5]);
  assert.deepEqual(pageOrder(layout, 'rows', 'top-right'), [2, 1, 0, 5, 4, 3]);
  assert.deepEqual(pageOrder(layout, 'columns', 'top-right'), [2, 5, 1, 4, 0, 3]);
  assert.deepEqual(pageOrder(layout, 'rows', 'bottom-left'), [3, 4, 5, 0, 1, 2]);
  assert.deepEqual(pageOrder(layout, 'columns', 'bottom-right'), [5, 2, 4, 1, 3, 0]);
});

test('sizeForPages fits the image into a page grid', () => {
  const opts = { columns: 3, rows: 2, paper: 'A4', orientation: 'portrait', margin: 10, overlap: 10 };
  const exact = sizeForPages({ ...opts, aspect: 550 / 544 }); // grid is 550 × 544 mm
  const layout = createLayout({ ...config, ...exact });
  assert.deepEqual([layout.columns, layout.rows], [3, 2]);
  const wide = sizeForPages({ ...opts, aspect: 2 });
  assert.deepEqual([wide.width, wide.height], [550, 275]);
  const tall = sizeForPages({ ...opts, aspect: 0.5 });
  assert.deepEqual([tall.width, tall.height], [272, 544]);
  assert.equal(sizeForPages({ ...opts, columns: 1, rows: 1, orientation: 'auto', aspect: 2 }).orientation, 'landscape');
  assert.throws(() => sizeForPages({ ...opts, columns: 1.5 }), /whole number/);
});
