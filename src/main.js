import { createLayout, sizeForPages, tileAt, pageOrder, orderArrows, sourceBounds, effectiveDpi, resolutionAdvice, tileKey, UNITS, PPI_MIN, PPI_GOOD, PPI_IDEAL } from './layout.js';
import { buildPdf, cropTile } from './pdf.js';
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import './style.css';

document.querySelector('#app').innerHTML = `
  <main>
    <div class="workspace">
      <aside class="settings">
        <section class="card">
        <h2>Image</h2>
        <label class="upload" id="drop-zone" for="image-file"><input id="image-file" type="file" accept="image/*"><strong id="upload-title">Choose an image</strong><span id="upload-subtitle">or drop / paste one here</span></label>

        </section>
        <section class="card">
        <div class="field-heading"><h2>Finished size</h2>
          <span class="unit-picker" id="unit-picker" role="radiogroup" aria-label="Units">
            <label><input type="radio" name="unit" value="m" checked><span>m</span></label><label><input type="radio" name="unit" value="in"><span>in</span></label><label><input type="radio" name="unit" value="cm"><span>cm</span></label><label><input type="radio" name="unit" value="mm"><span>mm</span></label>
          </span>
        </div>
        <div class="segmented"><label><input type="radio" name="size-by" value="size" checked><span>Width × height</span></label><label><input type="radio" name="size-by" value="pages"><span>Page count</span></label></div>
        <div class="size-fields spaced" id="size-fields">
          <label data-size-by="size">Width <div class="input-unit"><input id="width" type="number" min="0" step="any" inputmode="decimal"><span class="u-size"></span></div></label>
          <label data-size-by="size">Height <div class="input-unit"><input id="height" type="number" min="0" step="any" inputmode="decimal"><span class="u-size"></span></div></label>
          <label data-size-by="pages" hidden>Pages across <div class="input-unit"><input id="columns" type="number" min="1" step="1" inputmode="numeric"></div></label>
          <button id="swap-pages" class="link-icon" type="button" aria-label="Swap" data-size-by="pages" hidden></button>
          <label data-size-by="pages" hidden>Pages down <div class="input-unit"><input id="rows" type="number" min="1" step="1" inputmode="numeric"></div></label>
          <button id="lock" class="link-icon" type="button" aria-pressed="false" aria-label="Keep aspect ratio" data-size-by="size"></button>
        </div>
        <p class="hint" id="size-hint"></p>

        </section>
        <section class="card">
        <h2>Paper</h2>
        <div class="field-heading">Size</div>
        <div class="segmented" id="paper-control"><label><input type="radio" name="paper" value="A4" checked><span>A4 <small>210 × 297 mm</small></span></label><label><input type="radio" name="paper" value="A3"><span>A3 <small>297 × 420 mm</small></span></label></div>
        <div class="field-heading spaced">Orientation</div>
        <div class="segmented three orientation"><label><input type="radio" name="orientation" value="portrait" checked><span><b>▯</b> Portrait</span></label><label><input type="radio" name="orientation" value="landscape"><span><b>▭</b> Landscape</span></label><label><input type="radio" name="orientation" value="auto"><span><b>✦</b> Auto</span></label></div>
        </section>
        <section class="card">
        <div class="field-heading"><h2>Margins</h2>
          <span class="unit-picker" role="radiogroup" aria-label="Margin units">
            <label><input type="radio" name="margin-unit" value="cm"><span>cm</span></label><label><input type="radio" name="margin-unit" value="mm" checked><span>mm</span></label>
          </span>
        </div>
        <div class="twocol">
          <label>Printer margin <div class="input-unit"><input id="margin" type="number" min="0" step="any" inputmode="decimal"><span class="u-margin"></span></div></label>
          <label>Overlap <div class="input-unit"><input id="overlap" type="number" min="0" step="any" inputmode="decimal"><span class="u-margin"></span></div></label>
        </div>
        <p class="hint">Margin: blank border on every edge (at least your printer's unprintable area). Overlap: image repeated between neighbouring pages.</p>

        </section>
        <section class="card">
        <h2>Output</h2>
        <div class="field-heading">Start from</div>
        <div class="segmented"><label><input type="radio" name="start" value="top-left" checked><span><b>↖</b> Top left</span></label><label><input type="radio" name="start" value="top-right"><span><b>↗</b> Top right</span></label><label><input type="radio" name="start" value="bottom-left"><span><b>↙</b> Bottom left</span></label><label><input type="radio" name="start" value="bottom-right"><span><b>↘</b> Bottom right</span></label></div>
        <div class="field-heading spaced">Page order</div>
        <div class="segmented"><label><input type="radio" name="order" value="rows" checked><span>Rows <small data-order="rows"></small></span></label><label><input type="radio" name="order" value="columns"><span>Columns <small data-order="columns"></small></span></label></div>
        <label class="toggle-row spaced"><span><strong>Page labels</strong><small>Row/column and page number in the margin</small></span><input id="markers" type="checkbox" checked><span class="switch"></span></label>
        <label class="toggle-row"><span><strong>Assembly marks</strong><small>Dashed cut lines, hatched glue strips where pages overlap</small></span><input id="cut-marks" type="checkbox" checked><span class="switch"></span></label>
        <label class="toggle-row"><span><strong>Assembly guide page</strong><small>First page shows the whole layout</small></span><input id="guide" type="checkbox" checked><span class="switch"></span></label>
        <label class="toggle-row"><span><strong>Skip transparent pages</strong><small>Omit tiles with no visible pixels</small></span><input id="skip-transparent" type="checkbox" checked><span class="switch"></span></label>
        <label class="toggle-row"><span><strong>Smaller file (JPEG)</strong><small>Lossy; only used for fully opaque tiles</small></span><input id="jpeg" type="checkbox"><span class="switch"></span></label>
        </section>
      </aside>

      <section class="preview-panel">
        <div class="preview-head">
          <div><h2>Preview</h2><p>Click a page to exclude or include it.</p></div>
          <div class="head-controls"><label class="check" id="show-blank-wrap" hidden><input type="checkbox" id="show-blank"> Show blank pages</label>
          <div class="view-toggle segmented" role="radiogroup" aria-label="Preview mode"><label><input type="radio" name="view" value="map" checked><span>Overview</span></label><label><input type="radio" name="view" value="pages"><span>Pages</span></label></div></div>
        </div>
        <div class="summary">
          <div><small>Finished size</small><strong id="size-summary">—</strong></div>
          <div><small>Grid</small><strong id="layout-summary">—</strong></div>
          <div><small>Pages</small><strong id="page-summary">—</strong></div>
          <div><small>Resolution</small><strong id="dpi-summary">—</strong></div>
        </div>
        <div id="notice" class="notice" hidden></div>
        <div class="preview-content" id="preview-content">
          <div id="empty" class="empty">No image loaded.</div>
          <div id="map" class="map-wrap" hidden></div>
          <div id="preview" class="preview-grid" hidden></div>
        </div>
        <div id="preview-footer" class="preview-footer" hidden>
          <div class="legend"><span><i class="dot"></i> Included</span><span><i class="dot excluded"></i> Excluded</span><span><i class="dot auto"></i> Transparent</span><span><i class="swatch glue"></i> Overlap / glue strip</span><span><i class="swatch edge"></i> Finished edge</span></div>
          <div class="footer-actions"><button id="reset-excluded" class="button" type="button" hidden></button>
          <nav class="pagination" id="pagination" aria-label="Preview pages" hidden></nav></div>
        </div>
        <div id="error" class="error" role="alert" hidden></div>
        <div class="export-bar"><span id="export-caption">Print at actual size / 100%, not "fit to page".</span><button id="export" class="export-button" type="button" disabled>Download PDF</button></div>
      </section>
    </div>
  </main>`;

// ---------------------------------------------------------------------------------------------
// State
const $ = id => document.getElementById(id);
const el = Object.fromEntries(['image-file', 'drop-zone', 'upload-title', 'upload-subtitle', 'width', 'height', 'lock',
  'unit-picker', 'size-fields', 'swap-pages', 'size-hint', 'columns', 'rows', 'margin', 'overlap', 'markers', 'cut-marks', 'guide', 'skip-transparent', 'jpeg', 'size-summary',
  'layout-summary', 'page-summary', 'dpi-summary', 'notice', 'empty', 'map', 'preview', 'preview-footer', 'preview-content',
  'show-blank', 'show-blank-wrap', 'pagination', 'reset-excluded', 'error', 'export', 'export-caption']
  .map(id => [id, $(id)]));

const tipDefaults = { theme: 'app', delay: [150, 0], allowHTML: true, maxWidth: 420 };
const dpiTip = tippy(el['dpi-summary'], { ...tipDefaults, content: '' });
const lockTip = tippy(el.lock, { ...tipDefaults, content: '' });
tippy(el['swap-pages'], { ...tipDefaults, content: 'Swap' });

const PAGE_BATCH = 60;
const ALPHA_THRESHOLD = 8; // alpha <= this counts as invisible (≈3%), so faint stray pixels don't force a page

const state = {
  image: null, url: null, name: '', hasAlpha: true,
  unit: 'm', marginUnit: 'mm', lock: false, // display units: finished size / margins (paper-scale, mm or cm)
  byPages: false, columns: 1, rows: 1, // byPages: the size follows a fixed grid of pages across × down
  width: 500, height: 500, margin: 10, overlap: 10, // millimetres
  layout: null, lastGrid: null,
  excluded: new Set(),           // tileKey(row, col)
  analysis: new Map(),           // index -> { empty, opaque }
  analysisComplete: false,
  analysisRun: 0,
  view: 'map', previewPage: 0, busy: false, loadVersion: 0,
};

const radio = name => document.querySelector(`[name="${name}"]:checked`).value;
const fmt = (n, digits = 2) => new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(n);
const DISPLAY_DIGITS = { mm: 2, cm: 3, m: 4, in: 3 }; // ~0.01 mm precision in every unit
const unitOf = id => (id === 'margin' || id === 'overlap' ? state.marginUnit : state.unit);
const toDisplay = (mm, unit = state.unit) => Number((mm / UNITS[unit]).toFixed(DISPLAY_DIGITS[unit]));
const parse = (input, unit) => { const raw = input.value.trim(); return raw === '' ? NaN : Number(raw) * UNITS[unit]; };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

function showError(message) { el.error.textContent = message; el.error.hidden = !message; fitPanel(); }
function showNotice(message) { el.notice.textContent = message; el.notice.hidden = !message; fitPanel(); }

function writeFields(except) {
  for (const id of ['width', 'height', 'margin', 'overlap']) if (id !== except) el[id].value = toDisplay(state[id], unitOf(id));
  document.querySelectorAll('.u-size').forEach(span => { span.textContent = state.unit; });
  document.querySelectorAll('.u-margin').forEach(span => { span.textContent = state.marginUnit; });
}

// ---------------------------------------------------------------------------------------------
// Transparency analysis
function analyze(index) {
  let result = state.analysis.get(index);
  if (result) return result;
  if (!state.hasAlpha) {
    result = { empty: false, opaque: true };
  } else {
    const { image, layout } = state;
    const bounds = sourceBounds(layout, tileAt(layout, index), image.naturalWidth, image.naturalHeight);
    if (bounds.width <= 0 || bounds.height <= 0) {
      result = { empty: true, opaque: false };
    } else {
      const canvas = cropTile(image, bounds);
      const pixels = canvas.getContext('2d').getImageData(0, 0, bounds.width, bounds.height).data;
      canvas.width = canvas.height = 0;
      let empty = true, opaque = true;
      for (let i = 3; i < pixels.length; i += 4) {
        const a = pixels[i];
        if (a > ALPHA_THRESHOLD) empty = false;
        if (a !== 255) opaque = false;
        if (!empty && !opaque) break;
      }
      result = { empty, opaque };
    }
  }
  state.analysis.set(index, result);
  return result;
}

/** Analyse every tile in the background (chunked), then re-render. Cancelled by any newer run. */
async function analyzeAll() {
  const run = ++state.analysisRun;
  state.analysisComplete = !state.hasAlpha;
  if (!state.hasAlpha || !el['skip-transparent'].checked || !state.layout) { render(); return; }
  const { total } = state.layout;
  let last = performance.now();
  try {
    for (let i = 0; i < total; i++) {
      analyze(i);
      if (performance.now() - last > 30) {
        el['page-summary'].textContent = `checking… ${Math.round(i / total * 100)}%`;
        await tick();
        if (run !== state.analysisRun) return;
        last = performance.now();
      }
    }
  } catch (error) {
    showError(`Could not check pages for transparency: ${error.message}`);
  }
  if (run !== state.analysisRun) return;
  state.analysisComplete = true;
  render();
}

const isAuto = index => el['skip-transparent'].checked && state.analysis.get(index)?.empty === true;
const isIncluded = index => {
  const tile = tileAt(state.layout, index);
  return !state.excluded.has(tileKey(tile.row, tile.col)) && !(el['skip-transparent'].checked && analyze(index).empty);
};

function toggleTile(row, col) {
  if (state.busy) return;
  const key = tileKey(row, col);
  if (state.excluded.has(key)) state.excluded.delete(key); else state.excluded.add(key);
  render();
}

// ---------------------------------------------------------------------------------------------
// Rendering
function counts() {
  const { layout } = state;
  let auto = 0, manual = 0;
  for (let i = 0; i < layout.total; i++) {
    const t = tileAt(layout, i);
    if (state.excluded.has(tileKey(t.row, t.col))) manual++;
    else if (isAuto(i)) auto++;
  }
  return { auto, manual, included: layout.total - auto - manual };
}

function render() {
  renderContent();
  fitPanel();
}

function renderContent() {
  const { layout, image } = state;
  el['export'].disabled = !layout || state.busy;
  if (!layout || !image) return;
  const c = counts();
  el['size-summary'].textContent = `${fmt(toDisplay(layout.width), DISPLAY_DIGITS[state.unit])} × ${fmt(toDisplay(layout.height), DISPLAY_DIGITS[state.unit])} ${state.unit}`;
  el['layout-summary'].textContent = `${fmt(layout.columns)} × ${fmt(layout.rows)} · ${layout.paper} ${layout.orientation}`;
  const pending = el['skip-transparent'].checked && !state.analysisComplete;
  el['page-summary'].textContent = pending ? 'checking…'
    : `${fmt(c.included)} of ${fmt(layout.total)}${c.auto ? ` · ${fmt(c.auto)} blank` : ''}${c.manual ? ` · ${fmt(c.manual)} off` : ''}`;
  const dpi = effectiveDpi(layout, image.naturalWidth, image.naturalHeight);
  el['dpi-summary'].textContent = `${fmt(dpi, 0)} ppi${dpi < PPI_MIN ? ' · low' : dpi < PPI_GOOD ? ' · fair' : ''}`;
  el['dpi-summary'].className = dpi < PPI_MIN ? 'bad' : dpi < PPI_GOOD ? 'warn' : '';
  const row = (ppi, note) => { const [w, h] = resolutionAdvice(layout, ppi); return `<tr><th>${ppi} ppi</th><td>${fmt(w)} × ${fmt(h)} px</td><td>${note}</td></tr>`; };
  dpiTip.setContent(`<table class="tip-table"><caption>Image size needed</caption>${row(PPI_MIN, 'from 2 m+')}${row(PPI_GOOD, "arm's length")}${row(PPI_IDEAL, 'close up')}</table>`);
  const n = state.excluded.size;
  el['reset-excluded'].hidden = !n;
  el['reset-excluded'].disabled = state.busy;
  el['reset-excluded'].textContent = `Restore ${fmt(n)} excluded page${n === 1 ? '' : 's'}`;
  el.empty.hidden = true;
  el['preview-footer'].hidden = false;
  el.map.hidden = state.view !== 'map';
  el.preview.hidden = state.view !== 'pages';
  el['show-blank-wrap'].hidden = state.view !== 'pages' || !c.auto;
  if (state.view === 'map') { renderMap(); renderPagination(0); } else renderPages();
}

// The preview panel sizes to its content but must never be taller than the settings card (side-by-side
// layout) or the screen. CSS can't express "the map fills what's left after the panel's header and
// footer", so measure that here and hand the map its height budget as --fit-h.
const TOP_GAP = 20, BOTTOM_GAP = 96; // match main's padding / the sticky offset in style.css
const stackedQuery = matchMedia('(max-width: 860px)');
function fitPanel() {
  const panel = document.querySelector('.preview-panel');
  const content = el['preview-content'];
  const screenCap = innerHeight - TOP_GAP - BOTTOM_GAP;
  const cap = stackedQuery.matches ? screenCap : Math.min(document.querySelector('.settings').offsetHeight, screenCap);
  panel.style.maxHeight = `${cap}px`;
  const style = getComputedStyle(content);
  // Header, summary, notices, footer and export bar: sum them directly (the panel may be clipped, so
  // panel height minus content height would under-count).
  const outside = [...panel.children].reduce((sum, child) => {
    if (child === content || child.hidden) return sum;
    const m = getComputedStyle(child);
    return sum + child.offsetHeight + parseFloat(m.marginTop) + parseFloat(m.marginBottom);
  }, panel.offsetHeight - panel.clientHeight); // + borders
  content.style.setProperty('--room', `${Math.max(0, cap - outside)}px`);
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  content.style.setProperty('--fit-h', `${Math.max(160, cap - outside - padding)}px`);
}
addEventListener('resize', fitPanel);
new ResizeObserver(fitPanel).observe(document.querySelector('.settings'));

function renderMap() {
  const { layout, url } = state;
  const { columns, rows, stepX, stepY, printableWidth, printableHeight, overlap } = layout;
  const coverW = (columns - 1) * stepX + printableWidth;
  const coverH = (rows - 1) * stepY + printableHeight;
  const pct = (v, of) => `${(v / of) * 100}%`;
  const map = document.createElement('div');
  map.className = 'map';
  map.style.setProperty('--ar', String(coverW / coverH));
  const img = document.createElement('img');
  img.src = url; img.alt = '';
  Object.assign(img.style, { width: pct(layout.width, coverW), height: pct(layout.height, coverH) });
  map.append(img);

  // Overlap bands and page outlines.
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${coverW} ${coverH}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const add = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); svg.append(n); };
  if (overlap > 0) {
    for (let c = 1; c < columns; c++) add('rect', { x: c * stepX, y: 0, width: overlap, height: coverH, class: 'band' });
    for (let r = 1; r < rows; r++) add('rect', { x: 0, y: r * stepY, width: coverW, height: overlap, class: 'band' });
  }
  for (let c = 0; c <= columns; c++) add('line', { x1: Math.min(c * stepX, coverW), y1: 0, x2: Math.min(c * stepX, coverW), y2: coverH, class: 'edge' });
  for (let r = 0; r <= rows; r++) add('line', { x1: 0, y1: Math.min(r * stepY, coverH), x2: coverW, y2: Math.min(r * stepY, coverH), class: 'edge' });
  add('rect', { x: 0, y: 0, width: layout.width, height: layout.height, class: 'target' });
  map.append(svg);

  for (let index = 0; index < layout.total; index++) {
    const t = tileAt(layout, index);
    const manual = state.excluded.has(tileKey(t.row, t.col));
    const auto = !manual && isAuto(index);
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `cell${manual ? ' off' : auto ? ' auto' : ''}`;
    Object.assign(cell.style, {
      left: pct(t.col * stepX, coverW), top: pct(t.row * stepY, coverH),
      width: pct(t.col === columns - 1 ? printableWidth : stepX, coverW),
      height: pct(t.row === rows - 1 ? printableHeight : stepY, coverH),
    });
    cell.disabled = state.busy || auto;
    cell.setAttribute('aria-pressed', String(!manual && !auto));
    cell.title = `Row ${t.row + 1}, column ${t.col + 1}${auto ? ' — transparent, skipped' : manual ? ' — excluded' : ''}`;
    cell.setAttribute('aria-label', cell.title);
    cell.addEventListener('click', () => toggleTile(t.row, t.col));
    map.append(cell);
  }
  el.map.replaceChildren(map);
}

/** Page numbers to show: all of them when few, otherwise first, last and a window around the current one. */
function pageNumbers(current, count) {
  if (count <= 11) return [...Array(count).keys()];
  const set = new Set([0, 1, count - 2, count - 1]);
  for (let i = current - 2; i <= current + 2; i++) if (i >= 0 && i < count) set.add(i);
  const sorted = [...set].sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i && n - sorted[i - 1] > 1 ? ['…', n] : [n]));
}

function renderPagination(count) {
  el.pagination.hidden = state.view !== 'pages' || count <= 1;
  if (el.pagination.hidden) { el.pagination.replaceChildren(); return; }
  el.pagination.replaceChildren(...pageNumbers(state.previewPage, count).map(n => {
    if (n === '…') { const gap = document.createElement('span'); gap.textContent = '…'; return gap; }
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(n + 1);
    button.disabled = state.busy;
    if (n === state.previewPage) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => { state.previewPage = n; el['preview-content'].scrollTop = 0; render(); });
    return button;
  }));
}

function renderPages() {
  const { layout, url } = state;
  const showBlank = el['show-blank'].checked;
  const indices = [];
  for (const i of pageOrder(layout, radio('order'), radio('start'))) {
    const t = tileAt(layout, i);
    if (showBlank || state.excluded.has(tileKey(t.row, t.col)) || !isAuto(i)) indices.push(i);
  }
  const count = Math.max(1, Math.ceil(indices.length / PAGE_BATCH));
  state.previewPage = Math.min(state.previewPage, count - 1);
  const fragment = document.createDocumentFragment();
  for (const index of indices.slice(state.previewPage * PAGE_BATCH, (state.previewPage + 1) * PAGE_BATCH)) {
    const t = tileAt(layout, index);
    const manual = state.excluded.has(tileKey(t.row, t.col));
    const auto = !manual && isAuto(index);
    const page = document.createElement('button');
    page.type = 'button';
    page.className = `page-card${manual || auto ? ' omitted' : ''}${auto ? ' auto' : ''}`;
    page.disabled = state.busy || auto;
    page.setAttribute('aria-pressed', String(!manual && !auto));
    page.setAttribute('aria-label', `Row ${t.row + 1}, column ${t.col + 1}: ${auto ? 'transparent, skipped' : manual ? 'excluded' : 'included'}`);
    const sheet = document.createElement('span');
    sheet.className = 'sheet';
    sheet.style.aspectRatio = `${layout.pageWidth} / ${layout.pageHeight}`;
    const viewport = document.createElement('span');
    viewport.className = 'sheet-viewport';
    Object.assign(viewport.style, {
      left: `${layout.margin / layout.pageWidth * 100}%`, top: `${layout.margin / layout.pageHeight * 100}%`,
      width: `${t.width / layout.pageWidth * 100}%`, height: `${t.height / layout.pageHeight * 100}%`,
    });
    const picture = document.createElement('img');
    picture.src = url; picture.alt = ''; picture.loading = 'lazy';
    Object.assign(picture.style, {
      width: `${layout.width / t.width * 100}%`, height: `${layout.height / t.height * 100}%`,
      left: `${-t.x / t.width * 100}%`, top: `${-t.y / t.height * 100}%`,
    });
    viewport.append(picture);
    sheet.append(viewport);
    const caption = document.createElement('span');
    caption.className = 'page-caption';
    caption.textContent = `R${t.row + 1} · C${t.col + 1}${auto ? ' · blank' : manual ? ' · off' : ''}`;
    page.append(sheet, caption);
    page.addEventListener('click', () => toggleTile(t.row, t.col));
    fragment.append(page);
  }
  el.preview.replaceChildren(fragment);
  renderPagination(count);
}

const layoutOptions = () => ({
  width: state.width, height: state.height, margin: state.margin, overlap: state.overlap,
  paper: radio('paper'), orientation: radio('orientation'),
});

/**
 * By page count, the size is the largest size of the image's proportions that fits the grid.
 * Recomputed whenever paper or margins change, so the counts stay as typed.
 */
function applyPageCount(options) {
  const aspect = state.image.naturalWidth / state.image.naturalHeight;
  const size = sizeForPages({ ...options, columns: state.columns, rows: state.rows, aspect });
  Object.assign(state, { width: size.width, height: size.height });
  writeFields();
  return { ...options, width: size.width, height: size.height, orientation: size.orientation };
}

/** Recompute the layout from current settings. Keeps exclusions when the grid shape is unchanged. */
function updateLayout() {
  showError('');
  if (!state.image) return;
  const previous = state.layout;
  try {
    const layout = createLayout(state.byPages ? applyPageCount(layoutOptions()) : layoutOptions());
    const same = previous && ['width', 'height', 'pageWidth', 'pageHeight', 'margin', 'overlap'].every(k => previous[k] === layout[k]);
    if (!same) {
      const grid = state.lastGrid;
      const gridChanged = grid && (grid.columns !== layout.columns || grid.rows !== layout.rows);
      state.lastGrid = { columns: layout.columns, rows: layout.rows };
      if (gridChanged && state.excluded.size) {
        showNotice(`The grid changed, so ${state.excluded.size} excluded page${state.excluded.size === 1 ? ' was' : 's were'} restored.`);
        state.excluded.clear();
      } else if (gridChanged) showNotice('');
      state.layout = layout;
      state.analysis.clear();
      analyzeAll();
    }
    render();
  } catch (error) {
    state.layout = null;
    state.analysisRun++;
    el.map.replaceChildren();
    el.preview.replaceChildren();
    for (const id of ['size-summary', 'layout-summary', 'page-summary', 'dpi-summary']) el[id].textContent = '—';
    el['export'].disabled = true;
    showError(error.message);
  }
}

// ---------------------------------------------------------------------------------------------
// Image loading
async function loadFile(file) {
  if (!file || state.busy) return;
  if (!file.type.startsWith('image/')) { showError('Please choose an image file.'); return; }
  const version = ++state.loadVersion;
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    if (version !== state.loadVersion) { URL.revokeObjectURL(url); return; }
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('the image has no dimensions.');
    if (state.url) URL.revokeObjectURL(state.url);
    Object.assign(state, {
      image, url, name: file.name.replace(/\.[^.]+$/, '') || 'image',
      hasAlpha: !/^image\/jpe?g$/.test(file.type),
      layout: null, lastGrid: null, previewPage: 0,
    });
    state.excluded.clear();
    state.analysis.clear();
    showNotice('');
    el['upload-title'].textContent = file.name || 'Pasted image';
    el['upload-subtitle'].textContent = `${fmt(image.naturalWidth)} × ${fmt(image.naturalHeight)} px · click to replace`;
    // Start every new image at its own proportions; the lock only governs later edits.
    state.height = state.width * image.naturalHeight / image.naturalWidth;
    writeFields();
    updateLayout();
  } catch (error) {
    URL.revokeObjectURL(url);
    if (version === state.loadVersion) showError(`Could not load this image: ${error.message}`);
  }
}

// ---------------------------------------------------------------------------------------------
// Events
el['image-file'].addEventListener('change', event => loadFile(event.target.files[0]));
for (const type of ['dragenter', 'dragover']) el['drop-zone'].addEventListener(type, e => { e.preventDefault(); el['drop-zone'].classList.add('dragging'); });
for (const type of ['dragleave', 'drop']) el['drop-zone'].addEventListener(type, e => { e.preventDefault(); el['drop-zone'].classList.remove('dragging'); });
el['drop-zone'].addEventListener('drop', event => loadFile(event.dataTransfer.files[0]));
document.addEventListener('paste', event => {
  const item = [...(event.clipboardData?.items || [])].find(i => i.kind === 'file' && i.type.startsWith('image/'));
  if (item) { event.preventDefault(); loadFile(item.getAsFile()); }
});

for (const id of ['width', 'height']) el[id].addEventListener('input', () => {
  const v = parse(el[id], state.unit);
  if (!(v > 0)) { state[id] = v; updateLayout(); return; }
  state[id] = v;
  if (state.lock && state.image) {
    const { naturalWidth: w, naturalHeight: h } = state.image;
    if (id === 'width') state.height = v * h / w; else state.width = v * w / h;
    writeFields(id);
  }
  updateLayout();
});
for (const id of ['columns', 'rows']) el[id].addEventListener('input', () => { state[id] = el[id].value.trim() === '' ? NaN : Number(el[id].value); updateLayout(); });
function syncSizeBy() {
  document.querySelectorAll('[data-size-by]').forEach(label => { label.hidden = label.dataset.sizeBy !== (state.byPages ? 'pages' : 'size'); });
  el['size-fields'].classList.toggle('by-pages', state.byPages);
  el['unit-picker'].style.visibility = state.byPages ? 'hidden' : '';
  syncLock();
}
document.querySelectorAll('[name="size-by"]').forEach(input => input.addEventListener('change', () => {
  state.byPages = radio('size-by') === 'pages';
  if (state.byPages) {
    // Start from the grid the current size needs.
    let grid = state.layout;
    if (!grid) { try { grid = createLayout(layoutOptions()); } catch { grid = { columns: 1, rows: 1 }; } }
    Object.assign(state, { columns: grid.columns, rows: grid.rows });
    el.columns.value = state.columns; el.rows.value = state.rows;
  }
  syncSizeBy();
  updateLayout();
}));
for (const id of ['margin', 'overlap']) el[id].addEventListener('input', () => { state[id] = parse(el[id], state.marginUnit); updateLayout(); });
for (const id of ['width', 'height', 'margin', 'overlap']) el[id].addEventListener('change', () => { if (Number.isFinite(state[id])) el[id].value = toDisplay(state[id], unitOf(id)); });

const svgIcon = body => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
el['swap-pages'].innerHTML = svgIcon('<path d="M4 8h16l-4-4M20 16H4l4 4"/>');
el['swap-pages'].addEventListener('click', () => {
  [state.columns, state.rows] = [state.rows, state.columns];
  el.columns.value = state.columns; el.rows.value = state.rows; // NaN shows as empty
  updateLayout();
});
const LINK_ICON = svgIcon('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>');
const UNLINK_ICON = svgIcon('<path d="m18.84 12.25 1.72-1.71a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="m5.17 11.75-1.71 1.71a5 5 0 0 0 7.07 7.07l1.71-1.71"/><path d="M8 2v3M2 8h3M16 19v3M19 16h3"/>');
function syncLock() {
  lockTip.setContent(state.lock ? "Linked to the image's aspect ratio. Click to unlink." : "Not linked. Click to keep the image's aspect ratio.");
  el.lock.setAttribute('aria-pressed', String(state.lock));
  el.lock.innerHTML = state.lock ? LINK_ICON : UNLINK_ICON;
  el['size-hint'].textContent = state.byPages
    ? 'The image is made as large as fits on this many pages.'
    : (state.lock ? "Width and height stay linked to the image's aspect ratio." : 'Unlinked: the image will be stretched to exactly this size.');
}
el.lock.addEventListener('click', () => {
  state.lock = !state.lock;
  syncLock();
  if (state.lock && state.image && state.width > 0) {
    state.height = state.width * state.image.naturalHeight / state.image.naturalWidth;
    writeFields();
  }
  updateLayout();
});

document.querySelectorAll('[name="unit"]').forEach(input => input.addEventListener('change', () => {
  state.unit = radio('unit'); writeFields(); render();
}));
document.querySelectorAll('[name="margin-unit"]').forEach(input => input.addEventListener('change', () => {
  state.marginUnit = radio('margin-unit'); writeFields();
}));
document.querySelectorAll('[name="paper"], [name="orientation"]').forEach(input => input.addEventListener('change', updateLayout));
function syncOrderArrows() {
  document.querySelectorAll('[data-order]').forEach(small => { small.textContent = orderArrows(small.dataset.order, radio('start')); });
}
document.querySelectorAll('[name="order"], [name="start"]').forEach(input => input.addEventListener('change', () => {
  syncOrderArrows(); state.previewPage = 0; render();
}));
document.querySelectorAll('[name="view"]').forEach(input => input.addEventListener('change', () => { state.view = radio('view'); render(); }));
el['skip-transparent'].addEventListener('change', analyzeAll);
el['reset-excluded'].addEventListener('click', () => { state.excluded.clear(); showNotice(''); render(); });
el['show-blank'].addEventListener('change', () => { state.previewPage = 0; render(); });

el['export'].addEventListener('click', async () => {
  if (!state.layout || state.busy) return;
  state.busy = true;
  document.querySelectorAll('.settings input, .settings button').forEach(input => { input.disabled = true; });
  render();
  showError('');
  try {
    el['export-caption'].textContent = 'Checking pages…';
    await tick();
    const { pdf, pages } = await buildPdf({
      layout: state.layout, image: state.image, name: state.name, isIncluded, analyze,
      options: { markers: el.markers.checked, cutMarks: el['cut-marks'].checked, guide: el.guide.checked, jpeg: el.jpeg.checked, order: radio('order'), start: radio('start') },
      onProgress: (done, total) => { el['export-caption'].textContent = `Rendering page ${fmt(done)} of ${fmt(total)}…`; },
    });
    el['export-caption'].textContent = 'Saving…';
    await tick();
    pdf.save(`${state.name}-${state.layout.paper}-${state.layout.columns}x${state.layout.rows}.pdf`);
    el['export-caption'].textContent = `Saved ${fmt(pages)} page${pages === 1 ? '' : 's'}. Print at actual size / 100%, not "fit to page".`;
  } catch (error) {
    showError(`Could not create the PDF: ${error.message}`);
    el['export-caption'].textContent = 'Print at actual size / 100%, not "fit to page".';
  } finally {
    state.busy = false;
    document.querySelectorAll('.settings input, .settings button').forEach(input => { input.disabled = false; });
    render();
  }
});

// ---------------------------------------------------------------------------------------------
syncLock();
syncOrderArrows();
writeFields();
fitPanel();
