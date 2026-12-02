import { mkdir, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";

const sizes = [16, 32, 48, 128];
const scale = (size) => size / 128;
const color = (hex) => [0, 2, 4].map((index) => Number.parseInt(hex.slice(index, index + 2), 16)).concat(255);

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(name, data) {
  const type = Buffer.from(name);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([length, type, data, checksum]);
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function render(size) {
  const factor = scale(size);
  const pixels = Buffer.alloc(size * size * 4);
  const points = [[20, 69], [43, 69], [54, 43], [68, 91], [82, 59], [94, 69], [108, 69]];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / factor;
      const py = (y + 0.5) / factor;
      const inRounded = px >= 5 && px <= 123 && py >= 5 && py <= 123 &&
        !((px < 27 && py < 27 && Math.hypot(px - 27, py - 27) > 22) ||
          (px > 101 && py < 27 && Math.hypot(px - 101, py - 27) > 22) ||
          (px < 27 && py > 101 && Math.hypot(px - 27, py - 101) > 22) ||
          (px > 101 && py > 101 && Math.hypot(px - 101, py - 101) > 22));
      let rgba = inRounded ? color("1570EF") : [0, 0, 0, 0];
      const onPulse = points.slice(1).some((point, index) => distanceToSegment(px, py, ...points[index], ...point) <= 5.5);
      if (onPulse) rgba = color("FFFFFF");
      if (Math.hypot(px - 98, py - 35) <= 10) rgba = color("FFCF4A");
      const offset = (y * size + x) * 4;
      pixels.set(rgba, offset);
    }
  }
  const scanlines = Buffer.alloc(size * (size * 4 + 1));
  for (let row = 0; row < size; row++) pixels.copy(scanlines, row * (size * 4 + 1) + 1, row * size * 4, (row + 1) * size * 4);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(scanlines)), chunk("IEND", Buffer.alloc(0))]);
}

await mkdir(new URL("../icons/", import.meta.url), { recursive: true });
for (const size of sizes) await writeFile(new URL(`../icons/icon-${size}.png`, import.meta.url), render(size));
