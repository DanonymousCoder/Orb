import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, afterAll, beforeEach, vi } from 'vitest';
import type { Application, DocumentType, StaffUser } from '@orb/shared';
import { buildApp } from '../src/app.js';
import { resetRateLimits } from '../src/auth/rate-limit.js';
import { getSessionSecret, signSession, verifySession } from '../src/auth/session.js';
import { fingerprintImage } from '../src/documents/fingerprint.js';
import { redactUrl } from '../src/logger.js';
import { createObjectStorage } from '../src/providers/storage.js';
import { SnapshotPersistence } from '../src/state/persistence.js';
import { computeHexHammingDistance } from '@orb/rules';
import { syntheticImage, syntheticJpeg } from './helpers/images.js';

const app = buildApp();
afterAll(() => app.close());
beforeEach(() => resetRateLimits());

const reviewer: StaffUser = {
  id: 'staff:r',
  name: 'Reviewer One',
  email: 'r@example.test',
  role: 'Reviewer',
};
const auth = { authorization: `Bearer ${signSession(reviewer)}` };
const buxOnly = {
  authorization: `Bearer ${signSession({ ...reviewer, businessIds: ['bux'] })}`,
};

async function create(extra: Record<string, string> = {}) {
  const res = await app.inject({
    method: 'POST',
    url: '/applications',
    headers: auth,
    payload: {
      businessId: 'wheelers',
      fullName: 'Adaeze Okafor',
      phoneNumber: '+2348000000000',
      ...extra,
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json() as Application;
}

const upload = (token: string, type: DocumentType, contentBase64: string) =>
  app.inject({
    method: 'POST',
    url: `/applications/${token}/documents`,
    payload: { type, fileName: `${type}.jpg`, contentBase64 },
  });

const load = async (id: string) =>
  (
    await app.inject({ method: 'GET', url: `/applications/${id}`, headers: auth })
  ).json() as Application;

const post = (url: string, payload: object = {}, headers: Record<string, string> = auth) =>
  app.inject({ method: 'POST', url, headers, payload });

let seed = 0;
async function submitted(fullName = 'Adaeze Okafor') {
  const created = await create({ fullName });
  seed++;
  await upload(created.token, 'hackney_permit', syntheticImage(`h${seed}`));
  await upload(created.token, 'vio_certificate', syntheticImage(`v${seed}`));
  const res = await post(`/applications/${created.token}/submit`, {}, {});
  expect(res.statusCode).toBe(200);
  return created;
}

describe('sessions', () => {
  it('expire', () => {
    expect(verifySession(signSession(reviewer))).toEqual(reviewer);
    expect(verifySession(signSession(reviewer, getSessionSecret(), -1))).toBeNull();
  });

  it('need a private secret in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      for (const value of ['', 'short', 'change-me-to-a-secure-random-secret-string']) {
        vi.stubEnv('SESSION_SECRET', value);
        expect(() => getSessionSecret()).toThrow(/SESSION_SECRET/);
      }
      vi.stubEnv('SESSION_SECRET', 'x'.repeat(40));
      expect(getSessionSecret()).toHaveLength(40);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('request handling', () => {
  it('hides applicant tokens in logged URLs', () => {
    expect(redactUrl('/apply/validate/anything-secret')).toBe('/apply/validate/[REDACTED]');
    expect(redactUrl('/applications/tok_AbC-123_x/documents')).toBe(
      '/applications/tok_[REDACTED]/documents',
    );
  });

  it('is not fooled by a forged left-most forwarded address', async () => {
    let last = 0;
    for (let i = 0; i < 11; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        headers: { 'x-forwarded-for': `10.0.0.${i}, 203.0.113.7` },
        payload: { email: 'a@example.test', password: 'wrong' },
      });
      last = res.statusCode;
    }
    expect(last).toBe(429);
  });
});

describe('hostile input', () => {
  it('answers malformed sign-ins and cookies without a server error', async () => {
    const login = await post('/auth/login', { email: 1, password: ['x'] }, {});
    expect(login.statusCode).toBe(400);
    const me = await app.inject({ method: 'GET', url: '/auth/me', headers: { cookie: 'orb_staff_session=%' } });
    expect(me.statusCode).toBe(401);
    const fallback = await app.inject({ method: 'GET', url: '/auth/me', headers: { ...auth, cookie: 'orb_staff_session=%' } });
    expect(fallback.statusCode).toBe(200);
  });

  it('limits failed sign-ins per account even when the address keeps changing', async () => {
    const attempt = (i: number, email: string) =>
      post('/auth/login', { email, password: 'wrong' }, { 'x-forwarded-for': `198.51.100.${i}` });
    for (let i = 0; i < 20; i++) expect((await attempt(i, 'target@example.test')).statusCode).toBe(401);
    expect((await attempt(99, ' Target@Example.Test ')).statusCode).toBe(429);
    expect((await attempt(100, 'someone@example.test')).statusCode).toBe(401);
  });

  it('refuses unusable applicant fields', async () => {
    const good = { businessId: 'wheelers', fullName: 'Ada Obi', phoneNumber: '+2348000000000' };
    for (const bad of [
      { fullName: '   ' },
      { fullName: '12345' },
      { fullName: { a: 1 } },
      { fullName: 'a'.repeat(121) },
      { phoneNumber: 'abc' },
      { phoneNumber: ['1'] },
      { vehiclePlateNumber: 7 },
      { email: {} },
      { businessId: 5 },
    ]) {
      const res = await post('/applications', { ...good, ...bad });
      expect(res.statusCode, JSON.stringify(bad)).toBe(400);
    }
  });

  it('bounds file names and the number of uploads per application', async () => {
    const created = await create();
    const url = `/applications/${created.token}/documents`;
    const image = syntheticImage('many');
    for (let i = 0; i < 40; i++) {
      resetRateLimits();
      const res = await post(url, { type: 'hackney_permit', fileName: `${'n'.repeat(500)}.jpg`, contentBase64: image }, {});
      expect(res.statusCode).toBe(200);
    }
    resetRateLimits();
    expect((await upload(created.token, 'hackney_permit', image)).statusCode).toBe(409);
    const stored = (await load(created.id)).documents;
    expect(stored).toHaveLength(40);
    expect(stored[0]!.fileName).toHaveLength(200);
    expect(stored[0]!.fileName.endsWith('.jpg')).toBe(true);
  });
});

describe('uploads', () => {
  it('rejects content that is not an image, whatever type it claims', async () => {
    const created = await create();
    const res = await upload(
      created.token,
      'hackney_permit',
      Buffer.from('<script>alert(1)</script>').toString('base64'),
    );
    expect(res.statusCode).toBe(400);
    expect((await load(created.id)).documents).toHaveLength(0);
  });

  it('tells the applicant nothing beyond their own upload, and serves files inertly', async () => {
    const created = await create();
    const res = await upload(created.token, 'hackney_permit', syntheticImage('inert'));
    expect(Object.keys(res.json().document).sort()).toEqual(['fileName', 'id', 'type']);
    expect(Object.keys(res.json().application).sort()).toEqual(['id', 'status']);

    const file = await app.inject({
      method: 'GET',
      url: `/applications/${created.id}/documents/${res.json().document.id}/file`,
      headers: auth,
    });
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(file.headers['content-security-policy']).toContain('sandbox');
  });

  it('fingerprints re-encoded copies alike and different pictures apart', () => {
    const original = fingerprintImage(syntheticJpeg('doc', 90), 'image/jpeg');
    const reencoded = fingerprintImage(syntheticJpeg('doc', 60), 'image/jpeg');
    const other = fingerprintImage(syntheticJpeg('another'), 'image/jpeg');
    expect(original.contentHash).not.toBe(reencoded.contentHash);
    expect(
      computeHexHammingDistance(original.perceptualHash!, reencoded.perceptualHash!),
    ).toBeLessThanOrEqual(5);
    expect(
      computeHexHammingDistance(original.perceptualHash!, other.perceptualHash!),
    ).toBeGreaterThan(40);
  });
});

describe('decisions', () => {
  it('are refused before submission and after a final decision', async () => {
    const draft = await create();
    expect(
      (await post(`/applications/${draft.id}/decision`, { decision: 'cleared' })).statusCode,
    ).toBe(409);

    const done = await submitted();
    const url = `/applications/${done.id}/decision`;
    expect((await post(url, { decision: 'rejected' })).statusCode).toBe(400);
    expect((await post(url, { decision: 'cleared' })).statusCode).toBe(200);
    expect((await post(url, { decision: 'rejected', note: 'changed my mind' })).statusCode).toBe(
      409,
    );
  });

  it('require the requested documents to be replaced before resubmission', async () => {
    const created = await submitted();
    const res = await post(`/applications/${created.id}/decision`, {
      decision: 'needs_fix',
      note: 'Please resend',
      requestedDocuments: ['vio_certificate'],
    });
    expect(res.statusCode).toBe(200);

    const invite = await app.inject({ method: 'GET', url: `/apply/validate/${created.token}` });
    expect(invite.json()).toMatchObject({
      decisionNote: 'Please resend',
      requestedDocuments: ['vio_certificate'],
      replacedDocuments: [],
    });

    const early = await post(`/applications/${created.token}/submit`, {}, {});
    expect(early.statusCode).toBe(422);
    expect(early.json().missingDocuments).toEqual(['vio_certificate']);

    await upload(created.token, 'vio_certificate', syntheticImage('replacement'));
    expect((await load(created.id)).status).toBe('needs_fix');
    expect((await post(`/applications/${created.token}/submit`, {}, {})).statusCode).toBe(200);
  });
});

describe('overlapping requests', () => {
  it('records only one of two simultaneous submissions', async () => {
    const created = await create();
    await upload(created.token, 'hackney_permit', syntheticImage('twice-h'));
    await upload(created.token, 'vio_certificate', syntheticImage('twice-v'));
    const url = `/applications/${created.token}/submit`;
    const results = await Promise.all([post(url, {}, {}), post(url, {}, {})]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const log = (await load(created.id)).auditLog;
    expect(log.filter((e) => e.type === 'APPLICATION_SUBMITTED')).toHaveLength(1);
  });
});

describe('business access', () => {
  it('hides other businesses from a restricted reviewer', async () => {
    const created = await create();
    const list = await app.inject({ method: 'GET', url: '/applications', headers: buxOnly });
    expect(list.json().applications.every((a: Application) => a.businessId === 'bux')).toBe(true);
    for (const url of [`/applications/${created.id}`, `/review/applications/${created.id}`]) {
      expect((await app.inject({ method: 'GET', url, headers: buxOnly })).statusCode).toBe(404);
    }
    expect(
      (await post(`/applications/${created.id}/decision`, { decision: 'cleared' }, buxOnly))
        .statusCode,
    ).toBe(404);
    const forbidden = await post(
      '/applications',
      { businessId: 'wheelers', fullName: 'X Y', phoneNumber: '1' },
      buxOnly,
    );
    expect(forbidden.statusCode).toBe(403);
  });
});

describe('applicant details', () => {
  it('saves them with consent, without letting the applicant replace staff-entered references', async () => {
    const created = await create({ vehiclePlateNumber: 'KJA-428AA' });
    const url = `/applications/${created.token}/details`;
    expect((await post(url, { phoneNumber: '+234811' }, {})).statusCode).toBe(400);
    const res = await post(
      url,
      {
        consent: true,
        phoneNumber: '+234811',
        vehiclePlateNumber: 'ZZZ999ZZ',
        city: 'Lagos',
        fullName: 'Someone Else',
      },
      {},
    );
    expect(res.statusCode).toBe(200);
    expect((await load(created.id)).applicant).toMatchObject({
      fullName: 'Adaeze Okafor',
      phoneNumber: '+234811',
      vehiclePlateNumber: 'KJA-428AA',
      city: 'Lagos',
    });
  });

  it('lets the applicant supply and later correct a plate staff left blank', async () => {
    const created = await create();
    const url = `/applications/${created.token}/details`;
    await post(url, { consent: true, vehiclePlateNumber: 'abc123xy' }, {});
    await post(url, { consent: true, vehiclePlateNumber: 'KJA-428AA' }, {});
    expect((await load(created.id)).applicant.vehiclePlateNumber).toBe('KJA-428AA');
  });
});

describe('reviewer tools', () => {
  it('saves corrected fields, re-runs checks and keeps the reuse results', async () => {
    const created = await submitted('Musa Bello');
    let current = await load(created.id);
    expect(current.status).toBe('in_review');
    const reuseBefore = current.checkResults.filter((r) => r.id.startsWith('check-reused-image'));

    for (const doc of current.documents) {
      const res = await post(`/applications/${created.id}/documents/${doc.id}/fields`, {
        fields: [{ name: 'issued_to', value: 'Musa Bello' }],
      });
      expect(res.statusCode).toBe(200);
    }
    current = await load(created.id);
    expect(current.status).toBe('precheck_passed');
    expect(current.checkResults.filter((r) => r.id.startsWith('check-reused-image'))).toEqual(
      reuseBefore,
    );
    expect(current.documents[0]!.extractedFields.find((f) => f.name === 'issued_to')).toMatchObject(
      {
        value: 'Musa Bello',
        editedByStaff: true,
      },
    );

    const bad = await post(
      `/applications/${created.id}/documents/${current.documents[0]!.id}/fields`,
      {
        fields: [{ name: 'invented', value: 'x' }],
      },
    );
    expect(bad.statusCode).toBe(400);
  });

  it('keeps names and plates out of the driver message', async () => {
    const created = await submitted('Musa Bello');
    const res = await post(`/review/applications/${created.id}/draft-fix-message`);
    const { message } = res.json();
    expect(message).toContain('Hi Musa');
    expect(message).not.toMatch(/Adaeze|Okafor|KJA|app-/);
  });

  it('renews a link that is still in use', async () => {
    const created = await create();
    const res = await post(`/applications/${created.id}/renew-link`);
    expect(res.statusCode).toBe(200);
    expect(res.json().application.auditLog.at(-1).type).toBe('LINK_RENEWED');
  });
});

describe('persistence', () => {
  it('restores a saved snapshot, starts empty without one, and refuses a damaged one', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'orb-state-'));
    try {
      const storage = createObjectStorage({ STORAGE_MODE: 'file', DATA_DIR: directory });
      const record = { id: 'app-saved' } as Application;
      const writer = new SnapshotPersistence(storage, () => [record]);
      await expect(writer.load()).resolves.toEqual([]);
      await Promise.all([writer.save(), writer.save()]);
      await expect(new SnapshotPersistence(storage, () => []).load()).resolves.toEqual([record]);

      await storage.put('state/applications.json', Buffer.from('{oops'), 'application/json');
      await expect(writer.load()).rejects.toThrow();
      await expect(storage.put('../escape', Buffer.from('x'), 'text/plain')).rejects.toThrow();
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
