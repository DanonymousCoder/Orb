const LAGOS = 'Africa/Lagos';

function format(iso: string | undefined, options: Intl.DateTimeFormatOptions): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: LAGOS }).format(date);
}

/** All of these render West Africa Time, whatever the viewer's own timezone is. */
export const formatTime = (iso?: string) => format(iso, { hour: '2-digit', minute: '2-digit' });

export const formatDate = (iso?: string, month: 'short' | 'long' = 'short') =>
  format(iso, { day: 'numeric', month, year: 'numeric' });

export const formatDateTime = (iso?: string) =>
  format(iso, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
