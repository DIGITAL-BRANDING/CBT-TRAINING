import { deflateSync } from 'node:zlib';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const tag = Buffer.from(type);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([tag, data])));
  return Buffer.concat([length, tag, data, crc]);
}
const mark = [[27,24],[27,76],[39,76],[39,55],[59,76],[76,76],[51,49],[74,24],[58,24],[39,45],[39,24]];
function inside(x, y) {
  let hit = false;
  for (let i = 0, j = mark.length - 1; i < mark.length; j = i++) {
    const [xi, yi] = mark[i], [xj, yj] = mark[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
// The production brand asset is supplied as a transparent PNG. Keep the exact-size
// icons generated from it instead of replacing them with the legacy K mark on each build.
if (existsSync(fileURLToPath(new URL('../public/kindness-one-logo.png', import.meta.url)))) process.exit(0);
for (const size of [192, 512]) {
  const pixels = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + .5) * 100 / size, py = (y + .5) * 100 / size;
      const color = inside(px, py) ? [255,255,255] : (px - 76) ** 2 + (py - 24) ** 2 < 25 ? [181,189,255] : [83,91,236];
      const offset = y * (size * 3 + 1) + 1 + x * 3;
      pixels.set(color, offset);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 2;
  const png = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
  await writeFile(fileURLToPath(new URL('../public/icon-' + size + '.png', import.meta.url)), png);
}
