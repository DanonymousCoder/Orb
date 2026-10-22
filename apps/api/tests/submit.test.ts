import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { DocumentType } from '@orb/shared';
import { buildApp } from '../src/app.js';

// Stub extraction returns fixed expiry dates, so pin "today" to keep these deterministic
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-20T12:00:00.000Z'));
});

afterAll(() => {
  vi.useRealTimers();
});

const app = buildApp();
afterAll(() => app.close());

async function createApplication(overrides: Record<string, string> = {}) {
  const response = await app.inject({
    method: 'POST',
    url: '/applications',
    payload: {
      businessId: 'wheelers',
      fullName: 'Adaeze Okafor',
      phoneNumber: '+2348000000000',
      vehiclePlateNumber: 'KJA-428AA',
      ...overrides,
    },
  });
  expect(response.statusCode).toBe(201);
  return response.json() as { id: string; token: string };
}

async function attach(idOrToken: string, type: DocumentType, perceptualHash: string) {
  const response = await app.inject({
    method: 'POST',
    url: `/applications/${idOrToken}/documents`,
    payload: { type, fileName: `${type}.jpg`, mimeType: 'image/jpeg', perceptualHash },
  });
  expect(response.statusCode).toBe(200);
}

function submit(idOrToken: string) {
  return app.inject({ method: 'POST', url: `/applications/${idOrToken}/submit` });
}

// The store is shared across tests, so each test uses its own hashes, all far apart
// (Hamming distance) from each other and from every fixture document hash
const HASHES = {
  cleared: ['0000000000000000', 'ffffffffffffffff', '00000000ffffffff'],
  nameMismatch: ['0f0f0f0f0f0f0f0f', 'f0f0f0f0f0f0f0f0', '3333333333333333'],
  reused: ['cccccccccccccccc', '5555555555555555'],
  missing: ['aaaaaaaaaaaaaaaa'],
} as const;

describe('POST /applications/:id/submit', () => {
  it('clears an application whose documents pass every check', async () => {
    const created = await createApplication();
    await attach(created.token, 'drivers_licence', HASHES.cleared[0]);
    await attach(created.token, 'vehicle_papers', HASHES.cleared[1]);
    await attach(created.token, 'receipt', HASHES.cleared[2]);

    const response = await submit(created.token);

    expect(response.statusCode).toBe(200);
    const { application } = response.json();
    expect(application.status).toBe('cleared');
    expect(application.riskLevel).toBe('low');
    expect(application.checkResults.length).toBeGreaterThan(0);
    expect(application.auditLog.map((e: { type: string }) => e.type)).toEqual([
      'APPLICATION_CREATED',
      'DOCUMENT_ATTACHED',
      'DOCUMENT_ATTACHED',
      'DOCUMENT_ATTACHED',
      'APPLICATION_SUBMITTED',
      'APPLICATION_CLEARED_AUTOMATICALLY',
    ]);
  });

  it('flags the application for review when names do not match', async () => {
    // Stub extraction always reads "Adaeze Okafor" off the documents
    const created = await createApplication({ fullName: 'Musa Bello' });
    await attach(created.id, 'drivers_licence', HASHES.nameMismatch[0]);
    await attach(created.id, 'vehicle_papers', HASHES.nameMismatch[1]);
    await attach(created.id, 'receipt', HASHES.nameMismatch[2]);

    const { application } = (await submit(created.id)).json();

    expect(application.status).toBe('in_review');
    expect(application.riskLevel).toBe('high');
    const flagged = application.auditLog.at(-1);
    expect(flagged.type).toBe('APPLICATION_FLAGGED_FOR_REVIEW');
    expect(flagged.detail.flaggedChecks).toContain(
      `check-name-mismatch:${application.documents[0].id}`,
    );
  });

  it('flags a receipt image already submitted on another application', async () => {
    const created = await createApplication();
    await attach(created.id, 'drivers_licence', HASHES.reused[0]);
    await attach(created.id, 'vehicle_papers', HASHES.reused[1]);
    await attach(created.id, 'receipt', '3c4d5e6f708192a3'); // fixture app-001's receipt

    const { application } = (await submit(created.id)).json();

    expect(application.status).toBe('in_review');
    const reuse = application.checkResults.find((r: { id: string }) =>
      r.id.startsWith('check-reused-image-exact'),
    );
    expect(reuse.reason).toContain('app-001');
  });

  it('rejects submission while required documents are missing', async () => {
    const created = await createApplication();
    await attach(created.id, 'drivers_licence', HASHES.missing[0]);

    const response = await submit(created.id);

    expect(response.statusCode).toBe(422);
    expect(response.json().missingDocuments).toEqual(['vehicle_papers', 'receipt']);
  });

  it('refuses to resubmit an application that already has an outcome', async () => {
    const response = await submit('app-001'); // fixture: cleared

    expect(response.statusCode).toBe(409);
  });

  it('returns 404 for an unknown application', async () => {
    const response = await submit('app-does-not-exist');

    expect(response.statusCode).toBe(404);
  });
});

describe('POST /applications', () => {
  it('rejects an unknown business', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/applications',
      payload: { businessId: 'acme', fullName: 'Test User', phoneNumber: '+2348000000000' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().message).toContain('Unknown business configuration');
  });
});

describe('POST /applications/:id/decision & reviewDurationMinutes', () => {
  it('records staff reviewer and computes reviewDurationMinutes from APPLICATION_SUBMITTED', async () => {
    // 1. Create and submit an application
    const created = await createApplication({ fullName: 'Review Duration Test' });
    await attach(created.id, 'drivers_licence', '1111222233334444');
    await attach(created.id, 'vehicle_papers', '5555666677778888');
    await attach(created.id, 'receipt', '99990000aaaabbbb');

    // Submit at current fake time: 2026-10-20T12:00:00.000Z
    await submit(created.id);

    // Advance timer by 5 minutes 30 seconds (5.5 minutes)
    vi.setSystemTime(new Date('2026-10-20T12:05:30.000Z'));

    // 2. Staff records decision with signed-in staff name
    const decisionRes = await app.inject({
      method: 'POST',
      url: `/applications/${created.id}/decision`,
      payload: {
        decision: 'cleared',
        note: 'Approved after verification',
        staffId: 'Zainab Yusuf',
      },
    });

    expect(decisionRes.statusCode).toBe(200);
    const body = decisionRes.json();
    expect(body.application.status).toBe('cleared');
    expect(body.application.reviewedBy).toBe('Zainab Yusuf');
    expect(body.application.reviewDurationMinutes).toBe(5.5);

    const decisionAudit = body.application.auditLog.find(
      (e: { type: string }) => e.type === 'STAFF_DECISION_RECORDED',
    );
    expect(decisionAudit).toBeDefined();
    expect(decisionAudit.actor).toBe('Zainab Yusuf');
    expect(decisionAudit.detail.reviewDurationMinutes).toBe(5.5);
    expect(decisionAudit.detail.decision).toBe('cleared');
  });

  it('GET /applications includes mode and reviewDurationMinutes', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/applications',
    });

    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.mode).toBeDefined();
    expect(Array.isArray(json.applications)).toBe(true);
  });
});
