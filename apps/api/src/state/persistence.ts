import type { Application } from '@orb/shared';
import { StorageNotFoundError, type ObjectStorage } from '../providers/storage.js';

const STATE_OBJECT = 'state/applications.json';

/**
 * Keeps the application store across restarts by writing a snapshot to the same
 * place documents live. This suits one API instance; it is not a database, and two
 * instances writing at once would overwrite each other.
 */
export class SnapshotPersistence {
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly storage: ObjectStorage,
    private readonly snapshot: () => Application[],
  ) {}

  /** Throws if a snapshot exists but cannot be read, so it is never overwritten blindly. */
  async load(): Promise<Application[]> {
    let raw: Buffer;
    try {
      raw = await this.storage.get(STATE_OBJECT);
    } catch (err) {
      if (err instanceof StorageNotFoundError) return [];
      throw err;
    }
    const parsed = JSON.parse(raw.toString('utf8')) as { applications?: unknown };
    if (!Array.isArray(parsed.applications)) {
      throw new Error(`Saved state in ${STATE_OBJECT} is not in the expected format`);
    }
    return parsed.applications as Application[];
  }

  /** Writes run one at a time, each taking the newest state when its turn comes. */
  save(): Promise<void> {
    const write = this.tail.then(() =>
      this.storage.put(
        STATE_OBJECT,
        Buffer.from(JSON.stringify({ applications: this.snapshot() }), 'utf8'),
        'application/json',
      ),
    );
    this.tail = write.catch(() => undefined);
    return write;
  }
}
