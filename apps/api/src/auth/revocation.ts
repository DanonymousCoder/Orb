import { StorageNotFoundError, getObjectStorage } from '../providers/storage.js';

const OBJECT = 'state/revoked-sessions.json';

/** Signed-out session ids, each kept until the session would have expired anyway. */
const revoked = new Map<string, number>();
let tail: Promise<unknown> = Promise.resolve();

export function isRevoked(sessionId: string): boolean {
  return revoked.has(sessionId);
}

/** Records a sign-out and, with file or bucket storage, saves it so a restart keeps it. */
export async function revokeSession(sessionId: string, expiresAtSeconds: number): Promise<void> {
  const now = Date.now() / 1000;
  for (const [id, expires] of revoked) {
    if (expires <= now) revoked.delete(id);
  }
  revoked.set(sessionId, expiresAtSeconds);

  const storage = getObjectStorage();
  if (storage.mode === 'memory') return;
  // One write at a time, each taking the newest list
  const write = tail.then(() =>
    storage.put(OBJECT, Buffer.from(JSON.stringify([...revoked])), 'application/json'),
  );
  tail = write.catch(() => undefined);
  await write;
}

/** Call before listening. Throws if a saved list exists but cannot be read. */
export async function loadRevokedSessions(): Promise<void> {
  const storage = getObjectStorage();
  if (storage.mode === 'memory') return;
  let raw: Buffer;
  try {
    raw = await storage.get(OBJECT);
  } catch (err) {
    if (err instanceof StorageNotFoundError) return;
    throw err;
  }
  for (const [id, expires] of JSON.parse(raw.toString('utf8')) as Array<[string, number]>) {
    revoked.set(id, expires);
  }
}
