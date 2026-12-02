import type { Application, CheckResult, Document, DocumentType, RiskLevel } from '@orb/shared';
import type { BusinessConfig, RequiredDocumentRule } from '@orb/config';
import {
  checkAgainstProvider,
  checkExpiry,
  checkInsurance,
  checkNameConsistency,
  checkPlateConsistency,
  detectReusedImage,
  checkFieldConfidence,
  type PreviouslySeenHashRecord,
  type ProviderVerificationData,
} from '@orb/rules';
import type { KycProvider, KycRecord } from '../providers/kyc.interface.js';

/** Extracted field names that identify the person a document belongs to. */
const NAME_FIELDS = ['full_name', 'registered_owner', 'issued_to'];

export interface VerificationContext {
  config: BusinessConfig;
  kycProvider: KycProvider;
  /** Perceptual hashes from documents on OTHER applications, used for reuse detection. */
  priorHashes: PreviouslySeenHashRecord[];
  /** Reference date for expiry checks. Defaults to now. */
  referenceDate?: Date;
}

export interface VerificationOutcome {
  status: 'precheck_passed' | 'in_review';
  riskLevel: RiskLevel;
  checkResults: CheckResult[];
}

interface EvaluatedDocument {
  rule: RequiredDocumentRule;
  doc: Document;
}

interface ProviderLookup {
  fieldName: string;
  providerKey: keyof ProviderVerificationData & string;
  lookup: (kyc: KycProvider, value: string, doc: Document) => Promise<KycRecord>;
}

/** Which registry lookup to run for each document type, if any. */
const PROVIDER_LOOKUPS: Partial<Record<DocumentType, ProviderLookup>> = {
  drivers_licence: {
    fieldName: 'licence_number',
    providerKey: 'licenceNumber',
    lookup: (kyc, value, doc) => kyc.verifyLicence(value, findFieldValue(doc, ['date_of_birth'])),
  },
  vehicle_papers: {
    fieldName: 'plate_number',
    providerKey: 'plateNumber',
    lookup: (kyc, value) => kyc.lookupPlate(value),
  },
};

function findFieldValue(doc: Document, names: string[]): string | undefined {
  return doc.extractedFields.find((f) => names.includes(f.name.toLowerCase()))?.value;
}

/** Returns the most recently uploaded document of a type (re-uploads after needs_fix win). */
function latestDocumentOfType(app: Application, type: DocumentType): Document | undefined {
  return app.documents.filter((d) => d.type === type).at(-1);
}

/** Gives a rule result an id unique to the document it was run against. */
function scoped(result: CheckResult, scope: string): CheckResult {
  return { ...result, id: `${result.id}:${scope}` };
}

/**
 * Required documents from the business config that have not been uploaded yet.
 */
export function findMissingDocuments(
  app: Application,
  config: BusinessConfig,
): RequiredDocumentRule[] {
  return config.requiredDocuments.filter(
    (rule) => rule.required && !latestDocumentOfType(app, rule.type),
  );
}

/**
 * Routes an application from its check results: any fail is high risk, any warning
 * is medium risk, and both go to the staff review queue. Only a clean run is precheck_passed.
 */
export function decideOutcome(
  checkResults: CheckResult[],
): Omit<VerificationOutcome, 'checkResults'> {
  if (checkResults.some((r) => r.status === 'fail')) {
    return { status: 'in_review', riskLevel: 'high' };
  }
  if (checkResults.some((r) => r.status === 'warning')) {
    return { status: 'in_review', riskLevel: 'medium' };
  }
  return { status: 'precheck_passed', riskLevel: 'low' };
}

async function runProviderCheck(
  { rule, doc }: EvaluatedDocument,
  spec: ProviderLookup,
  kyc: KycProvider,
): Promise<CheckResult> {
  const isSimulated = kyc.mode === 'stub';
  const label = isSimulated
    ? 'Provider check: simulated (no live Prembly access)'
    : `Registry check: ${rule.label}`;
  const value = findFieldValue(doc, [spec.fieldName])?.trim();

  let providerData: ProviderVerificationData = {};
  if (value) {
    try {
      const record = await spec.lookup(kyc, value, doc);
      providerData = {
        [spec.providerKey]: record.idNumber,
        fullName: record.fullName,
        status: record.status,
      };
    } catch {
      return {
        id: `check-provider-unavailable:${doc.id}`,
        label,
        status: 'warning',
        reason: isSimulated
          ? 'Provider check: simulated (no live Prembly access) - lookup unavailable'
          : `Registry lookup via ${kyc.name} could not be completed; verify this document manually`,
        source: 'provider',
      };
    }
  }

  const rawResult = checkAgainstProvider(doc.extractedFields, providerData, {
    label,
    primaryFieldName: spec.fieldName,
    providerKey: spec.providerKey,
  });

  if (isSimulated && rawResult.status === 'pass') {
    rawResult.reason = 'Simulated match (no live Prembly access) against stub database';
  }

  return scoped(rawResult, doc.id);
}

/**
 * Runs every check the business config enables against the application's documents
 * and decides whether pre-check passes or goes to staff review with flags.
 *
 * Assumes required documents are present (see findMissingDocuments).
 */
export async function runVerification(
  app: Application,
  ctx: VerificationContext,
): Promise<VerificationOutcome> {
  const { config, kycProvider, priorHashes, referenceDate = new Date() } = ctx;
  const { rules } = config;

  const evaluated: EvaluatedDocument[] = config.requiredDocuments.flatMap((rule) => {
    const doc = latestDocumentOfType(app, rule.type);
    return doc ? [{ rule, doc }] : [];
  });

  const results: CheckResult[] = [];

  if (rules.checkExpiry) {
    for (const { rule, doc } of evaluated) {
      if (!rule.fieldsToCheck.includes('expiry_date')) continue;
      results.push(
        scoped(
          checkExpiry(doc.extractedFields, {
            warningWindowDays: rules.expiryWarningWindowDays,
            referenceDate,
            label: `Expiry: ${rule.label}`,
          }),
          doc.id,
        ),
      );
    }
  }

  if (rules.checkNameConsistency) {
    for (const { rule, doc } of evaluated) {
      const nameFields = rule.fieldsToCheck.filter((f) => NAME_FIELDS.includes(f));
      if (nameFields.length === 0) continue;
      results.push(
        scoped(
          checkNameConsistency(app.applicant.fullName, findFieldValue(doc, nameFields) ?? '', {
            label: `Name match: ${rule.label}`,
          }),
          doc.id,
        ),
      );
    }
  }

  if (rules.checkPlateConsistency) {
    const plateDocs = evaluated.filter(({ rule }) => rule.fieldsToCheck.includes('plate_number'));
    const declaredPlate = app.applicant.vehiclePlateNumber?.trim();
    // Without a declared plate, the first plate-bearing document becomes the reference.
    const firstDoc = plateDocs[0]?.doc;
    const reference =
      declaredPlate || (firstDoc && findFieldValue(firstDoc, ['plate_number'])) || '';
    const targets = declaredPlate ? plateDocs : plateDocs.slice(1);

    for (const { rule, doc } of targets) {
      results.push(
        scoped(
          checkPlateConsistency(reference, findFieldValue(doc, ['plate_number']) ?? '', {
            label: `Plate match: ${rule.label}`,
          }),
          doc.id,
        ),
      );
    }
  }

  if (rules.checkInsurance) {
    for (const { rule, doc } of evaluated) {
      if (!rule.fieldsToCheck.includes('policy_number')) continue;
      results.push(
        scoped(checkInsurance(doc.extractedFields, { label: `Insurance: ${rule.label}` }), doc.id),
      );
    }
  }

  if (rules.checkProvider) {
    const providerChecks = evaluated.flatMap((entry) => {
      const spec = PROVIDER_LOOKUPS[entry.doc.type];
      return spec ? [runProviderCheck(entry, spec, kycProvider)] : [];
    });
    results.push(...(await Promise.all(providerChecks)));
  }

  if (rules.detectReusedImage) {
    for (const { rule, doc } of evaluated) {
      results.push(
        scoped(
          detectReusedImage(doc.perceptualHash, priorHashes, {
            maxHammingDistance: rules.maxPerceptualHammingDistance,
            label: `Image reuse: ${rule.label}`,
            contentHash: doc.contentHash,
          }),
          doc.id,
        ),
      );
    }
  }

  const threshold = rules.minConfidenceThreshold ?? 0.7;
  for (const { rule, doc } of evaluated) {
    results.push(
      scoped(
        checkFieldConfidence(doc.extractedFields, {
          threshold,
          requiredFields: rule.fieldsToCheck,
          label: `Confidence: ${rule.label}`,
        }),
        doc.id,
      ),
    );
  }

  return { ...decideOutcome(results), checkResults: results };
}
