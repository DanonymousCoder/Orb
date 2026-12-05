import crypto from 'node:crypto';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import type { ImageMimeType } from './content.js';

const HASH_SIDE = 16;
const MAX_PIXELS = 50_000_000;
/** Below this many set (or unset) bits the picture is too flat for a hash to identify it. */
const MIN_INFORMATIVE_BITS = 12;

export interface Fingerprint {
  contentHash: string;
  /** 256-bit difference hash in hex. Absent when the image cannot be decoded or is too plain. */
  perceptualHash?: string;
}

interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

function decode(buffer: Buffer, mimeType: ImageMimeType): Pixels | undefined {
  try {
    if (mimeType === 'image/jpeg') {
      return jpeg.decode(buffer, {
        useTArray: true,
        maxResolutionInMP: MAX_PIXELS / 1_000_000,
        maxMemoryUsageInMB: 512,
      });
    }
    if (mimeType === 'image/png') {
      // Dimensions sit in the IHDR chunk; check them before inflating anything
      if (buffer.length < 24) return undefined;
      if (buffer.readUInt32BE(16) * buffer.readUInt32BE(20) > MAX_PIXELS) return undefined;
      return PNG.sync.read(buffer);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/** Average brightness over a (side + 1) x side grid of equal cells. */
function brightnessGrid({ width, height, data }: Pixels): number[][] {
  const columns = HASH_SIDE + 1;
  const grid: number[][] = [];
  for (let row = 0; row < HASH_SIDE; row++) {
    const y0 = Math.floor((row * height) / HASH_SIDE);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) * height) / HASH_SIDE));
    const cells: number[] = [];
    for (let column = 0; column < columns; column++) {
      const x0 = Math.floor((column * width) / columns);
      const x1 = Math.max(x0 + 1, Math.floor(((column + 1) * width) / columns));
      let total = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          total += 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
        }
      }
      cells.push(total / ((y1 - y0) * (x1 - x0)));
    }
    grid.push(cells);
  }
  return grid;
}

function differenceHash(pixels: Pixels): string | undefined {
  if (pixels.width <= HASH_SIDE || pixels.height < HASH_SIDE) return undefined;
  let hex = '';
  let setBits = 0;
  let nibble = 0;
  let bits = 0;
  for (const row of brightnessGrid(pixels)) {
    for (let column = 0; column < HASH_SIDE; column++) {
      const bit = row[column]! > row[column + 1]! ? 1 : 0;
      setBits += bit;
      nibble = (nibble << 1) | bit;
      if (++bits === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bits = 0;
      }
    }
  }
  const total = HASH_SIDE * HASH_SIDE;
  if (setBits < MIN_INFORMATIVE_BITS || setBits > total - MIN_INFORMATIVE_BITS) return undefined;
  return hex;
}

/** Computed on the server from the uploaded bytes, so an applicant cannot choose it. */
export function fingerprintImage(buffer: Buffer, mimeType: ImageMimeType): Fingerprint {
  const pixels = decode(buffer, mimeType);
  return {
    contentHash: crypto.createHash('sha256').update(buffer).digest('hex'),
    perceptualHash: pixels ? differenceHash(pixels) : undefined,
  };
}
