import { describe, expect, it } from 'vitest';
import { normalizeClientLogPath } from './client-log-path';

describe('normalizeClientLogPath', () => {
  it('accepts the standalone Client.txt path', () => {
    expect(
      normalizeClientLogPath(
        '"C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2 - poe2_production\\logs\\Client.txt"',
      ),
    ).toBe(
      'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2 - poe2_production\\logs\\Client.txt',
    );
  });

  it('accepts a logs directory as the user supplied path', () => {
    expect(
      normalizeClientLogPath(
        'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2 - poe2_production\\logs',
      ),
    ).toBe(
      'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2 - poe2_production\\logs\\Client.txt',
    );
  });

  it('returns an empty path for empty input', () => {
    expect(normalizeClientLogPath('   ')).toBe('');
  });
});
