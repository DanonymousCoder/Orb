export type CheckStatus = 'pass' | 'warning' | 'fail';

export type CheckSource = 'rule' | 'provider' | 'model';

export interface CheckResult {
  id: string;
  label: string;
  status: CheckStatus;
  reason: string; // Plain language explanation
  source: CheckSource;
}
