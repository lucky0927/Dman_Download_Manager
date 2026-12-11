import type { DownloadRecord, DownloadStatus, MediaCategory } from '../../electron/types/ipc';

export type LibrarySortOption =
  | 'date-desc'
  | 'date-asc'
  | 'name-asc'
  | 'name-desc'
  | 'size-desc'
  | 'size-asc'
  | 'status';

export type LibraryStatusFilter = 'all' | DownloadStatus;

export interface LibraryFilterOptions {
  category: 'all' | MediaCategory;
  status: LibraryStatusFilter;
  searchQuery: string;
  sortBy: LibrarySortOption;
}

export const SORT_OPTION_LABELS: Record<LibrarySortOption, string> = {
  'date-desc': 'Date: Newest first',
  'date-asc': 'Date: Oldest first',
  'name-asc': 'Name: A–Z',
  'name-desc': 'Name: Z–A',
  'size-desc': 'File size: Largest first',
  'size-asc': 'File size: Smallest first',
  status: 'Status: Grouped',
};

const STATUS_GROUP_ORDER: Record<DownloadStatus, number> = {
  active: 0,
  waiting: 1,
  queued: 2,
  paused: 3,
  completed: 4,
  failed: 5,
  removed: 6,
};

export function getSafeDownloadName(item: DownloadRecord): string {
  const raw = item.fileName ?? item.name ?? '';
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getSafeDownloadTimestamp(item: DownloadRecord): number {
  const raw = item.createdAt || item.updatedAt || '';
  if (!raw || typeof raw !== 'string') return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getKnownFileSizeBytes(item: DownloadRecord): number {
  const total = Number(item.totalLength ?? item.totalSizeBytes ?? 0);
  if (Number.isFinite(total) && total > 0) return total;

  if (item.status === 'completed') {
    const completed = Number(item.completedLength ?? item.downloadedSizeBytes ?? 0);
    if (Number.isFinite(completed) && completed > 0) return completed;
  }
  return 0;
}

export function compareDownloads(
  a: DownloadRecord,
  b: DownloadRecord,
  sortBy: LibrarySortOption
): number {
  const nameA = getSafeDownloadName(a).toLowerCase();
  const nameB = getSafeDownloadName(b).toLowerCase();
  const dateA = getSafeDownloadTimestamp(a);
  const dateB = getSafeDownloadTimestamp(b);

  switch (sortBy) {
    case 'name-asc': {
      if (!nameA && !nameB) return dateB - dateA;
      if (!nameA) return 1;
      if (!nameB) return -1;
      const cmp = nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' });
      return cmp !== 0 ? cmp : dateB - dateA;
    }
    case 'name-desc': {
      if (!nameA && !nameB) return dateB - dateA;
      if (!nameA) return 1;
      if (!nameB) return -1;
      const cmp = nameB.localeCompare(nameA, undefined, { numeric: true, sensitivity: 'base' });
      return cmp !== 0 ? cmp : dateB - dateA;
    }
    case 'date-asc': {
      if (dateA === 0 && dateB === 0) return nameA.localeCompare(nameB);
      if (dateA === 0) return 1;
      if (dateB === 0) return -1;
      const diff = dateA - dateB;
      return diff !== 0 ? diff : nameA.localeCompare(nameB);
    }
    case 'date-desc': {
      if (dateA === 0 && dateB === 0) return nameA.localeCompare(nameB);
      if (dateA === 0) return 1;
      if (dateB === 0) return -1;
      const diff = dateB - dateA;
      return diff !== 0 ? diff : nameA.localeCompare(nameB);
    }
    case 'size-desc': {
      const sizeA = getKnownFileSizeBytes(a);
      const sizeB = getKnownFileSizeBytes(b);
      if (sizeA === 0 && sizeB === 0) return dateB - dateA || nameA.localeCompare(nameB);
      if (sizeA === 0) return 1;
      if (sizeB === 0) return -1;
      return sizeB - sizeA || nameA.localeCompare(nameB);
    }
    case 'size-asc': {
      const sizeA = getKnownFileSizeBytes(a);
      const sizeB = getKnownFileSizeBytes(b);
      if (sizeA === 0 && sizeB === 0) return dateB - dateA || nameA.localeCompare(nameB);
      if (sizeA === 0) return 1;
      if (sizeB === 0) return -1;
      return sizeA - sizeB || nameA.localeCompare(nameB);
    }
    case 'status': {
      const rankA = STATUS_GROUP_ORDER[a.status] ?? 99;
      const rankB = STATUS_GROUP_ORDER[b.status] ?? 99;
      if (rankA !== rankB) return rankA - rankB;
      const dateDiff = dateB - dateA;
      return dateDiff !== 0 ? dateDiff : nameA.localeCompare(nameB);
    }
    default:
      return dateB - dateA;
  }
}

export function filterAndSortDownloads(
  downloads: DownloadRecord[],
  options: LibraryFilterOptions
): DownloadRecord[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = downloads.filter((item) => {
    const itemCategory = item.categoryId ?? item.category ?? 'other';
    const matchesCategory = options.category === 'all' || itemCategory === options.category;
    if (!matchesCategory) return false;

    const matchesStatus = options.status === 'all' || item.status === options.status;
    if (!matchesStatus) return false;

    if (!query) return true;
    const safeName = getSafeDownloadName(item).toLowerCase();
    const safeUrl = (item.url ?? '').toLowerCase();
    return safeName.includes(query) || safeUrl.includes(query);
  });

  return [...filtered].sort((a, b) => compareDownloads(a, b, options.sortBy));
}
