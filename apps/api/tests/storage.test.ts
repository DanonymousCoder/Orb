import { describe, it, expect, afterEach } from 'vitest';
import {
  GcsObjectStorage,
  MemoryObjectStorage,
  StorageError,
  createObjectStorage,
} from '../src/providers/storage.js';

describe('object storage', () => {
  const previousMode = process.env.API_MODE;
  const previousBucket = process.env.STORAGE_BUCKET;

  afterEach(() => {
    if (previousMode === undefined) delete process.env.API_MODE;
    else process.env.API_MODE = previousMode;
    if (previousBucket === undefined) delete process.env.STORAGE_BUCKET;
    else process.env.STORAGE_BUCKET = previousBucket;
  });

  it('keeps bytes in memory in stub mode', async () => {
    const storage = new MemoryObjectStorage();
    await storage.put('documents/app/file.jpg', Buffer.from('hello'), 'image/jpeg');
    await expect(storage.get('documents/app/file.jpg')).resolves.toEqual(Buffer.from('hello'));
    await expect(storage.get('missing')).rejects.toBeInstanceOf(StorageError);
  });

  it('requires a bucket when the API runs live', () => {
    process.env.API_MODE = 'live';
    delete process.env.STORAGE_BUCKET;
    expect(() => createObjectStorage()).toThrow(/STORAGE_BUCKET/);
  });

  it('keeps bytes in memory in live mode when STORAGE_MODE=memory', () => {
    const storage = createObjectStorage({ API_MODE: 'live', STORAGE_MODE: 'memory' });
    expect(storage.mode).toBe('memory');
  });

  it('uploads and downloads through the Cloud Storage JSON API', async () => {
    const calls: { url: string; method: string; authorization?: string; body?: string }[] = [];
    const stored = Buffer.from('jpeg-bytes');
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push({
        url,
        method: init?.method ?? 'GET',
        authorization: new Headers(init?.headers).get('authorization') ?? undefined,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });
      if (url.includes('uploadType=media')) {
        return new Response('{}', { status: 200 });
      }
      return new Response(stored, { status: 200 });
    };

    const storage = new GcsObjectStorage('orb-docs', fetchImpl, async () => 'ya29.test');
    await storage.put('documents/app-1/licence.jpg', stored, 'image/jpeg');
    const downloaded = await storage.get('documents/app-1/licence.jpg');

    expect(downloaded).toEqual(stored);
    expect(calls[0]?.url).toContain('/b/orb-docs/o?uploadType=media');
    expect(calls[0]?.url).toContain(encodeURIComponent('documents/app-1/licence.jpg'));
    expect(calls[0]?.authorization).toBe('Bearer ya29.test');
    expect(calls[1]?.url).toContain('/b/orb-docs/o/');
    expect(calls[1]?.url).toContain('alt=media');
  });

  it('asks the metadata server for a token once and reuses it', async () => {
    const previousToken = process.env.GCS_ACCESS_TOKEN;
    delete process.env.GCS_ACCESS_TOKEN;
    const calls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('metadata.google.internal')) {
        return Response.json({ access_token: 'metadata-token', expires_in: 3600 });
      }
      return new Response(null, { status: 204 });
    };

    try {
      const storage = new GcsObjectStorage('orb-docs', fetchImpl);
      await storage.put('documents/a/b.jpg', Buffer.from('x'), 'image/jpeg');
      await storage.put('documents/a/c.jpg', Buffer.from('y'), 'image/jpeg');
    } finally {
      if (previousToken === undefined) delete process.env.GCS_ACCESS_TOKEN;
      else process.env.GCS_ACCESS_TOKEN = previousToken;
    }

    expect(calls.filter((url) => url.includes('metadata.google.internal'))).toHaveLength(1);
    expect(calls.filter((url) => url.includes('uploadType=media'))).toHaveLength(2);
  });
});
