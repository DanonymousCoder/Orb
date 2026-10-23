export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'needs_fix'
  | 'in_review'
  | 'precheck_passed'
  | 'cleared'
  | 'rejected';

export type RiskLevel = 'low' | 'medium' | 'high';
