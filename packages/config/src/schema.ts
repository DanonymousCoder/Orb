import { z } from 'zod';

export const DocumentTypeEnum = z.enum([
  'drivers_licence',
  'hackney_permit',
  'vio_certificate',
  'vehicle_papers',
  'proof_of_ownership',
  'receipt',
  'selfie',
  'national_id',
]);

export const RequiredDocumentRuleSchema = z.object({
  type: DocumentTypeEnum,
  label: z.string(),
  description: z.string(),
  required: z.boolean().default(true),
  fieldsToCheck: z.array(z.string()).min(1),
});

export const RuleSettingsSchema = z.object({
  expiryWarningWindowDays: z.number().int().min(1).default(30),
  checkNameConsistency: z.boolean().default(true),
  checkPlateConsistency: z.boolean().default(true),
  checkExpiry: z.boolean().default(true),
  checkInsurance: z.boolean().default(false),
  checkProvider: z.boolean().default(false),
  detectReusedImage: z.boolean().default(true),
  maxPerceptualHammingDistance: z.number().int().min(0).max(64).default(5),
  minConfidenceThreshold: z.number().min(0).max(1).default(0.7),
});

export const BusinessConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  displayName: z.string().min(1).optional(),
  applicantLabel: z.string().min(1).default('drivers'),
  description: z.string(),
  requiredDocuments: z.array(RequiredDocumentRuleSchema).min(1),
  rules: RuleSettingsSchema,
});

export type BusinessConfig = z.infer<typeof BusinessConfigSchema>;
export type RequiredDocumentRule = z.infer<typeof RequiredDocumentRuleSchema>;
export type RuleSettings = z.infer<typeof RuleSettingsSchema>;
