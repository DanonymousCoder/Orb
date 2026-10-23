import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { DocumentType } from '@orb/shared';
import { buildApp } from '../src/app.js';
import { signSession } from '../src/auth/session.js';
import { resetRateLimits } from '../src/auth/rate-limit.js';
import { seedTestApplications } from '../src/routes/applications.js';
import { SAMPLE_APPLICATIONS } from './fixtures/applicants.js';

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
  role: 'Senior Reviewer',
});

async function createApplication() {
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
  return response.json();
}

function submit(idOrToken: string) {
  return app.inject({ method: 'POST', url: `/applications/${idOrToken}/submit` });
}

describe('Needs Fix Remediation Loop', () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it('completes full loop: reviewer requests fix, driver reopens link, replaces document, and resubmits to cleared', async () => {
    // 1. Staff creates draft application invite
    const created = await createApplication();
    expect(created.token).toMatch(/^tok_/);

    // 2. Driver uploads documents, but receipt is an exact duplicate of an existing application's receipt
    await attach(created.token, 'drivers_licence', '1234123412341234');
    await attach(created.token, 'hackney_permit', '5678567856785678');
    await attach(created.token, 'vio_certificate', '9012901290129012');
    // '3c4d5e6f708192a3' is fixture app-001's receipt
    await attach(created.token, 'receipt', '3c4d5e6f708192a3');

    // 3. Driver submits application -> fails automated clearance and enters review queue
    const submit1Res = await submit(created.token);
    expect(submit1Res.statusCode).toBe(200);
    const appAfterSubmit1 = submit1Res.json().application;
    expect(appAfterSubmit1.status).toBe('in_review');
    expect(appAfterSubmit1.riskLevel).toBe('high');

    // 4. Staff reviewer inspects application and records 'needs_fix' decision with feedback note
    const openRes = await app.inject({
      method: 'POST',
      url: `/applications/${created.id}/review-opened`,
      headers: { authorization: `Bearer ${staffToken}` },
    });
    expect(openRes.statusCode).toBe(200);

    const fixNote = 'Receipt image is a duplicate of another account. Please upload your original vehicle receipt.';
    const decisionRes = await app.inject({
      method: 'POST',
      url: `/applications/${created.id}/decision`,
      headers: { authorization: `Bearer ${staffToken}` },
      payload: {
        decision: 'needs_fix',
        note: fixNote,
      },
    });
    expect(decisionRes.statusCode).toBe(200);
    const appAfterDecision = decisionRes.json().application;
    expect(appAfterDecision.status).toBe('needs_fix');
    expect(appAfterDecision.decisionNote).toBe(fixNote);
    expect(appAfterDecision.reviewedBy).toBe('Adebayo Ogundipe');

    // 5. Driver reopens the application onboarding link
    // Must return 200 (not 409 Conflict) and display status 'needs_fix', the reviewer note, and documents
    const validateRes = await app.inject({
      method: 'GET',
      url: `/apply/validate/${created.token}`,
    });
    expect(validateRes.statusCode).toBe(200);
    const validateData = validateRes.json();
    expect(validateData.valid).toBe(true);
    expect(validateData.status).toBe('needs_fix');
    expect(validateData.decisionNote).toBe(fixNote);
    expect(validateData.documents.length).toBe(4);

    // 6. Driver replaces the problematic receipt with a fresh, valid receipt image
    const replacementReceiptHash = '9999888877776666';
    const attachReplaceRes = await attach(created.token, 'receipt', replacementReceiptHash);
    expect(attachReplaceRes.application.documents.length).toBe(5);

    // 7. Driver resubmits the application
    const submit2Res = await submit(created.token);
    expect(submit2Res.statusCode).toBe(200);
    const finalApp = submit2Res.json().application;

    // The replacement document wins over the old one and the application is now cleared!
    expect(finalApp.status).toBe('cleared');
    expect(finalApp.riskLevel).toBe('low');

    // Verify complete audit trail
    const auditTypes = finalApp.auditLog.map((e: { type: string }) => e.type);
    expect(auditTypes).toContain('APPLICATION_CREATED');
    expect(auditTypes).toContain('DOCUMENT_ATTACHED');
    expect(auditTypes).toContain('APPLICATION_SUBMITTED');
    expect(auditTypes).toContain('APPLICATION_FLAGGED_FOR_REVIEW');
    expect(auditTypes).toContain('REVIEW_OPENED');
    expect(auditTypes).toContain('STAFF_DECISION_RECORDED');
    expect(auditTypes).toContain('APPLICATION_CLEARED_AUTOMATICALLY');

    const decisionEvent = finalApp.auditLog.find((e: { type: string }) => e.type === 'STAFF_DECISION_RECORDED');
    expect(decisionEvent.actor).toBe('Adebayo Ogundipe');
    expect(decisionEvent.detail.decision).toBe('needs_fix');
    expect(decisionEvent.detail.note).toBe(fixNote);
  });
});
