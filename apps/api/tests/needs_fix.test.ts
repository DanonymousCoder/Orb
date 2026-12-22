import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { DocumentType } from '@orb/shared';
import { buildApp } from '../src/app.js';
import { signSession } from '../src/auth/session.js';
import { resetRateLimits } from '../src/auth/rate-limit.js';
import { seedTestApplications } from '../src/routes/applications.js';
import { SAMPLE_APPLICATIONS } from './fixtures/applicants.js';
import { syntheticImage } from './helpers/images.js';
import { acceptNotice } from './helpers/consent.js';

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
  const created = response.json() as { id: string; token: string };
  await acceptNotice(app, created.token);
  return created;
}

async function load(id: string) {
  const response = await app.inject({
    method: 'GET',
    url: `/applications/${id}`,
    headers: { authorization: `Bearer ${staffToken}` },
  });
  return response.json();
}

async function attach(idOrToken: string, type: DocumentType, imageSeed: string) {
  const response = await app.inject({
    method: 'POST',
    url: `/applications/${idOrToken}/documents`,
    payload: { type, fileName: `${type}.jpg`, contentBase64: syntheticImage(imageSeed) },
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

  it('completes full loop: reviewer requests fix, driver reopens link, replaces document, resubmits to precheck_passed, and staff approves to cleared', async () => {
    // 1. Staff creates draft application invite
    const created = await createApplication();
    expect(created.token).toMatch(/^tok_/);

    // 2. Driver uploads documents, but VIO certificate is an exact duplicate of an existing application's document
    await attach(created.token, 'hackney_permit', 'fix-hackney');
    const other = await createApplication();
    await attach(other.token, 'vio_certificate', 'copied-vio');
    await attach(created.token, 'vio_certificate', 'copied-vio');

    // 3. Driver submits application -> fails automated clearance and enters review queue
    const submit1Res = await submit(created.token);
    expect(submit1Res.statusCode).toBe(200);
    const appAfterSubmit1 = await load(created.id);
    expect(appAfterSubmit1.status).toBe('in_review');
    expect(appAfterSubmit1.riskLevel).toBe('high');

    // 4. Staff reviewer inspects application and records 'needs_fix' decision with feedback note
    const openRes = await app.inject({
      method: 'POST',
      url: `/applications/${created.id}/review-opened`,
      headers: { authorization: `Bearer ${staffToken}` },
    });
    expect(openRes.statusCode).toBe(200);

    const fixNote = 'VIO certificate image is a duplicate of another account. Please upload your original VIO certificate.';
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
    expect(validateData.documents.length).toBe(2);

    // 6. Driver replaces the problematic VIO certificate with a fresh, valid certificate image
    await attach(created.token, 'vio_certificate', 'original-vio');
    expect((await load(created.id)).documents.length).toBe(3);

    // 7. Driver resubmits the application
    const submit2Res = await submit(created.token);
    expect(submit2Res.statusCode).toBe(200);
    const precheckApp = await load(created.id);

    // The replacement document wins over the old one and the application is now precheck_passed!
    expect(precheckApp.status).toBe('precheck_passed');
    expect(precheckApp.riskLevel).toBe('low');

    // Verify complete audit trail before final staff decision
    const auditTypes = precheckApp.auditLog.map((e: { type: string }) => e.type);
    expect(auditTypes).toContain('APPLICATION_CREATED');
    expect(auditTypes).toContain('DOCUMENT_ATTACHED');
    expect(auditTypes).toContain('APPLICATION_SUBMITTED');
    expect(auditTypes).toContain('APPLICATION_FLAGGED_FOR_REVIEW');
    expect(auditTypes).toContain('REVIEW_OPENED');
    expect(auditTypes).toContain('STAFF_DECISION_RECORDED');
    expect(auditTypes).toContain('APPLICATION_PRECHECK_PASSED');

    const decisionEvent = precheckApp.auditLog.find((e: { type: string }) => e.type === 'STAFF_DECISION_RECORDED');
    expect(decisionEvent.actor).toBe('Adebayo Ogundipe');
    expect(decisionEvent.detail.decision).toBe('needs_fix');
    expect(decisionEvent.detail.note).toBe(fixNote);

    // 8. Only a signed-in staff decision can set "cleared", and the audit log records who approved it
    const approveRes = await app.inject({
      method: 'POST',
      url: `/applications/${created.id}/decision`,
      headers: { authorization: `Bearer ${staffToken}` },
      payload: {
        decision: 'cleared',
        note: 'Replacement verified and approved',
      },
    });
    expect(approveRes.statusCode).toBe(200);
    const finalApp = approveRes.json().application;
    expect(finalApp.status).toBe('cleared');
    expect(finalApp.reviewedBy).toBe('Adebayo Ogundipe');

    const finalDecisionEvent = [...finalApp.auditLog].reverse().find((e: { type: string }) => e.type === 'STAFF_DECISION_RECORDED');
    expect(finalDecisionEvent.actor).toBe('Adebayo Ogundipe');
    expect(finalDecisionEvent.detail.decision).toBe('cleared');
  });
});
