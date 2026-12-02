import { describe, expect, it } from 'vitest';
import { formatTimerDuration } from './timer';

describe('formatTimerDuration', () => {
  it.each([
    [0, '00:00:00.0'],
    [999, '00:00:00.9'],
    [1_000, '00:00:01.0'],
    [61_234, '00:01:01.2'],
    [3_661_999, '01:01:01.9'],
    [360_000_000, '100:00:00.0'],
  ])('formats %i milliseconds as %s', (elapsedMs, expected) => {
    expect(formatTimerDuration(elapsedMs)).toBe(expected);
  });

  it.each([-100, Number.NaN, Number.POSITIVE_INFINITY])(
    'formats invalid or negative value %s as zero',
    (elapsedMs) => {
      expect(formatTimerDuration(elapsedMs)).toBe('00:00:00.0');
    },
  );
});
