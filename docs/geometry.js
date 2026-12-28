// Edges with fingers, outlines and kerf. Units are millimetres, x to the right and y up.
//
// An edge is a list of runs { length, depth }. Depth 0 sits on the nominal line and a positive depth
// is a notch that goes that far into the part. Two parts join when one starts with a finger where the other starts with a notch.

// The count is always odd, so both ends of an edge are equal and a part can be flipped.
export function fingers(length, width, startsOut, thickness) {
  let count = Math.max(3, Math.round(length / width));
  if (count % 2 === 0) count++;
  return Array.from({ length: count }, (_, i) => ({ length: length / count, depth: (i % 2 === 0) === startsOut ? 0 : thickness }));
}

export const straight = (length) => [{ length, depth: 0 }];

// Counterclockwise outline from the corners and one edge per side.
// A corner is solid only where both edges that meet there are on the nominal line.
export function outline(corners, edges) {
  const sides = corners.map(([x, y], i) => {
    const [x2, y2] = corners[(i + 1) % corners.length], length = Math.hypot(x2 - x, y2 - y);
    const along = [(x2 - x) / length, (y2 - y) / length];
    return { x, y, along, inward: [-along[1], along[0]] };
  });
  const points = [];
  sides.forEach((side, i) => {
    const before = sides.at(i - 1), last = edges.at(i - 1).at(-1).depth, runs = edges[i];
    const at = (distance, depth) => [side.x + side.along[0] * distance + side.inward[0] * depth, side.y + side.along[1] * distance + side.inward[1] * depth];
    const [cx, cy] = at(0, runs[0].depth);
    points.push([cx + before.inward[0] * last, cy + before.inward[1] * last]);
    let distance = 0;
    for (let k = 0; k < runs.length - 1; k++) {
      distance += runs[k].length;
      if (runs[k].depth !== runs[k + 1].depth) points.push(at(distance, runs[k].depth), at(distance, runs[k + 1].depth));
    }
  });
  return points;
}

export function roundedRect(cx, cy, w, h, r, steps = 10) {
  const points = [];
  [[1, -1], [1, 1], [-1, 1], [-1, -1]].forEach(([sx, sy], corner) => {
    for (let i = 0; i <= steps; i++) {
      const angle = (corner - 1 + i / steps) * Math.PI / 2;
      points.push([cx + sx * (w / 2 - r) + r * Math.cos(angle), cy + sy * (h / 2 - r) + r * Math.sin(angle)]);
    }
  });
  return points;
}

export function area(path) {
  return path.reduce((sum, [x, y], i) => { const [x2, y2] = path[(i + 1) % path.length]; return sum + x * y2 - x2 * y; }, 0) / 2;
}

export function bounds(path) {
  const xs = path.map((p) => p[0]), ys = path.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

// Moves every side of a counterclockwise path outwards by `distance` and joins the sides again.
// It does not resolve self-intersections. Kerf is a fraction of a millimetre and the smallest feature is a few, so none appear.
export function offset(path, distance) {
  const points = path.filter(([x, y], i) => { const [px, py] = path.at(i - 1); return Math.hypot(x - px, y - py) > 1e-6; });
  const normal = ([x, y], [x2, y2]) => { const l = Math.hypot(x2 - x, y2 - y); return [(y2 - y) / l, (x - x2) / l]; };
  return points.map((point, i) => {
    const a = normal(points.at(i - 1), point), b = normal(point, points[(i + 1) % points.length]);
    const k = distance / (1 + a[0] * b[0] + a[1] * b[1]);
    return [point[0] + (a[0] + b[0]) * k, point[1] + (a[1] + b[1]) * k];
  });
}

// The beam eats half the kerf on each side of the line: parts grow by that much and holes shrink.
export function compensate(part, kerf) {
  if (!kerf) return part;
  return { ...part, outline: offset(part.outline, kerf / 2), holes: part.holes.map((hole) => offset(hole, -kerf / 2)) };
}
