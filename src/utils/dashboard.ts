import type { DownloadRecord } from '../types';

export const nonNegativeBytes = (value: number | undefined): number =>
  value !== undefined && Number.isFinite(value) ? Math.max(0, value) : 0;

// These are received bytes in retained download records, not disk allocation.
export function getReceivedBytes(item: DownloadRecord): number {
  return Math.max(nonNegativeBytes(item.completedLength), nonNegativeBytes(item.downloadedSizeBytes));
}

export function buildStorageSplit(downloads: DownloadRecord[]) {
  const segments = [
    { label: 'Games & Apps', bytes: 0, colorClass: 'text-pastel-on-aqua', dotClass: 'bg-pastel-on-aqua' },
    { label: 'Torrents', bytes: 0, colorClass: 'text-pastel-on-lime', dotClass: 'bg-pastel-on-lime' },
    { label: 'Media & Files', bytes: 0, colorClass: 'text-pastel-on-lavender', dotClass: 'bg-pastel-on-lavender' },
  ];
  for (const item of downloads) {
    const index = item.sourceType === 'magnet' || item.sourceType === 'torrent'
      ? 1 : item.category === 'games' || item.category === 'software' ? 0 : 2;
    segments[index].bytes += getReceivedBytes(item);
  }
  const total = segments.reduce((sum, segment) => sum + segment.bytes, 0);
  const circumference = 2 * Math.PI * 46;
  let offset = 0;
  const arcs = segments.filter((segment) => segment.bytes > 0).map((segment) => {
    const length = segment.bytes / total * circumference;
    const arc = { ...segment, dashArray: `${length} ${circumference}`, dashOffset: -offset };
    offset += length;
    return arc;
  });
  return { total, arcs, legend: segments };
}

// The database does not retain daily transfer counters. Group completed bytes by
// completion date and label this as completed volume rather than bandwidth usage.
export function buildCompletedWeek(downloads: DownloadRecord[], now = new Date()) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, index) => {
    const start = new Date(today);
    start.setDate(today.getDate() - (6 - index));
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const bytes = downloads.reduce((sum, item) => {
      const completedAt = item.completedAt ? Date.parse(item.completedAt) : NaN;
      return item.status === 'completed' && completedAt >= start.getTime() && completedAt < end.getTime()
        ? sum + getReceivedBytes(item) : sum;
    }, 0);
    return { label: start.toLocaleDateString(undefined, { weekday: 'short' }), bytes, isToday: index === 6 };
  });
  const maxBytes = Math.max(1, ...days.map((day) => day.bytes));
  return days.map((day) => ({ ...day, heightPercent: day.bytes / maxBytes * 100 }));
}
