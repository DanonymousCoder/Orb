import crypto from 'node:crypto';
import jpeg from 'jpeg-js';

/** A synthetic JPEG made of random grey blocks: the same seed always gives the same picture. */
export function syntheticJpeg(seed: string, quality = 90): Buffer {
  const width = 170;
  const height = 160;
  let pool = crypto.createHash('sha512').update(seed).digest();
  while (pool.length < 17 * 16) {
    pool = Buffer.concat([pool, crypto.createHash('sha512').update(pool).digest()]);
  }
  const data = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const shade = pool[Math.floor(y / 10) * 17 + Math.floor(x / 10)]!;
      data.fill(shade, (y * width + x) * 4, (y * width + x) * 4 + 3);
    }
  }
  return Buffer.from(jpeg.encode({ data, width, height }, quality).data);
}

export const syntheticImage = (seed: string, quality?: number) =>
  syntheticJpeg(seed, quality).toString('base64');
