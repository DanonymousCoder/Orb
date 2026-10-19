export interface AuditEvent {
  type: string;
  actor: string;
  timestamp: string;
  detail: Record<string, unknown> | string;
}
