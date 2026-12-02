import { crc32, deflateSync } from 'node:zlib';

import { createRandom } from './random.js';

const WIDTH = 1600;
const HEIGHT = 1067;
/** DevFest colours: blue, red, yellow, green, plus a warm stage white. */
const LIGHTS: [number, number, number][] = [
  [66, 133, 244],
  [234, 67, 53],
  [251, 188, 5],
  [52, 168, 83],
  [255, 236, 200],
];

/**
 * A made-up "stage lights" photo for the demo gallery: a dark hall, a glowing stage, out-of-focus
 * lights and a row of audience silhouettes. Drawn in code so the repository carries no image
 * files and no licences; the same variant always gives the same picture.
 */
export function renderStagePhoto(variant: number): Buffer {
  const random = createRandom(4242 + variant * 97);
  const hue = LIGHTS[variant % LIGHTS.length]!;
  const bokeh = Array.from({ length: 14 }, () => ({
    x: random.int(0, WIDTH),
    y: random.int(40, Math.round(HEIGHT * 0.6)),
    r: random.int(30, 140),
    color: random.chance(0.5) ? hue : random.pick(LIGHTS),
    strength: 0.25 + random.next() * 0.45,
  }));
  const stageTop = Math.round(HEIGHT * (0.62 + random.next() * 0.06));
  const heads = Array.from({ length: 22 }, (_, index) => ({
    x: Math.round((index + random.next()) * (WIDTH / 21)),
    r: random.int(38, 60),
  }));

  const raw = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    const row = y * (WIDTH * 3 + 1);
    raw[row] = 0; // filter: none
    const t = y / HEIGHT;
    for (let x = 0; x < WIDTH; x++) {
      // A dark hall, slightly lit by the main colour from the top.
      let r = 10 + hue[0] * 0.18 * (1 - t);
      let g = 12 + hue[1] * 0.18 * (1 - t);
      let b = 28 + hue[2] * 0.22 * (1 - t);
      if (y > stageTop) {
        // The stage floor catches the light.
        const glow = Math.max(0, 1 - (y - stageTop) / (HEIGHT * 0.25)) * 0.55;
        r += 230 * glow;
        g += 210 * glow;
        b += 190 * glow;
      }
      for (const light of bokeh) {
        const dx = x - light.x;
        const dy = y - light.y;
        const d2 = dx * dx + dy * dy;
        const r2 = light.r * light.r;
        if (d2 < r2 * 4) {
          const falloff =
            d2 < r2 ? 1 - (d2 / r2) * 0.35 : Math.max(0, 1 - Math.sqrt(d2) / (light.r * 2)) * 0.5;
          r += light.color[0] * light.strength * falloff;
          g += light.color[1] * light.strength * falloff;
          b += light.color[2] * light.strength * falloff;
        }
      }
      // Audience silhouettes along the bottom edge.
      for (const head of heads) {
        const dx = x - head.x;
        const dy = y - (HEIGHT - head.r * 0.6);
        if (
          dx * dx + dy * dy < head.r * head.r ||
          (y > HEIGHT - head.r * 0.4 && Math.abs(dx) < head.r * 1.6)
        ) {
          r = 8;
          g = 8;
          b = 14;
          break;
        }
      }
      const offset = row + 1 + x * 3;
      raw[offset] = Math.min(255, r);
      raw[offset + 1] = Math.min(255, g);
      raw[offset + 2] = Math.min(255, b);
    }
  }
  return png(WIDTH, HEIGHT, raw);
}

function png(width: number, height: number, raw: Buffer): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
