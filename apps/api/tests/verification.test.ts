import { describe, it, expect } from 'vitest';
import type { Application, Document, DocumentType, ExtractedField } from '@orb/shared';
import { loadBusinessConfig, type BusinessConfig } from '@orb/config';
import type { KycProvider, KycRecord } from '../src/providers/kyc.interface.js';
import { StubKycProvider } from '../src/providers/kyc.stub.js';
import {
  decideOutcome,
  findMissingDocuments,
  runVerification,
} from '../src/orchestration/index.js';

const REFERENCE_DATE = new Date('2026-10-20T12:00:00.000Z');

function field(name: string, value: string): ExtractedField {
  return { name, value, confidence: 0.95 };
}

function doc(
  id: string,
  type: DocumentType,
  fields: ExtractedField[],
  perceptualHash?: string,
): Document {
  return {
    id,
    type,
    fileName: `${id}.jpg`,
    mimeType: 'image/jpeg',
    storagePath: `documents/test/${id}.jpg`,
    perceptualHash,
    uploadedAt: '2026-10-20T09:00:00.000Z',
    extractedFields: fields,
  };
}

function licence(overrides: Partial<Record<string, string>> = {}, id = 'doc-lic') {
  return doc(
    id,
    'drivers_licence',
    [
      field('full_name', overrides.full_name ?? 'Adaeze Okafor'),
      field('licence_number', overrides.licence_number ?? 'AAA1234567890'),
      field('expiry_date', overrides.expiry_date ?? '2028-01-09'),
    ],
    'aaaaaaaaaaaaaaaa',
  );
}

function papers(overrides: Partial<Record<string, string>> = {}) {
  return doc(
    'doc-veh',
    'vehicle_papers',
    [
      field('registered_owner', overrides.registered_owner ?? 'Adaeze Okafor'),
      field('plate_number', overrides.plate_number ?? 'KJA-428AA'),
      field('expiry_date', overrides.expiry_date ?? '2027-06-30'),
    ],
    'bbbbbbbbbbbbbbbb',
  );
}

function insurance(overrides: Partial<Record<string, string>> = {}) {
  return doc(
    'doc-ins',
    'receipt',
    [
      field('policy_number', 'POL-WHL-2026-9921'),
      field('insurance_provider', 'Leadway Assurance Co.'),
      field('plate_number', overrides.plate_number ?? 'KJA-428AA'),
      field('expiry_date', overrides.expiry_date ?? '2027-06-30'),
    ],
    'cccccccccccccccc',
  );
}

function application(documents: Document[], overrides: Partial<Application> = {}): Application {
  return {
    id: 'app-test',
    token: 'tok_test',
    businessId: 'wheelers',
    applicant: {
      id: 'usr-test',
      fullName: 'Adaeze Okafor',
      phoneNumber: '+2348000000000',
      vehiclePlateNumber: 'KJA-428AA',
    },
    status: 'submitted',
    riskLevel: 'low',
    documents,
    checkResults: [],
    auditLog: [],
    createdAt: '2026-10-20T09:00:00.000Z',
    updatedAt: '2026-10-20T09:00:00.000Z',
    ...overrides,
  };
}

const wheelers = loadBusinessConfig('wheelers');
const bux = loadBusinessConfig('bux');

function ctx(overrides: { config?: BusinessConfig; kycProvider?: KycProvider } = {}) {
  return {
    config: overrides.config ?? wheelers,
    kycProvider: overrides.kycProvider ?? new StubKycProvider(),
    priorHashes: [],
    referenceDate: REFERENCE_DATE,
  };
}

function providerReturning(record: Partial<KycRecord> | Error): KycProvider {
  const respond = async (id: string): Promise<KycRecord> => {
    if (record instanceof Error) throw record;
    return { matched: true, status: 'active', idNumber: id, ...record };
  };
  return {
    name: 'FakeKyc',
    mode: 'stub',
    verifyLicence: respond,
    lookupPlate: respond,
    lookupVin: respond,
  };
}

describe('findMissingDocuments', () => {
  it('lists required document types that have not been uploaded', () => {
    const missing = findMissingDocuments(application([licence()]), wheelers);
    expect(missing.map((d) => d.type)).toEqual(['hackney_permit', 'vio_certificate']);
  });

  it('returns nothing once every required document is present', () => {
    expect(findMissingDocuments(application([licence(), papers()]), bux)).toEqual([]);
  });
});

describe('decideOutcome', () => {
  const base = { id: 'x', label: 'x', reason: 'x', source: 'rule' as const };

  it('clears only when every check passes', () => {
    expect(decideOutcome([{ ...base, status: 'pass' }])).toEqual({
      status: 'cleared',
      riskLevel: 'low',
    });
  });

  it('routes warnings to review as medium risk', () => {
    expect(
      decideOutcome([
        { ...base, status: 'pass' },
        { ...base, status: 'warning' },
      ]),
    ).toEqual({ status: 'in_review', riskLevel: 'medium' });
  });

  it('routes any failure to review as high risk', () => {
    expect(
      decideOutcome([
        { ...base, status: 'warning' },
        { ...base, status: 'fail' },
      ]),
    ).toEqual({ status: 'in_review', riskLevel: 'high' });
  });
});

describe('runVerification', () => {
  it('clears a consistent wheelers application', async () => {
    const outcome = await runVerification(application([licence(), papers(), insurance()]), ctx());

    expect(outcome.checkResults.filter((r) => r.status !== 'pass')).toEqual([]);
    expect(outcome.status).toBe('cleared');
    expect(outcome.riskLevel).toBe('low');
  });

  it('runs each configured check against the right documents', async () => {
    const outcome = await runVerification(application([licence(), papers(), insurance()]), ctx());
    const ids = outcome.checkResults.map((r) => r.id);

    expect(ids.filter((id) => id.startsWith('check-expiry'))).toHaveLength(3);
    // Insurance has no name field configured
    expect(ids.filter((id) => id.startsWith('check-name'))).toEqual([
      'check-name-exact-pass:doc-lic',
      'check-name-exact-pass:doc-veh',
    ]);
    // Licence has no plate field configured
    expect(ids.filter((id) => id.startsWith('check-plate'))).toEqual([
      'check-plate-match-pass:doc-veh',
      'check-plate-match-pass:doc-ins',
    ]);
    expect(ids.filter((id) => id.startsWith('check-insurance'))).toEqual([
      'check-insurance-pass:doc-ins',
    ]);
    expect(ids.filter((id) => id.startsWith('check-provider'))).toHaveLength(2);
    expect(ids.filter((id) => id.startsWith('check-reused-image'))).toHaveLength(3);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('flags a document expiring inside the business warning window', async () => {
    // 10 days out: inside bux's 14-day window
    const outcome = await runVerification(
      application([licence({ expiry_date: '2026-10-30' }), papers()], { businessId: 'bux' }),
      ctx({ config: bux }),
    );

    const expiry = outcome.checkResults.find((r) => r.id === 'check-expiry-warning:doc-lic');
    expect(expiry?.status).toBe('warning');
    expect(outcome.status).toBe('in_review');
    expect(outcome.riskLevel).toBe('medium');
  });

  it('fails an expired document', async () => {
    const outcome = await runVerification(
      application([licence(), papers({ expiry_date: '2026-09-01' }), insurance()]),
      ctx(),
    );

    expect(outcome.checkResults.map((r) => r.id)).toContain('check-expiry-expired:doc-veh');
    expect(outcome.riskLevel).toBe('high');
  });

  it('fails when the vehicle owner name does not match the applicant', async () => {
    const outcome = await runVerification(
      application([licence(), papers({ registered_owner: 'Olufemi Adeleke' }), insurance()]),
      ctx(),
    );

    const name = outcome.checkResults.find((r) => r.id === 'check-name-mismatch:doc-veh');
    expect(name?.status).toBe('fail');
    expect(outcome.status).toBe('in_review');
  });

  it('fails an insurance document that has no policy number', async () => {
    const outcome = await runVerification(
      application([
        licence(),
        papers(),
        doc(
          'doc-ins',
          'receipt',
          [
            field('plate_number', 'KJA-428AA'),
            field('expiry_date', '2027-06-30'),
            field('insurance_provider', 'Leadway Assurance Co.'),
          ],
          'dddddddddddddddd',
        ),
      ]),
      ctx(),
    );

    expect(outcome.checkResults.map((r) => r.id)).toContain(
      'check-insurance-missing-policy:doc-ins',
    );
    expect(outcome.riskLevel).toBe('high');
  });

  it('does not run the insurance check when the business disables it', async () => {
    const outcome = await runVerification(
      application([licence(), papers()], { businessId: 'bux' }),
      ctx({ config: bux }),
    );

    expect(outcome.checkResults.some((r) => r.id.startsWith('check-insurance'))).toBe(false);
  });

  it('fails when the insurance plate does not match the declared plate', async () => {
    const outcome = await runVerification(
      application([licence(), papers(), insurance({ plate_number: 'ABJ-310LK' })]),
      ctx(),
    );

    expect(outcome.checkResults.map((r) => r.id)).toContain('check-plate-mismatch:doc-ins');
    expect(outcome.riskLevel).toBe('high');
  });

  it('compares plates across documents when no plate was declared', async () => {
    const app = application([licence(), papers(), insurance({ plate_number: 'ABJ-310LK' })]);
    app.applicant.vehiclePlateNumber = undefined;

    const outcome = await runVerification(app, ctx());
    const plateIds = outcome.checkResults
      .map((r) => r.id)
      .filter((id) => id.startsWith('check-plate'));

    expect(plateIds).toEqual(['check-plate-mismatch:doc-ins']);
  });

  it('fails a document whose image was seen on another application', async () => {
    const outcome = await runVerification(application([licence(), papers(), insurance()]), {
      ...ctx(),
      priorHashes: [{ hash: 'cccccccccccccccc', applicationId: 'app-other' }],
    });

    const reuse = outcome.checkResults.find((r) => r.id === 'check-reused-image-exact:doc-ins');
    expect(reuse?.status).toBe('fail');
    expect(outcome.riskLevel).toBe('high');
  });

  it('fails when the registry reports the licence suspended', async () => {
    const outcome = await runVerification(
      application([licence(), papers(), insurance()]),
      ctx({ kycProvider: providerReturning({ status: 'suspended' }) }),
    );

    expect(outcome.checkResults.map((r) => r.id)).toContain('check-provider-suspended:doc-lic');
  });

  it('sends the application to review when the registry is unreachable', async () => {
    const outcome = await runVerification(
      application([licence(), papers(), insurance()]),
      ctx({ kycProvider: providerReturning(new Error('timeout')) }),
    );

    const unavailable = outcome.checkResults.filter((r) =>
      r.id.startsWith('check-provider-unavailable'),
    );
    expect(unavailable).toHaveLength(2);
    expect(unavailable.every((r) => r.status === 'warning')).toBe(true);
    expect(outcome.status).toBe('in_review');
  });

  it('skips checks the business config disables', async () => {
    const config: BusinessConfig = {
      ...wheelers,
      rules: { ...wheelers.rules, checkExpiry: false, detectReusedImage: false },
    };
    const outcome = await runVerification(
      application([licence({ expiry_date: '2020-01-01' }), papers(), insurance()]),
      ctx({ config }),
    );
    const ids = outcome.checkResults.map((r) => r.id);

    expect(ids.some((id) => id.startsWith('check-expiry'))).toBe(false);
    expect(ids.some((id) => id.startsWith('check-reused-image'))).toBe(false);
    expect(outcome.status).toBe('cleared');
  });

  it('evaluates the latest upload when a document type was re-uploaded', async () => {
    const outcome = await runVerification(
      application([
        licence({ expiry_date: '2026-09-01' }, 'doc-lic-old'),
        licence({}, 'doc-lic-new'),
        papers(),
        insurance(),
      ]),
      ctx(),
    );
    const ids = outcome.checkResults.map((r) => r.id);

    expect(ids.some((id) => id.endsWith(':doc-lic-old'))).toBe(false);
    expect(ids).toContain('check-expiry-pass:doc-lic-new');
    expect(outcome.status).toBe('cleared');
  });
});
