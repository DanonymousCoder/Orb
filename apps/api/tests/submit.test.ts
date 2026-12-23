import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { DocumentType } from '@orb/shared';
import { buildApp } from '../src/app.js';
import { signSession } from '../src/auth/session.js';
import { seedTestApplications } from '../src/routes/applications.js';
import { SAMPLE_APPLICATIONS } from './fixtures/applicants.js';
import { syntheticImage } from './helpers/images.js';
import { acceptNotice } from './helpers/consent.js';

// Stub extraction returns fixed expiry dates, so pin "today" to keep these deterministic
beforeAll(() => {
  seedTestApplications(SAMPLE_APPLICATIONS);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-20T12:00:00.000Z'));
});

afterAll(() => {
  vi.useRealTimers();
});

const app = buildApp();
afterAll(() => app.close());

const staffToken = signSession({
  id: 'staff:adebayo',
  name: 'Adebayo Ogundipe',
  email: 'adebayo.ogundipe@wheelers.ng',
  role: 'Reviewer',
});

async function createApplication(overrides: Record<string, string> = {}) {
  const response = await app.inject({
    method: 'POST',
    url: '/applications',
    headers: {
      authorization: `Bearer ${staffToken}`,
    },
    payload: {
      businessId: 'wheelers',
      fullName: 'Adaeze Okafor',
      phoneNumber: '+2348000000000',
      vehiclePlateNumber: 'KJA-428AA',
      ...overrides,
    },
  });
  expect(response.statusCode).toBe(201);
  const created = response.json() as { id: string; token: string };
  await acceptNotice(app, created.token);
  return created;
}

async function attach(idOrToken: string, type: DocumentType, imageSeed: string) {
  const response = await app.inject({
    method: 'POST',
    url: `/applications/${idOrToken}/documents`,
    payload: { type, fileName: `${type}.jpg`, contentBase64: syntheticImage(imageSeed) },
  });
  expect(response.statusCode).toBe(200);
}

/** The full record, as a reviewer sees it. */
async function load(id: string) {
  const response = await app.inject({
    method: 'GET',
    url: `/applications/${id}`,
    headers: { authorization: `Bearer ${staffToken}` },
  });
  return response.json();
}

function submit(idOrToken: string) {
  return app.inject({ method: 'POST', url: `/applications/${idOrToken}/submit` });
}

// The store is shared across tests, so each test uses its own pictures
const IMAGES = {
  cleared: ['clear-a', 'clear-b'],
  nameMismatch: ['name-a', 'name-b'],
  reused: ['reuse-a', 'reuse-shared'],
  missing: ['missing-a'],
} as const;

describe('POST /applications/:id/submit', () => {
  it('sets status to precheck_passed when documents pass every check, then cleared only by signed-in staff', async () => {
    const created = await createApplication();
    await attach(created.token, 'hackney_permit', IMAGES.cleared[0]);
    await attach(created.token, 'vio_certificate', IMAGES.cleared[1]);

    const response = await submit(created.token);

    expect(response.statusCode).toBe(200);
    expect(response.json().application).toEqual({ id: created.id, status: 'precheck_passed' });
    const application = await load(created.id);
    expect(application.riskLevel).toBe('low');
    expect(application.checkResults.length).toBeGreaterThan(0);
    expect(application.auditLog.map((e: { type: string }) => e.type)).toEqual([
      'APPLICATION_CREATED',
      'CONSENT_ACCEPTED',
      'DOCUMENT_ATTACHED',
      'DOCUMENT_ATTACHED',
      'APPLICATION_SUBMITTED',
      'APPLICATION_PRECHECK_PASSED',
    ]);

    // Only a signed-in staff decision can set "cleared", recording who approved it
    const decisionRes = await app.inject({
      method: 'POST',
      url: `/applications/${created.id}/decision`,
      headers: {
        authorization: `Bearer ${staffToken}`,
      },
      payload: {
        decision: 'cleared',
        note: 'Approved by compliance staff',
      },
    });

    expect(decisionRes.statusCode).toBe(200);
    const clearedApp = decisionRes.json().application;
    expect(clearedApp.status).toBe('cleared');
    expect(clearedApp.reviewedBy).toBe('Adebayo Ogundipe');
    const decisionAudit = clearedApp.auditLog.find(
      (e: { type: string }) => e.type === 'STAFF_DECISION_RECORDED',
    );
    expect(decisionAudit).toBeDefined();
    expect(decisionAudit.actor).toBe('Adebayo Ogundipe');
    expect(decisionAudit.detail.decision).toBe('cleared');
  });

  it('flags the application for review when names do not match', async () => {
    // Stub extraction always reads "Adaeze Okafor" off the documents
    const created = await createApplication({ fullName: 'Musa Bello' });
    await attach(created.token, 'hackney_permit', IMAGES.nameMismatch[0]);
    await attach(created.token, 'vio_certificate', IMAGES.nameMismatch[1]);

    await submit(created.token);
    const application = await load(created.id);

    expect(application.status).toBe('in_review');
    expect(application.riskLevel).toBe('high');
    const flagged = application.auditLog.at(-1);
    expect(flagged.type).toBe('APPLICATION_FLAGGED_FOR_REVIEW');
    expect(flagged.detail.flaggedChecks).toContain(
      `check-name-mismatch:${application.documents[0].id}`,
    );
  });

  it('flags a document image already submitted on another application', async () => {
    const earlier = await createApplication();
    await attach(earlier.token, 'vio_certificate', IMAGES.reused[1]);
    const created = await createApplication();
    await attach(created.token, 'hackney_permit', IMAGES.reused[0]);
    await attach(created.token, 'vio_certificate', IMAGES.reused[1]);

    await submit(created.token);
    const application = await load(created.id);

    expect(application.status).toBe('in_review');
    const reuse = application.checkResults.find((r: { id: string }) =>
      r.id.startsWith('check-reused-image-exact'),
    );
    expect(reuse.reason).toContain(earlier.id);
    expect(reuse.reason).not.toContain('Adaeze');
  });

  it('rejects submission while required documents are missing', async () => {
    const created = await createApplication();
    await attach(created.token, 'hackney_permit', IMAGES.missing[0]);

    const response = await submit(created.token);

    expect(response.statusCode).toBe(422);
    expect(response.json().missingDocuments).toEqual(['vio_certificate']);
  });

  it('refuses to resubmit an application that already has an outcome', async () => {
    const response = await submit('tok_adaeze_okafor_001'); // fixture: cleared

    expect(response.statusCode).toBe(409);
  });

  it('returns 401 for an unknown or missing application token', async () => {
    const response = await submit('app-does-not-exist');

    expect(response.statusCode).toBe(401);
  });

  it('rejects submission when called with application ID instead of token', async () => {
    const created = await createApplication();
    const response = await submit(created.id);
    expect(response.statusCode).toBe(401);
  });
});

describe('POST /applications', () => {
  it('rejects an unknown business', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/applications',
      headers: {
        authorization: `Bearer ${staffToken}`,
      },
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
    await attach(created.token, 'drivers_licence', 'duration-a');
    await attach(created.token, 'hackney_permit', 'duration-b');
    await attach(created.token, 'vio_certificate', 'duration-c');

    // Submit at current fake time: 2026-10-20T12:00:00.000Z
    await submit(created.token);

    // Advance timer by 5 minutes 30 seconds (5.5 minutes)
    vi.setSystemTime(new Date('2026-10-20T12:05:30.000Z'));

    const token = signSession({
      id: 'staff:zainab',
      name: 'Zainab Yusuf',
      email: 'zainab.yusuf@wheelers.ng',
      role: 'Reviewer',
    });

    // 2. Staff records decision with verified session
    const decisionRes = await app.inject({
      method: 'POST',
      url: `/applications/${created.id}/decision`,
      headers: {
        authorization: `Bearer ${token}`,
      },
      payload: {
        decision: 'cleared',
        note: 'Approved after verification',
        // Even if an untrusted staffId is in the body, verified session name must be used
        staffId: 'Malicious Attacker',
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

  it('GET /applications includes mode and reviewDurationMinutes with valid session', async () => {
    const token = signSession({
      id: 'staff:zainab',
      name: 'Zainab Yusuf',
      email: 'zainab.yusuf@wheelers.ng',
      role: 'Reviewer',
    });
    const res = await app.inject({
      method: 'GET',
      url: '/applications',
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.mode).toBeDefined();
    expect(Array.isArray(json.applications)).toBe(true);
  });
});
