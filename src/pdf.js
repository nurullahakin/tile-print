import { jsPDF } from 'jspdf';
import { tileAt, pageOrder, sourceBounds, placement, guidePage, GUIDE_HEADER } from './layout.js';

const GREY = [110, 110, 110];
const LINE = 0.2;

/** jsPDF's built-in fonts only cover WinAnsi; fold everything else to plain ASCII. */
export function pdfText(text) {
  return String(text)
    .replace(/ı/g, 'i').replace(/İ/g, 'I').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7e]/g, '?');
}

export function cropTile(image, bounds) {
  const canvas = document.createElement('canvas');
  canvas.width = bounds.width;
  canvas.height = bounds.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not create a canvas. The image may be too large for this browser.');
  context.drawImage(image, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, bounds.width, bounds.height);
  return canvas;
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

/**
 * Builds the PDF.
 * @param {object} p
 * @param {object} p.layout           from createLayout
 * @param {HTMLImageElement} p.image
 * @param {string} p.name             image name (for the guide page)
 * @param {(index:number)=>boolean} p.isIncluded
 * @param {(index:number)=>{opaque:boolean}} p.analyze
 * @param {{markers:boolean, cutMarks:boolean, guide:boolean, jpeg:boolean, order:'rows'|'columns', start:string}} p.options
 * @param {(done:number,total:number)=>void} [p.onProgress]
 */
export async function buildPdf({ layout, image, name, isIncluded, analyze, options, onProgress }) {
  const included = [];
  for (const i of pageOrder(layout, options.order, options.start)) if (isIncluded(i)) included.push(i);
  if (!included.length) throw new Error('There are no pages to export. Include at least one page.');

  const format = [layout.pageWidth, layout.pageHeight];
  const orient = layout.pageWidth > layout.pageHeight ? 'landscape' : 'portrait';
  const guide = options.guide ? guidePage(layout) : null;
  // The first page is created by the constructor, so give it the guide's orientation when there is one.
  const pdf = guide
    ? new jsPDF({ orientation: guide.orientation, unit: 'mm', format: [guide.pageWidth, guide.pageHeight], compress: true })
    : new jsPDF({ orientation: orient, unit: 'mm', format, compress: true });
  pdf.setProperties({ title: `${pdfText(name)} - tiled`, creator: 'Tile Print' });
  let first = !guide;
  const newPage = () => { if (!first) pdf.addPage(format, orient); first = false; };

  if (guide) drawGuide(pdf, layout, guide, image, name, isIncluded, included.length, options);

  const imageWidth = image.naturalWidth;
  const imageHeight = image.naturalHeight;
  for (let n = 0; n < included.length; n++) {
    const tile = tileAt(layout, included[n]);
    const bounds = sourceBounds(layout, tile, imageWidth, imageHeight);
    const pos = placement(layout, tile, bounds, imageWidth, imageHeight);
    newPage();

    if (bounds.width > 0 && bounds.height > 0) {
      const canvas = cropTile(image, bounds);
      const useJpeg = options.jpeg && analyze(tile.index).opaque;
      const data = canvas.toDataURL(useJpeg ? 'image/jpeg' : 'image/png', 0.92);
      if (data === 'data:,') throw new Error('A page image is too large for this browser to encode.');
      canvas.width = canvas.height = 0; // release memory early
      pdf.saveGraphicsState();
      pdf.rect(layout.margin, layout.margin, tile.width, tile.height, null).clip().discardPath();
      pdf.addImage(data, useJpeg ? 'JPEG' : 'PNG', pos.x, pos.y, pos.width, pos.height, undefined, 'FAST');
      pdf.restoreGraphicsState();
    }

    if (options.cutMarks) drawAssemblyMarks(pdf, layout, tile, isIncluded);
    if (options.markers) drawLabel(pdf, layout, tile, n + 1, included.length);

    onProgress?.(n + 1, included.length);
    if (n % 4 === 3) await tick();
  }
  return { pdf, pages: included.length + (options.guide ? 1 : 0) };
}

function drawLabel(pdf, layout, tile, number, count) {
  const { margin, pageWidth, pageHeight } = layout;
  const text = `R${tile.row + 1} C${tile.col + 1}`;
  const right = `${number} / ${count}`;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7);
  pdf.setTextColor(...GREY);
  if (margin >= 4) {
    const y = pageHeight - margin / 2 + 1;
    pdf.text(text, margin + 2, y);
    pdf.setFont('helvetica', 'normal');
    pdf.text(right, pageWidth - margin - 2, y, { align: 'right' });
  } else {
    // No room in the margin: print a small label on a white backing over the content.
    const y = pageHeight - Math.max(margin, 1) - 1.2;
    const w = pdf.getTextWidth(text) + 2;
    pdf.setFillColor(255, 255, 255);
    pdf.rect(Math.max(margin, 1), y - 2.8, w, 3.8, 'F');
    pdf.text(text, Math.max(margin, 1) + 1, y);
  }
}

/**
 * Assembly marks. Convention: every page is laid on top of its left and upper neighbours.
 *  - Dashed cut lines along every edge that gets cut: left and top of each page (its margin goes),
 *    plus right/bottom where the print ends, where the neighbour isn't printed, or when there's no overlap.
 *  - The overlap on the right/bottom edge is hatched and labelled as a glue strip: the neighbour covers it.
 */
function drawAssemblyMarks(pdf, layout, tile, isIncluded) {
  const { margin, overlap, stepX, stepY, columns, rows, pageWidth, pageHeight } = layout;
  const x0 = margin, y0 = margin, x1 = margin + tile.width, y1 = margin + tile.height;
  const neighbour = (row, col) => row < rows && col < columns && isIncluded(row * columns + col);
  const glueRight = overlap > 0 && neighbour(tile.row, tile.col + 1);
  const glueBottom = overlap > 0 && neighbour(tile.row + 1, tile.col);

  // Glue strips.
  const strip = (x, y, w, h, label, vertical) => {
    pdf.saveGraphicsState();
    pdf.rect(x, y, w, h, null).clip().discardPath();
    pdf.setGState(new pdf.GState({ opacity: 0.45, 'stroke-opacity': 0.45 }));
    pdf.setDrawColor(60, 60, 60);
    pdf.setLineWidth(0.25);
    pdf.setLineDashPattern([], 0);
    for (let d = -h; d < w + h; d += 2.5) pdf.line(x + d, y, x + d + h, y + h);
    pdf.restoreGraphicsState();
    const size = Math.min(7, overlap * 1.6);
    if (size < 4) return;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(size);
    const tw = pdf.getTextWidth(label);
    const th = size * 0.3528 * 0.75; // cap height in mm
    if (tw + 2 > (vertical ? h : w)) return;
    pdf.setFillColor(255, 255, 255);
    pdf.setTextColor(40, 40, 40);
    if (vertical) {
      const cx = x + w / 2, cy = y + h / 2;
      pdf.rect(cx - th / 2 - 0.8, cy - tw / 2 - 0.8, th + 1.6, tw + 1.6, 'F');
      pdf.text(label, cx + th / 2, cy + tw / 2, { angle: 90 });
    } else {
      const cx = x + w / 2, cy = y + h / 2;
      pdf.rect(cx - tw / 2 - 0.8, cy - th / 2 - 0.8, tw + 1.6, th + 1.6, 'F');
      pdf.text(label, cx - tw / 2, cy + th / 2);
    }
  };
  if (glueRight) strip(margin + stepX, y0, overlap, glueBottom ? stepY : tile.height, `GLUE - R${tile.row + 1} C${tile.col + 2} goes on top`, true);
  if (glueBottom) strip(x0, margin + stepY, tile.width, overlap, `GLUE - R${tile.row + 2} C${tile.col + 1} goes on top`, false);

  // Cut lines, full length so they stay visible over white or transparent image areas.
  pdf.setDrawColor(40, 40, 40);
  pdf.setLineWidth(0.25);
  pdf.setLineDashPattern([2, 1.2], 0);
  const cutV = x => pdf.line(x, 0, x, pageHeight);
  const cutH = y => pdf.line(0, y, pageWidth, y);
  cutV(x0);
  cutH(y0);
  if (!glueRight) cutV(x1);
  if (!glueBottom) cutH(y1);
  pdf.setLineDashPattern([], 0);

  // "cut" captions in the margin, where there's room.
  if (margin >= 5) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6);
    pdf.setTextColor(...GREY);
    const xs = [x0, ...(glueRight ? [] : [x1])];
    const ys = [y0, ...(glueBottom ? [] : [y1])];
    for (const x of xs) pdf.text('cut', x + 1, Math.min(margin - 1.2, 4));
    for (const y of ys) pdf.text('cut', 1.2, y - 1);
  }
}

function drawGuide(pdf, layout, guide, image, name, isIncluded, pageCount, options) {
  const { columns, rows, stepX, stepY, printableWidth, printableHeight } = layout;
  const { margin: m, coverWidth: coverW, coverHeight: coverH, areaWidth: areaW, areaHeight: areaH, scale: s } = guide;
  pdf.setTextColor(30, 30, 30);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(pdfText(`${name} - assembly guide`), m, m + 5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...GREY);
  const fmt = v => Number(v.toFixed(1));
  const info = [
    `Finished size ${fmt(layout.width)} x ${fmt(layout.height)} mm  |  ${columns} x ${rows} grid on ${layout.paper} ${layout.orientation}  |  ${pageCount} printed tile${pageCount === 1 ? '' : 's'}`,
    `Margin ${fmt(layout.margin)} mm  |  overlap ${fmt(layout.overlap)} mm  |  pages ordered by ${options.order === 'columns' ? 'column' : 'row'} from the ${options.start.replace('-', ' ')}`,
    'Print at 100% / actual size (not "fit to page").',
  ];
  if (options.cutMarks) {
    info.push(layout.overlap > 0
      ? 'Assembly: cut along the dashed lines (the left and top edge of every page, plus the outer right and bottom edges). Lay each page over the hatched GLUE strips of its left and upper neighbours, line up the image, and glue.'
      : 'Assembly: cut along all dashed lines, butt the edges together and tape them from the back.');
  }
  pdf.text(info.flatMap(line => pdf.splitTextToSize(line, guide.pageWidth - 2 * m)), m, m + 11);

  // Map area, centred in the space under the header.
  const ox = m + (areaW - coverW * s) / 2;
  const oy = m + GUIDE_HEADER + (areaH - coverH * s) / 2;

  // Thumbnail of the image (downscaled).
  const maxPx = 1600;
  const k = Math.min(1, maxPx / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * k));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * k));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', ox, oy, layout.width * s, layout.height * s, undefined, 'FAST');
  }

  // Grid cells (each cell = the non-overlapping step region of a tile).
  const cellFont = Math.max(3, Math.min(9, (Math.min(stepX, stepY) * s) / 3.2));
  pdf.setFontSize(cellFont);
  pdf.setLineWidth(0.25);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const index = row * columns + col;
      const cx = ox + col * stepX * s;
      const cy = oy + row * stepY * s;
      const cw = (col === columns - 1 ? printableWidth : stepX) * s;
      const ch = (row === rows - 1 ? printableHeight : stepY) * s;
      const on = isIncluded(index);
      if (!on) {
        pdf.saveGraphicsState();
        pdf.setGState(new pdf.GState({ opacity: 0.55 }));
        pdf.setFillColor(235, 235, 235);
        pdf.rect(cx, cy, cw, ch, 'F');
        pdf.restoreGraphicsState();
      }
      pdf.setDrawColor(70, 70, 70);
      pdf.rect(cx, cy, cw, ch, 'S');
      if (cellFont > 3) {
        const label = `R${row + 1} C${col + 1}`;
        const w = pdf.getTextWidth(label);
        if (w < cw - 1) {
          pdf.setFillColor(255, 255, 255);
          pdf.rect(cx + cw / 2 - w / 2 - 0.8, cy + ch / 2 - cellFont * 0.25 - 0.6, w + 1.6, cellFont * 0.45 + 1.2, 'F');
          pdf.setTextColor(on ? 30 : 150, on ? 30 : 150, on ? 30 : 150);
          pdf.text(label, cx + cw / 2, cy + ch / 2, { align: 'center', baseline: 'middle' });
        }
      }
    }
  }
}
