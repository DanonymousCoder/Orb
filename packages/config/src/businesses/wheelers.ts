import type { BusinessConfig } from '../schema.js';

export const wheelersConfig: BusinessConfig = {
  id: 'wheelers',
  name: 'Wheelers Logistics & Mobility',
  displayName: 'Wheelers',
  applicantLabel: 'drivers',
  description:
    'Commercial fleet vehicle and driver onboarding requiring full insurance and roadworthiness verification.',
  requiredDocuments: [
    {
      type: 'drivers_licence',
      label: "Driver's Licence",
      description: 'Valid Federal Republic of Nigeria driver licence card',
      required: true,
      fieldsToCheck: ['full_name', 'licence_number', 'expiry_date'],
    },
    {
      type: 'hackney_permit',
      label: 'Hackney Permit',
      description: 'State commercial carriage / hackney permit',
      required: true,
      fieldsToCheck: ['permit_number', 'plate_number', 'expiry_date'],
    },
    {
      type: 'vio_certificate',
      label: 'VIO Inspection Certificate',
      description: 'Vehicle Inspection Officers roadworthiness certificate',
      required: true,
      fieldsToCheck: ['permit_number', 'plate_number', 'expiry_date'],
    },
    {
      type: 'vehicle_papers',
      label: 'Vehicle Papers',
      description: 'Official motor vehicle registration documents',
      required: false,
      fieldsToCheck: ['plate_number', 'registered_owner', 'expiry_date'],
    },
    {
      type: 'receipt',
      label: 'Receipt / Insurance Certificate',
      description: 'Recent payment receipt or insurance certificate',
      required: false,
      fieldsToCheck: ['policy_number', 'plate_number', 'expiry_date'],
    },
  ],
  rules: {
    expiryWarningWindowDays: 30,
    checkNameConsistency: true,
    checkPlateConsistency: true,
    checkExpiry: true,
    checkInsurance: true,
    detectReusedImage: true,
    maxPerceptualHammingDistance: 5,
  },
};
