import { bounds } from './geometry.js';

// Shelf packing: tallest parts first, each on the first shelf where it fits.
export function nest(parts, { width, height, margin = 5, gap = 3 }) {
  const W = width - 2 * margin, H = height - 2 * margin, tooBig = [], items = [];
  for (const part of parts) {
    const b = bounds(part.outline);
    const fits = b.w <= W && b.h <= H, fitsTurned = b.h <= W && b.w <= H;
    if (!fits && !fitsTurned) { tooBig.push(part); continue; }
    const turned = !fits || (fitsTurned && b.h > b.w);
    items.push({ part, b, turned, w: turned ? b.h : b.w, h: turned ? b.w : b.h });
  }
  items.sort((a, b) => b.h - a.h);

  const sheets = [];
  for (const item of items) {
    let sheet, shelf;
    for (sheet of sheets) {
      shelf = sheet.shelves.find((s) => s.x + item.w <= W && item.h <= s.h);
      if (!shelf && sheet.top + item.h <= H) shelf = addShelf(sheet, item.h, gap);
      if (shelf) break;
    }
    if (!shelf) {
      sheet = { parts: [], shelves: [], top: 0 };
      sheets.push(sheet);
      shelf = addShelf(sheet, item.h, gap);
    }
    const { part, b, turned } = item, ox = margin + shelf.x, oy = margin + shelf.y;
    const move = turned ? ([x, y]) => [ox + y - b.y, oy + b.x + b.w - x] : ([x, y]) => [ox + x - b.x, oy + y - b.y];
    sheet.parts.push({ name: part.name, outline: part.outline.map(move), holes: part.holes.map((hole) => hole.map(move)) });
    shelf.x += item.w + gap;
  }
  return { sheets: sheets.map(({ parts }) => ({ parts, width, height })), tooBig };
}

function addShelf(sheet, h, gap) {
  const shelf = { x: 0, y: sheet.top, h };
  sheet.shelves.push(shelf);
  sheet.top += h + gap;
  return shelf;
}

// Holes come first: once the outline is cut the part can drop and move.
const cuts = (sheet) => [...sheet.parts.flatMap((p) => p.holes), ...sheet.parts.map((p) => p.outline)];

export function toSvg(sheet) {
  const paths = cuts(sheet).map((path) => `  <path d="M${path.map(([x, y]) => `${x.toFixed(3)} ${(sheet.height - y).toFixed(3)}`).join('L')}Z"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}mm" height="${sheet.height}mm" viewBox="0 0 ${sheet.width} ${sheet.height}" fill="none" stroke="#000" stroke-width="0.1">\n${paths.join('\n')}\n</svg>\n`;
}

// R12 polylines: old, but every laser program opens them.
export function toDxf(sheet) {
  const lines = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  for (const path of cuts(sheet)) {
    lines.push('0', 'POLYLINE', '8', 'CUT', '66', '1', '10', '0', '20', '0', '30', '0', '70', '1');
    for (const [x, y] of path) lines.push('0', 'VERTEX', '8', 'CUT', '10', x.toFixed(4), '20', y.toFixed(4), '30', '0');
    lines.push('0', 'SEQEND', '8', 'CUT');
  }
  return [...lines, '0', 'ENDSEC', '0', 'EOF', ''].join('\r\n');
}
