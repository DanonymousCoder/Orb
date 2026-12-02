import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Document bytes live behind this interface.
 * Stub mode keeps them in memory. Live mode (API_MODE=live) writes to the
 * STORAGE_MODE=file keeps them under DATA_DIR on local disk.
 * Cloud Storage bucket in STORAGE_BUCKET, using GCS_ACCESS_TOKEN when it is
 * set and the Cloud Run metadata server otherwise. STORAGE_MODE=memory keeps
 * bytes in memory even in live mode, so live extraction runs without a bucket.
 */

const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageError';
  }
}

/** The requested object does not exist (as opposed to storage being unreachable). */
export class StorageNotFoundError extends StorageError {}

export interface ObjectStorage {
  readonly name: string;
  readonly mode: 'memory' | 'file' | 'gcs';
  put(objectPath: string, body: Buffer, contentType: string): Promise<void>;
  get(objectPath: string): Promise<Buffer>;
}

export class MemoryObjectStorage implements ObjectStorage {
  readonly name = 'memory';
  readonly mode = 'memory' as const;
  private readonly objects = new Map<string, Buffer>();

  async put(objectPath: string, body: Buffer, _contentType: string): Promise<void> {
    this.objects.set(objectPath, Buffer.from(body));
  }

  async get(objectPath: string): Promise<Buffer> {
    const found = this.objects.get(objectPath);
    if (!found) {
      throw new StorageNotFoundError(`No stored object at ${objectPath}`);
    }
    return Buffer.from(found);
  }

  clear(): void {
    this.objects.clear();
  }
}

/** Stores objects as files under one directory, for a single server with a persistent disk. */
export class FileObjectStorage implements ObjectStorage {
  readonly name = 'file';
  readonly mode = 'file' as const;
  private readonly root: string;

  constructor(directory: string) {
    this.root = path.resolve(directory);
  }

  private resolve(objectPath: string): string {
    const full = path.resolve(this.root, objectPath);
    if (!full.startsWith(this.root + path.sep)) {
      throw new StorageError('Object path escapes the storage directory');
    }
    return full;
  }

  async put(objectPath: string, body: Buffer, _contentType: string): Promise<void> {
    const target = this.resolve(objectPath);
    const temporary = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    try {
      await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
      await fs.writeFile(temporary, body, { mode: 0o600 });
      // Rename is atomic, so a crash never leaves a half-written object behind
      await fs.rename(temporary, target);
    } catch {
      await fs.rm(temporary, { force: true });
      throw new StorageError('Could not store document');
    }
  }

  async get(objectPath: string): Promise<Buffer> {
    try {
      return await fs.readFile(this.resolve(objectPath));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new StorageNotFoundError(`No stored object at ${objectPath}`);
      }
      throw new StorageError('Could not read document');
    }
  }

  async clear(): Promise<void> {
    await fs.rm(path.join(this.root, 'documents'), { recursive: true, force: true });
  }
}

interface TokenResponse {
  access_token?: unknown;
  expires_in?: unknown;
}

export class GcsObjectStorage implements ObjectStorage {
  readonly name = 'gcs';
  readonly mode = 'gcs' as const;
  private cachedToken?: { value: string; expiresAt: number };

  constructor(
    private readonly bucket: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly tokenSource?: () => Promise<string>,
  ) {}

  async put(objectPath: string, body: Buffer, contentType: string): Promise<void> {
    const token = await this.accessToken();
    const url =
      `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(this.bucket)}/o` +
      `?uploadType=media&name=${encodeURIComponent(objectPath)}`;
    const response = await this.fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': contentType || 'application/octet-stream',
      },
      body: new Uint8Array(body),
    });
    if (!response.ok) {
      throw new StorageError(`Could not store document (${response.status})`);
    }
  }

  async get(objectPath: string): Promise<Buffer> {
    const token = await this.accessToken();
    const url =
      `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(this.bucket)}/o/` +
      `${encodeURIComponent(objectPath)}?alt=media`;
    const response = await this.fetchImpl(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 404) {
      throw new StorageNotFoundError(`Could not read document (${response.status})`);
    }
    if (!response.ok) {
      throw new StorageError(`Could not read document (${response.status})`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  private async accessToken(): Promise<string> {
    if (this.tokenSource) {
      return this.tokenSource();
    }
    const fromEnv = process.env.GCS_ACCESS_TOKEN?.trim();
    if (fromEnv) {
      return fromEnv;
    }
    if (this.cachedToken && this.cachedToken.expiresAt > Date.now() + 30_000) {
      return this.cachedToken.value;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(METADATA_TOKEN_URL, {
        headers: { 'Metadata-Flavor': 'Google' },
      });
    } catch {
      throw new StorageError('Could not obtain Google Cloud credentials');
    }
    if (!response.ok) {
      throw new StorageError('Could not obtain Google Cloud credentials');
    }

    const body = (await response.json()) as TokenResponse;
    if (typeof body.access_token !== 'string' || body.access_token.length === 0) {
      throw new StorageError('Could not obtain Google Cloud credentials');
    }
    const expiresIn = typeof body.expires_in === 'number' ? body.expires_in : 3600;
    this.cachedToken = {
      value: body.access_token,
      expiresAt: Date.now() + expiresIn * 1000,
    };
    return body.access_token;
  }
}

export function createObjectStorage(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): ObjectStorage {
  if (env.STORAGE_MODE?.trim() === 'memory') {
    return new MemoryObjectStorage();
  }
  if (env.STORAGE_MODE?.trim() === 'file') {
    const directory = env.DATA_DIR?.trim();
    if (!directory) {
      throw new StorageError('STORAGE_MODE=file requires DATA_DIR');
    }
    return new FileObjectStorage(directory);
  }
  // If Cloud Storage is wired with a real non-placeholder bucket and not in test, default to GcsObjectStorage
  if (
    env.STORAGE_BUCKET?.trim() &&
    env.STORAGE_BUCKET.trim() !== 'your-gcs-bucket-name' &&
    env.NODE_ENV !== 'test'
  ) {
    return new GcsObjectStorage(env.STORAGE_BUCKET.trim(), fetchImpl);
  }
  if (env.API_MODE === 'live') {
    const bucket = env.STORAGE_BUCKET?.trim();
    if (!bucket) {
      throw new StorageError('API_MODE=live requires STORAGE_BUCKET');
    }
    if (bucket === 'your-gcs-bucket-name' && env.NODE_ENV !== 'test') {
      return new MemoryObjectStorage();
    }
    return new GcsObjectStorage(bucket, fetchImpl);
  }
  return new MemoryObjectStorage();
}

let singleton: ObjectStorage | undefined;

/** One storage adapter for the process, chosen from API_MODE on first use. */
export function getObjectStorage(): ObjectStorage {
  if (!singleton) {
    singleton = createObjectStorage();
  }
  return singleton;
}
