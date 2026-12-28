# Fingerjoint

Boxes for laser cutting that fit together without measuring twice. Set the sizes, save an SVG or a DXF, cut.

![Fingerjoint with a box and its sheet](media/fingerjoint.png)

**[Open Fingerjoint](https://ddatakrash.github.io/fingerjoint/)**

- Outer or inner sizes, with or without a lid and handles.
- Kerf compensation. Parts grow by half of what the beam burns and holes shrink by the same, so the joint is tight without glue.
- Parts laid out on your sheet size, on as many sheets as needed.
- Holes come before outlines in the file, because a part can shift once its outline is cut.

Everything runs in the page. Nothing is uploaded.

## Finding your kerf

Cut a 100 mm square with kerf set to 0 and measure it. The difference to 100 is your kerf, usually between 0.1 and 0.25 mm. It changes with the material, the thickness and the focus. If joints come out loose, raise it by 0.05.

## As a library

The geometry has no dependencies and knows nothing about the page.

```js
import { box } from './docs/box.js';
import { compensate } from './docs/geometry.js';
import { nest, toSvg } from './docs/sheet.js';

const { parts } = box({ width: 180, depth: 120, height: 90, thickness: 3, finger: 12, lid: true });
const { sheets, tooBig } = nest(parts.map((part) => compensate(part, 0.15)), { width: 600, height: 300 });
const files = sheets.map(toSvg);
```

| File | What it does |
| --- | --- |
| `docs/geometry.js` | Finger edges, outlines, offset and kerf |
| `docs/box.js` | The parts of a box and where each one goes |
| `docs/sheet.js` | Layout on sheets, SVG and DXF |
| `docs/app.js` | The page |

## Tests

`npm test`. The one that matters puts the box together in memory, samples thousands of points inside its walls and checks that each point belongs to exactly one part. A gap or an overlap of the joints fails it.

## License

[MIT](LICENSE)
