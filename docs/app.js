import { box } from './box.js';
import { bounds, compensate } from './geometry.js';
import { nest, toDxf, toSvg } from './sheet.js';

const $ = (id) => document.getElementById(id);
const form = $('form');
let sheets = [];

function read() {
  return Object.fromEntries([...form.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.valueAsNumber]));
}

const line = (points) => 'M' + points.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join('L') + 'Z';

// Isometric view, seen from the front right corner. Faces are painted from back to front, part by part.
function drawAssembled({ parts, size }, t) {
  const order = ['floor', 'back', 'left', 'right', 'front', 'lid'];
  const cos = Math.cos(Math.PI / 6), project = ([x, y, z]) => [(x + y) * cos, (x - y) * 0.5 - z];
  const view = new Set(['front', 'right', 'lid']);
  let html = '';
  const all = [];
  for (const name of order) {
    const part = parts.find((p) => p.name === name);
    if (!part) continue;
    const near = view.has(name) ? (name === 'front' ? 0 : t) : (name === 'back' ? 0 : t), far = t - near;
    const top = part.outline.map((p) => project(part.place(p, near)));
    all.push(...top);
    // walls of the sheet, only the ones that show behind the visible face
    part.outline.forEach((p, i) => {
      const q = part.outline[(i + 1) % part.outline.length];
      html += `<path class="edge" d="${line([[p, near], [q, near], [q, far], [p, far]].map(([v, z]) => project(part.place(v, z))))}"/>`;
    });
    html += `<path fill-rule="evenodd" d="${line(top)}${part.holes.map((h) => line(h.map((p) => project(part.place(p, near))))).join('')}"/>`;
  }
  const b = bounds(all), pad = Math.max(size.width, size.height) * 0.04;
  $('assembled').setAttribute('viewBox', [b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad].join(' '));
  $('assembled').setAttribute('stroke-width', Math.max(b.w, b.h) / 700);
  $('assembled').innerHTML = html;
}

function drawSheets() {
  $('sheets').innerHTML = sheets.map((sheet) => {
    const flip = ([x, y]) => [x, sheet.height - y];
    const parts = sheet.parts.map((part) => {
      const b = bounds(part.outline.map(flip));
      return `<path fill="none" d="${[part.outline, ...part.holes].map((path) => line(path.map(flip))).join('')}"/><text x="${b.x + b.w / 2}" y="${b.y + b.h / 2}" font-size="${sheet.width / 40}">${part.name}</text>`;
    });
    return `<svg viewBox="0 0 ${sheet.width} ${sheet.height}" style="aspect-ratio: ${sheet.width} / ${sheet.height}; width: calc(46vh * ${sheet.width / sheet.height})" stroke-width="${sheet.width / 700}">${parts.join('')}</svg>`;
  }).join('');
}

function update() {
  const o = read(), notes = [];
  sheets = [];
  try {
    const result = box(o);
    notes.push(...result.notes);
    const nested = nest(result.parts.map((part) => compensate(part, o.kerf || 0)), { width: o.sheetWidth, height: o.sheetHeight });
    if (nested.tooBig.length) notes.push(`Larger than the sheet: ${nested.tooBig.map((p) => p.name).join(', ')}.`);
    else sheets = nested.sheets;
    drawAssembled(result, o.thickness);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    notes.push(error.message);
    $('assembled').innerHTML = '';
  }
  drawSheets();
  $('note').textContent = notes.join(' ');
  $('svg').disabled = $('dxf').disabled = !sheets.length;
}

function save(extension, write) {
  const o = read();
  sheets.forEach((sheet, i) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([write(sheet)]));
    link.download = `box-${o.width}x${o.depth}x${o.height}${sheets.length > 1 ? '-' + (i + 1) : ''}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
}

form.addEventListener('input', update);
form.addEventListener('submit', (event) => event.preventDefault());
$('svg').onclick = () => save('svg', toSvg);
$('dxf').onclick = () => save('dxf', toDxf);
update();
