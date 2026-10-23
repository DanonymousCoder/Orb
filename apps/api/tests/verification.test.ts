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

function field(name: string, value: string, confidence: number = 0.95): ExtractedField {
  return { name, value, confidence };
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

function _insurance(overrides: Partial<Record<string, string>> = {}) {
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

function hackney(overrides: Partial<Record<string, string>> = {}, id = 'doc-hkn') {
  return doc(
    id,
    'hackney_permit',
    [
      field('permit_number', overrides.permit_number ?? 'HKN-LAG-2026-88'),
      field('plate_number', overrides.plate_number ?? 'KJA-428AA'),
      field('issued_to', overrides.issued_to ?? 'Adaeze Okafor'),
      field('expiry_date', overrides.expiry_date ?? '2027-11-01'),
    ],
    '1111111111111111',
  );
}

function vio(overrides: Partial<Record<string, string>> = {}, id = 'doc-vio') {
  return doc(
    id,
    'vio_certificate',
    [
      field('permit_number', overrides.permit_number ?? 'VIO-LAG-2026-99'),
      field('plate_number', overrides.plate_number ?? 'KJA-428AA'),
      field('issued_to', overrides.issued_to ?? 'Adaeze Okafor'),
      field('expiry_date', overrides.expiry_date ?? '2027-11-01'),
    ],
    '2222222222222222',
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

  it('marks as precheck_passed only when every check passes', () => {
    expect(decideOutcome([{ ...base, status: 'pass' }])).toEqual({
      status: 'precheck_passed',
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
  it('marks a consistent wheelers application as precheck_passed', async () => {
    const outcome = await runVerification(application([hackney(), vio()]), ctx());

    expect(outcome.checkResults.filter((r) => r.status !== 'pass')).toEqual([]);
    expect(outcome.status).toBe('precheck_passed');
    expect(outcome.riskLevel).toBe('low');
  });

  it('runs each configured check against the right documents', async () => {
    const outcome = await runVerification(application([hackney(), vio()]), ctx());
    const ids = outcome.checkResults.map((r) => r.id);

    expect(ids.filter((id) => id.startsWith('check-expiry'))).toHaveLength(2);
    expect(ids.filter((id) => id.startsWith('check-plate'))).toEqual([
      'check-plate-match-pass:doc-hkn',
      'check-plate-match-pass:doc-vio',
    ]);
    expect(ids.filter((id) => id.startsWith('check-provider'))).toHaveLength(0);
    expect(ids.filter((id) => id.startsWith('check-reused-image'))).toHaveLength(2);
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
      application([hackney(), vio({ expiry_date: '2026-09-01' })]),
      ctx(),
    );

    expect(outcome.checkResults.map((r) => r.id)).toContain('check-expiry-expired:doc-vio');
    expect(outcome.riskLevel).toBe('high');
  });

  it('fails when the vehicle owner name does not match the applicant', async () => {
    const outcome = await runVerification(
      application([hackney({ issued_to: 'Olufemi Adeleke' }), vio()]),
      ctx(),
    );

    const name = outcome.checkResults.find((r) => r.id === 'check-name-mismatch:doc-hkn');
    expect(name?.status).toBe('fail');
    expect(outcome.status).toBe('in_review');
  });

  it('fails an insurance document that has no policy number', async () => {
    const insuranceConfig: BusinessConfig = {
      ...wheelers,
      requiredDocuments: [
        {
          type: 'receipt',
          label: 'Receipt',
          description: '',
          required: true,
          fieldsToCheck: ['policy_number', 'plate_number', 'expiry_date'],
        },
      ],
      rules: { ...wheelers.rules, checkInsurance: true },
    };
    const outcome = await runVerification(
      application([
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
      ctx({ config: insuranceConfig }),
    );

    expect(outcome.checkResults.map((r) => r.id)).toContain(
      'check-insurance-missing-policy:doc-ins',
    );
    expect(outcome.riskLevel).toBe('high');
  });

  it('does not run the insurance check when the business disables it', async () => {
    const outcome = await runVerification(
      application([hackney(), vio()]),
      ctx({ config: wheelers }),
    );

    expect(outcome.checkResults.some((r) => r.id.startsWith('check-insurance'))).toBe(false);
  });

  it('fails when the plate does not match the declared plate', async () => {
    const outcome = await runVerification(
      application([hackney(), vio({ plate_number: 'ABJ-310LK' })]),
      ctx(),
    );

    expect(outcome.checkResults.map((r) => r.id)).toContain('check-plate-mismatch:doc-vio');
    expect(outcome.riskLevel).toBe('high');
  });

  it('compares plates across documents when no plate was declared', async () => {
    const app = application([hackney({ plate_number: 'KJA-428AA' }), vio({ plate_number: 'ABJ-310LK' })]);
    app.applicant.vehiclePlateNumber = undefined;

    const outcome = await runVerification(app, ctx());
    const plateIds = outcome.checkResults
      .map((r) => r.id)
      .filter((id) => id.startsWith('check-plate'));

    expect(plateIds).toEqual(['check-plate-mismatch:doc-vio']);
  });

  it('fails a document whose image was seen on another application', async () => {
    const outcome = await runVerification(application([hackney(), vio()]), {
      ...ctx(),
      priorHashes: [{ hash: '2222222222222222', applicationId: 'app-other' }],
    });

    const reuse = outcome.checkResults.find((r) => r.id === 'check-reused-image-exact:doc-vio');
    expect(reuse?.status).toBe('fail');
    expect(outcome.riskLevel).toBe('high');
  });

  it('fails when the registry reports the licence suspended', async () => {
    const outcome = await runVerification(
      application([licence(), papers()], { businessId: 'bux' }),
      ctx({ config: bux, kycProvider: providerReturning({ status: 'suspended' }) }),
    );

    expect(outcome.checkResults.map((r) => r.id)).toContain('check-provider-suspended:doc-lic');
  });

  it('sends the application to review when the registry is unreachable', async () => {
    const outcome = await runVerification(
      application([licence(), papers()], { businessId: 'bux' }),
      ctx({ config: bux, kycProvider: providerReturning(new Error('timeout')) }),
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
      application([hackney({ expiry_date: '2020-01-01' }), vio()]),
      ctx({ config }),
    );
    const ids = outcome.checkResults.map((r) => r.id);

    expect(ids.some((id) => id.startsWith('check-expiry'))).toBe(false);
    expect(ids.some((id) => id.startsWith('check-reused-image'))).toBe(false);
    expect(outcome.status).toBe('precheck_passed');
  });

  it('evaluates the latest upload when a document type was re-uploaded', async () => {
    const outcome = await runVerification(
      application([
        hackney(),
        vio({ expiry_date: '2026-09-01' }, 'doc-vio-old'),
        vio({}, 'doc-vio-new'),
      ]),
      ctx(),
    );
    const ids = outcome.checkResults.map((r) => r.id);

    expect(ids.some((id) => id.endsWith(':doc-vio-old'))).toBe(false);
    expect(ids).toContain('check-expiry-pass:doc-vio-new');
    expect(outcome.status).toBe('precheck_passed');
  });

  it('routes to in_review with medium risk when a required field has confidence below threshold', async () => {
    const outcome = await runVerification(
      application([
        hackney(),
        doc(
          'doc-vio',
          'vio_certificate',
          [
            field('permit_number', 'VIO-LAG-2026-99'),
            field('plate_number', 'KJA-428AA', 0.6), // below 0.7 threshold
            field('issued_to', 'Adaeze Okafor'),
            field('expiry_date', '2027-11-01'),
          ],
        ),
      ]),
      ctx(),
    );

    expect(outcome.status).toBe('in_review');
    expect(outcome.riskLevel).toBe('medium');
    const confidenceWarning = outcome.checkResults.find((r) => r.id.startsWith('check-confidence-low'));
    expect(confidenceWarning).toBeDefined();
    expect(confidenceWarning?.status).toBe('warning');
  });

  it('routes to in_review with a warning when a required field is unreadable or empty', async () => {
    const outcome = await runVerification(
      application([
        hackney(),
        doc(
          'doc-vio',
          'vio_certificate',
          [
            field('permit_number', 'VIO-LAG-2026-99'),
            field('plate_number', '[unreadable]'),
            field('issued_to', 'Adaeze Okafor'),
            field('expiry_date', '2027-11-01'),
          ],
        ),
      ]),
      ctx(),
    );

    expect(outcome.status).toBe('in_review');
    expect(outcome.riskLevel).toBe('medium');
    const missingWarning = outcome.checkResults.find((r) => r.id.startsWith('check-confidence-missing'));
    expect(missingWarning).toBeDefined();
    expect(missingWarning?.status).toBe('warning');
  });
});
