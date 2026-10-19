import { BusinessConfigSchema, type BusinessConfig } from './schema.js';
import { wheelersConfig } from './businesses/wheelers.js';
import { buxConfig } from './businesses/bux.js';

const rawConfigs: Record<string, unknown> = {
  wheelers: wheelersConfig,
  bux: buxConfig,
};

// Validate all configs at startup to ensure structural integrity
const validatedConfigs: Map<string, BusinessConfig> = new Map();

for (const [key, raw] of Object.entries(rawConfigs)) {
  const parsed = BusinessConfigSchema.parse(raw);
  validatedConfigs.set(key, parsed);
}

/**
 * Loads and validates a business configuration by id.
 * Throws an error if the business configuration is not found or fails validation.
 */
export function loadBusinessConfig(businessId: string): BusinessConfig {
  const normalizedId = businessId.trim().toLowerCase();
  const config = validatedConfigs.get(normalizedId);

  if (!config) {
    const available = Array.from(validatedConfigs.keys()).join(', ');
    throw new Error(
      `Unknown business configuration "${businessId}". Available business configurations: [${available}]`,
    );
  }

  return config;
}

/**
 * Returns all registered and validated business configurations.
 */
export function listBusinessConfigs(): BusinessConfig[] {
  return Array.from(validatedConfigs.values());
}
