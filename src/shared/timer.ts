export function formatTimerDuration(elapsedMs: number): string {
  const safeElapsed = Number.isFinite(elapsedMs)
    ? Math.max(0, Math.floor(elapsedMs))
    : 0;
  const hours = Math.floor(safeElapsed / 3_600_000);
  const minutes = Math.floor((safeElapsed % 3_600_000) / 60_000);
  const seconds = Math.floor((safeElapsed % 60_000) / 1_000);
  const tenths = Math.floor((safeElapsed % 1_000) / 100);

  return `${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${tenths}`;
}
