import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import {
  PRIVACY_NOTICE_VERSION,
  privacyNotice,
  type Application,
  type StaffUser,
} from '@orb/shared';
import { loadBusinessConfig } from '@orb/config';
import { buildApp } from '../src/app.js';
import { resetRateLimits } from '../src/auth/rate-limit.js';
import { signSession } from '../src/auth/session.js';
import { seedTestApplications } from '../src/routes/applications.js';
import { syntheticImage } from './helpers/images.js';
import { acceptNotice } from './helpers/consent.js';
import { noticeFingerprint, noticeForBusiness } from '../src/consent/notice.js';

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

/** A new application whose applicant has not seen the notice yet. */
async function createWithoutConsent(): Promise<Application> {
  const res = await app.inject({
    method: 'POST',
    url: '/applications',
    headers: auth,
    payload: { businessId: 'wheelers', fullName: 'Ngozi Ade', phoneNumber: '+2348000000001' },
  });
  expect(res.statusCode).toBe(201);
  return res.json() as Application;
}

const load = async (id: string) =>
  (
    await app.inject({ method: 'GET', url: `/applications/${id}`, headers: auth })
  ).json() as Application;

const upload = (token: string) =>
  app.inject({
    method: 'POST',
    url: `/applications/${token}/documents`,
    payload: {
      type: 'hackney_permit',
      fileName: 'permit.jpg',
      contentBase64: syntheticImage('consent-gate'),
    },
  });

/** The fingerprint of the notice Wheelers applicants are shown now. */
const WHEELERS = noticeForBusiness('wheelers').fingerprint;

// No default fingerprint: every call says what it sends, so "missing" can be tested
const consent = (token: string, noticeVersion: unknown, noticeFingerprint: unknown) =>
  app.inject({
    method: 'POST',
    url: `/applications/${token}/consent`,
    payload: { noticeVersion, noticeFingerprint },
  });

/** A Wheelers draft whose applicant record is given, as saved before this request. */
function seedDraft(id: string, applicant: Partial<Application['applicant']>): string {
  const now = new Date().toISOString();
  const token = `tok_${id}`;
  seedTestApplications([
    {
      id,
      token,
      tokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      businessId: 'wheelers',
      applicant: {
        id: `usr-${id}`,
        fullName: 'Tunde Bakare',
        phoneNumber: '+2348000000002',
        ...applicant,
      },
      status: 'draft',
      riskLevel: 'low',
      documents: [],
      checkResults: [],
      auditLog: [],
      createdAt: now,
      updatedAt: now,
    },
  ]);
  return token;
}

describe('privacy notice', () => {
  it('blocks uploads, details and submission until the applicant accepts it', async () => {
    const created = await createWithoutConsent();

    const uploaded = await upload(created.token);
    expect(uploaded.statusCode).toBe(428);
    expect(uploaded.json().noticeVersion).toBe(PRIVACY_NOTICE_VERSION);

    const details = await app.inject({
      method: 'POST',
      url: `/applications/${created.token}/details`,
      payload: { phoneNumber: '+234811', consent: true },
    });
    expect(details.statusCode).toBe(428);

    const submitted = await app.inject({
      method: 'POST',
      url: `/applications/${created.token}/submit`,
      payload: {},
    });
    expect(submitted.statusCode).toBe(428);

    // Nothing the applicant sent was kept or read
    const after = await load(created.id);
    expect(after.documents).toHaveLength(0);
    expect(after.applicant.phoneNumber).toBe('+2348000000001');
    expect(after.applicant.consentedAt).toBeUndefined();
    expect(after.auditLog.map((e) => e.type)).toEqual(['APPLICATION_CREATED']);
  });

  it('records the acceptance with its time and notice version, once, in the audit log', async () => {
    const created = await createWithoutConsent();

    const validated = await app.inject({ method: 'GET', url: `/apply/validate/${created.token}` });
    // The applicant is shown the notice the API itself checks, named for their business
    const wheelers = loadBusinessConfig('wheelers');
    expect(validated.json().consent).toEqual({
      noticeVersion: PRIVACY_NOTICE_VERSION,
      noticeFingerprint: WHEELERS,
      accepted: false,
      updatedSinceAccepted: false,
      notice: privacyNotice(wheelers.displayName ?? wheelers.name),
    });

    const res = await consent(created.token, PRIVACY_NOTICE_VERSION, WHEELERS);
    expect(res.statusCode).toBe(200);
    // Accepting again is harmless and does not add a second record
    expect((await consent(created.token, PRIVACY_NOTICE_VERSION, WHEELERS)).statusCode).toBe(200);

    const after = await load(created.id);
    expect(after.applicant.consentNoticeVersion).toBe(PRIVACY_NOTICE_VERSION);
    expect(after.applicant.consentNoticeFingerprint).toBe(WHEELERS);
    expect(Date.parse(after.applicant.consentedAt!)).not.toBeNaN();
    const accepted = after.auditLog.filter((e) => e.type === 'CONSENT_ACCEPTED');
    expect(accepted).toEqual([
      {
        type: 'CONSENT_ACCEPTED',
        actor: 'applicant',
        timestamp: after.applicant.consentedAt,
        detail: { noticeVersion: PRIVACY_NOTICE_VERSION, noticeFingerprint: WHEELERS },
      },
    ]);

    const revalidated = await app.inject({
      method: 'GET',
      url: `/apply/validate/${created.token}`,
    });
    expect(revalidated.json().consent.accepted).toBe(true);
    expect((await upload(created.token)).statusCode).toBe(200);
  });

  it('refuses a notice version other than the one in force', async () => {
    const created = await createWithoutConsent();
    for (const version of ['2020-01-01.old', '', undefined, 42]) {
      const res = await consent(created.token, version, WHEELERS);
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
      expect(res.statusCode).not.toBe(200);
    }
    expect((await consent(created.token, '2020-01-01.old', WHEELERS)).statusCode).toBe(409);
    // The right label on different text is still a different notice
    const otherText = noticeFingerprint(privacyNotice('Someone Else'));
    expect((await consent(created.token, PRIVACY_NOTICE_VERSION, otherText)).statusCode).toBe(409);
    expect((await consent(created.token, PRIVACY_NOTICE_VERSION, undefined)).statusCode).toBe(400);
    const after = await load(created.id);
    expect(after.applicant.consentedAt).toBeUndefined();
    expect(after.auditLog.some((e) => e.type === 'CONSENT_ACCEPTED')).toBe(false);
  });

  it('asks again when the notice changes after the applicant accepted an older one', async () => {
    const now = new Date().toISOString();
    seedTestApplications([
      {
        id: 'app-old-notice',
        token: 'tok_old_notice',
        tokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        businessId: 'wheelers',
        applicant: {
          id: 'usr-old',
          fullName: 'Tunde Bakare',
          phoneNumber: '+2348000000002',
          consentedAt: now,
          consentNoticeVersion: '2026-01-01.superseded',
        },
        status: 'draft',
        riskLevel: 'low',
        documents: [],
        checkResults: [],
        auditLog: [],
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const validated = await app.inject({ method: 'GET', url: '/apply/validate/tok_old_notice' });
    expect(validated.json().consent.accepted).toBe(false);
    expect(validated.json().consent.updatedSinceAccepted).toBe(true);
    expect((await upload('tok_old_notice')).statusCode).toBe(428);

    await acceptNotice(app, 'tok_old_notice');
    const after = await load('app-old-notice');
    expect(after.applicant.consentNoticeVersion).toBe(PRIVACY_NOTICE_VERSION);
    expect(after.auditLog.filter((e) => e.type === 'CONSENT_ACCEPTED')).toHaveLength(1);
    expect((await upload('tok_old_notice')).statusCode).toBe(200);
    const revalidated = await app.inject({ method: 'GET', url: '/apply/validate/tok_old_notice' });
    expect(revalidated.json().consent.updatedSinceAccepted).toBe(false);
  });

  it('asks again when the business name in the notice changes, even under the same version', async () => {
    const token = seedDraft('app-renamed', {
      consentedAt: new Date().toISOString(),
      consentNoticeVersion: PRIVACY_NOTICE_VERSION,
      consentNoticeFingerprint: noticeFingerprint(privacyNotice('Wheelers Old Name')),
    });
    const res = await app.inject({ method: 'GET', url: `/apply/validate/${token}` });
    expect(res.json().consent).toMatchObject({ accepted: false, updatedSinceAccepted: true });
    expect((await upload(token)).statusCode).toBe(428);
  });

  it('cannot have its wording changed without a new version', () => {
    // One entry per version ever shown. If this fails you changed the notice text:
    // bump PRIVACY_NOTICE_VERSION and pin the new fingerprint here. Never edit a pinned one.
    const pinned: Record<string, string> = {
      '2026-12-22.draft-1':
        'sha256:9a5cd3bb91ff76a94e26c4275190994891d5d4511addb22922c42b399927fc22',
    };
    expect(noticeFingerprint(privacyNotice('<partner>'))).toBe(pinned[PRIVACY_NOTICE_VERSION]);
  });

  it('tells applicants who ticked the old details-screen checkbox why they are asked again', async () => {
    const now = new Date().toISOString();
    seedTestApplications([
      {
        id: 'app-legacy-consent',
        token: 'tok_legacy_consent',
        tokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        businessId: 'wheelers',
        // Recorded by the old details screen: a time but no notice version
        applicant: {
          id: 'usr-legacy',
          fullName: 'Bola Ige',
          phoneNumber: '+2348000000004',
          consentedAt: now,
        },
        status: 'draft',
        riskLevel: 'low',
        documents: [],
        checkResults: [],
        auditLog: [],
        createdAt: now,
        updatedAt: now,
      },
    ]);
    const res = await app.inject({ method: 'GET', url: '/apply/validate/tok_legacy_consent' });
    expect(res.json().consent).toMatchObject({ accepted: false, updatedSinceAccepted: true });
    expect((await upload('tok_legacy_consent')).statusCode).toBe(428);
  });

  it('has its own rate limit, with a message about the notice rather than uploads', async () => {
    const previous = process.env.RATE_LIMIT_CONSENT_MAX;
    process.env.RATE_LIMIT_CONSENT_MAX = '2';
    try {
      const created = await createWithoutConsent();
      expect((await consent(created.token, PRIVACY_NOTICE_VERSION, WHEELERS)).statusCode).toBe(200);
      expect((await consent(created.token, PRIVACY_NOTICE_VERSION, WHEELERS)).statusCode).toBe(200);
      const limited = await consent(created.token, PRIVACY_NOTICE_VERSION, WHEELERS);
      expect(limited.statusCode).toBe(429);
      expect(limited.json().message).toContain('privacy notice');
      // Accepting the notice used none of the upload allowance
      expect((await upload(created.token)).statusCode).toBe(200);
    } finally {
      if (previous === undefined) delete process.env.RATE_LIMIT_CONSENT_MAX;
      else process.env.RATE_LIMIT_CONSENT_MAX = previous;
    }
  });

  it('refuses to name a controller it cannot load, rather than guess one', async () => {
    const now = new Date().toISOString();
    seedTestApplications([
      {
        id: 'app-unknown-business',
        token: 'tok_unknown_business',
        tokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        businessId: 'no-such-business',
        applicant: { id: 'usr-unknown', fullName: 'Ada Obi', phoneNumber: '+2348000000003' },
        status: 'draft',
        riskLevel: 'low',
        documents: [],
        checkResults: [],
        auditLog: [],
        createdAt: now,
        updatedAt: now,
      },
    ]);
    const res = await app.inject({ method: 'GET', url: '/apply/validate/tok_unknown_business' });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain('no-such-business decides');
  });

  it('names the controller and states the provisional retention periods', () => {
    const notice = privacyNotice('Wheelers');
    const text = [notice.summary, ...notice.sections.map((s) => s.body), notice.acceptLabel].join(
      ' ',
    );
    expect(notice.version).toBe(PRIVACY_NOTICE_VERSION);
    expect(text).toContain('Wheelers decides how your information is used');
    expect(text).toContain('90 days');
    expect(text).toContain('7 years');
    expect(text).toContain('Nigeria Data Protection Commission');
  });
});
