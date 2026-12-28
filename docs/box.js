import { fingers, straight, outline, roundedRect } from './geometry.js';

const rect = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];

// Parts of a finger-jointed box. `place` takes a point of the flat part, and a depth into the sheet, to its position in the box.
export function box({ width, depth, height, thickness: t, finger = 12, lid = false, handles = false, inside = false }) {
  if (inside) { width += 2 * t; depth += 2 * t; height += (lid ? 2 : 1) * t; }
  const smallest = Math.min(width, depth, height);
  if (!(t > 0) || !(finger > 0)) throw new RangeError('Thickness and finger width must be positive.');
  if (!(smallest >= 5 * t)) throw new RangeError(`Every outer side needs at least ${+(5 * t).toFixed(1)} mm for this thickness.`);

  // The end finger of a panel must cover the panel it meets, so it can't be narrower than the sheet.
  const edge = (length, startsOut) => fingers(length, Math.max(finger, t * 1.5), startsOut, t);
  const front = outline(rect(width, height), [edge(width, true), edge(height, true), lid ? edge(width, true) : straight(width), edge(height, true)]);
  const side = outline(rect(depth, height), [edge(depth, true), edge(height, false), lid ? edge(depth, true) : straight(depth), edge(height, false)]);
  const floor = outline(rect(width, depth), [edge(width, false), edge(depth, false), edge(width, false), edge(depth, false)]);

  const grip = { w: Math.min(depth * 0.45, 100), h: Math.min(26, height * 0.25) };
  const hasGrip = handles && grip.h >= 15;                     // anything lower does not fit a hand
  const sideHoles = hasGrip ? [roundedRect(depth / 2, height - t - 8 - grip.h / 2, grip.w, grip.h, Math.min(grip.h, grip.w) / 2)] : [];

  const parts = [
    { name: 'front', outline: front, holes: [], place: ([x, y], z) => [x, z, y] },
    { name: 'back', outline: front, holes: [], place: ([x, y], z) => [x, depth - t + z, y] },
    { name: 'left', outline: side, holes: sideHoles, place: ([x, y], z) => [z, x, y] },
    { name: 'right', outline: side, holes: sideHoles, place: ([x, y], z) => [width - t + z, x, y] },
    { name: 'floor', outline: floor, holes: [], place: ([x, y], z) => [x, y, z] },
  ];
  if (lid) parts.push({ name: 'lid', outline: floor, holes: [], place: ([x, y], z) => [x, y, height - t + z] });
  return { parts, size: { width, depth, height }, notes: handles && !hasGrip ? ['The box is too low for handles, so they were left out.'] : [] };
}
