const relativeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const compactNumberFormatter = new Intl.NumberFormat('en', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
  notation: 'compact',
});

export const formatRelativeTime = (isoDate: string) => {
  const diffMs = new Date(isoDate).getTime() - Date.now();
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));

  if (Math.abs(diffHours) < 24) {
    return relativeFormatter.format(diffHours, 'hour');
  }

  return relativeFormatter.format(Math.round(diffHours / 24), 'day');
};

export const formatSyncTime = (isoDate: string) =>
  new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoDate));

export const formatCompactNumber = (value: number) =>
  Math.abs(value) < 1000 ? `${value}` : compactNumberFormatter.format(value).toLowerCase();
