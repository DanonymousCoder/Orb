import type { BusinessConfig } from '../schema.js';

export const buxConfig: BusinessConfig = {
  id: 'bux',
  name: 'Bux Transit & Haulage',
  displayName: 'Bux',
  applicantLabel: 'owners',
  description:
    'Express transit driver onboarding with essential identification, plate check, and validity screening.',
  requiredDocuments: [
    {
      type: 'drivers_licence',
      label: "Driver's Licence",
      description: 'FRSC valid Nigerian driver licence',
      required: true,
      fieldsToCheck: ['full_name', 'licence_number', 'expiry_date'],
    },
    {
      type: 'vehicle_papers',
      label: 'Vehicle Registration Certificate',
      description: 'State vehicle licensing authority papers',
      required: true,
      fieldsToCheck: ['plate_number', 'registered_owner', 'expiry_date'],
    },
  ],
  rules: {
    expiryWarningWindowDays: 14,
    checkNameConsistency: true,
    checkPlateConsistency: true,
    checkExpiry: true,
    checkInsurance: false,
    checkProvider: true,
    detectReusedImage: true,
    maxPerceptualHammingDistance: 5,
    minConfidenceThreshold: 0.7,
  },
};
