import type { BusinessConfig } from '../schema.js';

export const wheelersConfig: BusinessConfig = {
  id: 'wheelers',
  name: 'Wheelers Logistics & Mobility',
  displayName: 'Wheelers',
  applicantLabel: 'drivers',
  description:
    'Commercial fleet vehicle and driver onboarding requiring Hackney carriage permit and VIO inspection certificate verification.',
  requiredDocuments: [
    {
      type: 'hackney_permit',
      label: 'Hackney Permit',
      description: 'State commercial carriage / hackney permit',
      required: true,
      fieldsToCheck: ['permit_number', 'plate_number', 'issued_to', 'expiry_date'],
    },
    {
      type: 'vio_certificate',
      label: 'VIO Inspection Certificate',
      description: 'Vehicle Inspection Officers roadworthiness certificate',
      required: true,
      fieldsToCheck: ['permit_number', 'plate_number', 'issued_to', 'expiry_date'],
    },
  ],
  rules: {
    expiryWarningWindowDays: 30,
    checkNameConsistency: true,
    checkPlateConsistency: true,
    checkExpiry: true,
    checkInsurance: false,
    checkProvider: false,
    detectReusedImage: true,
    maxPerceptualHammingDistance: 5,
    minConfidenceThreshold: 0.7,
  },
};
