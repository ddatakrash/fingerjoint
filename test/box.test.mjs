import test from 'node:test';
import assert from 'node:assert/strict';
import { area, bounds, compensate, fingers, offset, roundedRect } from '../docs/geometry.js';
import { box } from '../docs/box.js';
import { nest, toDxf, toSvg } from '../docs/sheet.js';

function contains(path, x, y) {
  let inside = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [xi, yi] = path[i], [xj, yj] = path[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Puts the box together on a grid of points and counts how many parts claim each one.
function claims(options) {
  const { parts, size: { width: W, depth: D, height: H } } = box(options), t = options.thickness;
  const local = {
    front: (x, y, z) => y < t && [x, z], back: (x, y, z) => y > D - t && [x, z],
    left: (x, y, z) => x < t && [y, z], right: (x, y, z) => x > W - t && [y, z],
    floor: (x, y, z) => z < t && [x, y], lid: (x, y, z) => z > H - t && [x, y],
  };
  const found = { gaps: 0, overlaps: 0, points: 0 };
  const steps = (size) => [t * 0.31, t * 0.77, size - t * 0.31, size - t * 0.77, ...Array.from({ length: 41 }, (_, i) => t + ((size - 2 * t) * (i + 0.37)) / 41)];
  for (const x of steps(W)) for (const y of steps(D)) for (const z of steps(H)) {
    const shell = x < t || x > W - t || y < t || y > D - t || z < t || (options.lid && z > H - t);
    if (!shell) continue;
    const count = parts.filter((part) => { const p = local[part.name](x, y, z); return p && contains(part.outline, ...p); }).length;
    found.points++;
    if (count === 0) found.gaps++;
    if (count > 1) found.overlaps++;
  }
  return found;
}

for (const [name, options] of Object.entries({
  open: { width: 180, depth: 120, height: 90, thickness: 3 },
  'with lid': { width: 100, depth: 63, height: 41, thickness: 3, lid: true },
  'thick sheet, narrow fingers': { width: 200, depth: 130, height: 70, thickness: 9, finger: 5, lid: true },
  'inner sizes': { width: 50, depth: 50, height: 50, thickness: 6, inside: true },
})) {
  test(`assembled box has no gaps and no overlaps: ${name}`, () => {
    const { gaps, overlaps, points } = claims(options);
    assert.ok(points > 1000);
    assert.deepEqual({ gaps, overlaps }, { gaps: 0, overlaps: 0 });
  });
}

test('finger count is odd and fills the edge', () => {
  for (const length of [31, 100, 144, 500]) {
    const runs = fingers(length, 12, true, 3);
    assert.equal(runs.length % 2, 1);
    assert.ok(Math.abs(runs.reduce((sum, r) => sum + r.length, 0) - length) < 1e-9);
  }
});

test('kerf makes parts grow and holes shrink by half on each side', () => {
  const part = box({ width: 180, depth: 120, height: 90, thickness: 3, handles: true }).parts[2];
  const cut = compensate(part, 0.2), before = bounds(part.outline), after = bounds(cut.outline);
  assert.ok(Math.abs(after.w - before.w - 0.2) < 1e-9 && Math.abs(after.h - before.h - 0.2) < 1e-9);
  assert.ok(Math.abs(bounds(part.holes[0]).w - bounds(cut.holes[0]).w - 0.2) < 1e-3);
  assert.ok(area(cut.outline) > area(part.outline));
});

test('offset of a circle keeps it a circle', () => {
  for (const [x, y] of offset(roundedRect(0, 0, 40, 40, 20, 40), 1)) assert.ok(Math.abs(Math.hypot(x, y) - 21) < 0.01);
});

test('nested parts stay on the sheet and apart', () => {
  const { parts } = box({ width: 180, depth: 120, height: 90, thickness: 3, lid: true });
  const { sheets, tooBig } = nest(parts, { width: 400, height: 300, margin: 5, gap: 3 });
  assert.equal(tooBig.length, 0);
  assert.equal(sheets.flatMap((s) => s.parts).length, 6);
  for (const sheet of sheets) {
    const boxes = sheet.parts.map((p) => bounds(p.outline));
    boxes.forEach((a, i) => {
      assert.ok(a.x >= 5 - 1e-9 && a.y >= 5 - 1e-9 && a.x + a.w <= 395 + 1e-9 && a.y + a.h <= 295 + 1e-9);
      for (const b of boxes.slice(i + 1)) assert.ok(a.x + a.w + 3 <= b.x + 1e-9 || b.x + b.w + 3 <= a.x + 1e-9 || a.y + a.h + 3 <= b.y + 1e-9 || b.y + b.h + 3 <= a.y + 1e-9);
    });
    for (const p of sheet.parts) assert.ok(area(p.outline) > 0, 'turning a part must not mirror it');
  }
});

test('a part larger than the sheet is reported', () => {
  const { parts } = box({ width: 500, depth: 120, height: 90, thickness: 3 });
  assert.deepEqual(nest(parts, { width: 400, height: 300 }).tooBig.map((p) => p.name), ['front', 'back', 'floor']);
});

test('files list holes before outlines and keep the real size', () => {
  const { parts } = box({ width: 180, depth: 120, height: 90, thickness: 3, handles: true });
  const [sheet] = nest(parts, { width: 600, height: 400 }).sheets;
  const svg = toSvg(sheet), dxf = toDxf(sheet);
  assert.match(svg, /width="600mm" height="400mm" viewBox="0 0 600 400"/);
  assert.equal(svg.match(/<path/g).length, 7);
  assert.equal(dxf.match(/POLYLINE/g).length, 7);
  assert.equal(dxf.match(/SEQEND/g).length, 7);
  assert.ok(!/NaN|Infinity/.test(svg + dxf));
});

test('impossible sizes are refused', () => {
  assert.throws(() => box({ width: 10, depth: 100, height: 100, thickness: 3 }), /at least 15 mm/);
  assert.throws(() => box({ width: NaN, depth: 100, height: 100, thickness: 3 }), RangeError);
});
