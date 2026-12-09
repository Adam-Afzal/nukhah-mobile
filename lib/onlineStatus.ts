export const ONLINE_THRESHOLD_MS = 5 * 60 * 1000;

export function isOnline(lastActiveAt: string | null | undefined): boolean {
  if (!lastActiveAt) return false;
  return Date.now() - new Date(lastActiveAt).getTime() < ONLINE_THRESHOLD_MS;
}

export function formatLastSeen(lastActiveAt: string | null | undefined): string {
  if (!lastActiveAt) return 'Offline';

  const diffMs = Date.now() - new Date(lastActiveAt).getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'Online';
  if (diffMins < 60) return `Last seen ${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Last seen ${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `Last seen ${diffDays}d ago`;

  return 'Last seen a while ago';
}

export function getStatusLabel(lastActiveAt: string | null | undefined): string {
  return isOnline(lastActiveAt) ? 'Online' : formatLastSeen(lastActiveAt);
}
