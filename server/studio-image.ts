import { deflateSync, inflateSync } from 'node:zlib';
import { IMAGE_BYTES, IMAGE_EDGE } from './studio-data.ts';
import { StudioError } from './vibe-studio.ts';

const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const crcTable = Array.from({ length: 256 }, (_, byte) => {
  for (let i = 0; i < 8; ++i) byte = (byte >>> 1) ^ (byte & 1 ? 0xedb88320 : 0);
  return byte >>> 0;
});
const crc = (bytes: Uint8Array) => {
  let result = 0xffffffff;
  for (const byte of bytes) result = (result >>> 8) ^ crcTable[(result ^ byte) & 255];
  return (result ^ 0xffffffff) >>> 0;
};
const invalid = () =>
  new StudioError(
    `Upload a transparent, non-interlaced RGBA PNG up to ${IMAGE_EDGE} × ${IMAGE_EDGE} pixels and ${IMAGE_BYTES / 1000} KB.`,
  );

function chunk(name: string, body: Uint8Array) {
  const data = Buffer.alloc(body.length + 12);
  data.writeUInt32BE(body.length);
  data.write(name, 4, 4, 'ascii');
  data.set(body, 8);
  data.writeUInt32BE(crc(data.subarray(4, body.length + 8)), body.length + 8);
  return data;
}

export function studioImage(data: Uint8Array): string {
  const input = Buffer.from(data);
  if (input.length < 45 || input.length > IMAGE_BYTES || !input.subarray(0, 8).equals(signature))
    throw invalid();
  const pixels: Uint8Array[] = [];
  let header: Buffer | undefined,
    ended = false,
    closedPixels = false;
  for (let offset = 8; offset < input.length;) {
    if (offset + 12 > input.length) throw invalid();
    const size = input.readUInt32BE(offset),
      end = offset + 12 + size;
    if (end > input.length || crc(input.subarray(offset + 4, end - 4)) !== input.readUInt32BE(end - 4))
      throw invalid();
    const name = input.toString('latin1', offset + 4, offset + 8);
    const bytes = input.subarray(offset + 8, end - 4);
    if (name === 'IHDR' && offset === 8 && size === 13) header = bytes;
    else if (!header || !/^[A-Za-z]{4}$/.test(name)) throw invalid();
    else if (name === 'IEND') {
      if (size !== 0 || end !== input.length || !pixels.length) throw invalid();
      ended = true;
    } else if (name === 'IDAT') {
      if (closedPixels) throw invalid();
      pixels.push(bytes);
    } else {
      if (name[0] === name[0].toUpperCase() && name !== 'PLTE') throw invalid();
      if (pixels.length) closedPixels = true;
    }
    offset = end;
  }
  if (!header || !ended) throw invalid();
  const width = header.readUInt32BE(0),
    height = header.readUInt32BE(4);
  if (
    !width ||
    width > IMAGE_EDGE ||
    !height ||
    height > IMAGE_EDGE ||
    header[8] !== 8 ||
    header[9] !== 6 ||
    header[10] ||
    header[11] ||
    header[12]
  )
    throw invalid();
  const stride = width * 4 + 1,
    maximum = stride * height;
  let scan: Buffer;
  try {
    scan = inflateSync(Buffer.concat(pixels), { maxOutputLength: maximum });
  } catch {
    throw invalid();
  }
  if (scan.length !== maximum) throw invalid();
  let transparent = false,
    visible = false;
  // Alpha predictors only depend on the same channel of adjacent pixels.
  const prev = new Uint8Array(width),
    row = new Uint8Array(width);
  for (let y = 0; y < height; y++) {
    const filter = scan[y * stride];
    if (filter > 4) throw invalid();
    for (let x = 0; x < width; x++) {
      const left = row[x - 1] ?? 0,
        up = prev[x],
        upperLeft = prev[x - 1] ?? 0;
      const p = left + up - upperLeft,
        a = Math.abs(p - left),
        b = Math.abs(p - up),
        c = Math.abs(p - upperLeft);
      const predictor = [0, left, up, (left + up) >>> 1, a <= b && a <= c ? left : b <= c ? up : upperLeft][
        filter
      ];
      row[x] = scan[y * stride + (x + 1) * 4] + predictor;
      transparent ||= row[x] < 255;
      visible ||= row[x] > 0;
    }
    prev.set(row);
  }
  if (!transparent || !visible) throw invalid();
  // Re-encode the bounded stream and remove ancillary metadata before storage.
  const output = Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(scan)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  if (output.length > IMAGE_BYTES) throw invalid();
  return output.toString('base64');
}
