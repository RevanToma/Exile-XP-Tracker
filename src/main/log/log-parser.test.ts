import { describe, expect, it } from 'vitest';
import { parseLogLine } from './log-parser';

const prefix =
  '2026/06/04 10:51:25 77406656 3ef23347 [INFO Client 29396] : ';

describe('parseLogLine', () => {
  it('parses the verified character level-up format for the configured character', () => {
    expect(
      parseLogLine(`${prefix}Aster (Witchhunter) is now level 24`, {
        characterName: 'Aster',
      }),
    ).toEqual({
      type: 'character-level',
      characterName: 'Aster',
      level: 24,
    });
  });

  it('does not track level-up messages from another player', () => {
    expect(
      parseLogLine(`${prefix}Boros (Gemling Legionnaire) is now level 62`, {
        characterName: 'Aster',
      }),
    ).toBeNull();
  });

  it('does not infer a character while the configured name is missing', () => {
    expect(parseLogLine(`${prefix}Aster (Deadeye) is now level 10`)).toBeNull();
  });

  it('tracks a character switch only after the configured name changes', () => {
    const line = `${prefix}Nyx (Sorceress) is now level 31`;

    expect(parseLogLine(line, { characterName: 'Aster' })).toBeNull();
    expect(parseLogLine(line, { characterName: 'Nyx' })).toEqual({
      type: 'character-level',
      characterName: 'Nyx',
      level: 31,
    });
  });

  it('parses area generation events and ignores duplicate line positions naturally', () => {
    const line = `${prefix}Generating level 30 area "G2_13_3"`;

    expect(parseLogLine(line)).toEqual({
      type: 'area-generation',
      areaId: 'G2_13_3',
      level: 30,
      displayName: null,
    });
    expect(parseLogLine(line)).toEqual(parseLogLine(line));
  });

  it('extracts a display name embedded in an area event when available', () => {
    expect(
      parseLogLine(
        `${prefix}Generating level 12 area "G1_4_1" with name "The Red Vale"`,
      ),
    ).toMatchObject({
      type: 'area-generation',
      areaId: 'G1_4_1',
      level: 12,
      displayName: 'The Red Vale',
    });
  });

  it('updates a generated area from the observed scene source event', () => {
    const sceneLine =
      '2026/06/04 10:51:26 77406656 3ef23347 [DEBUG Client 29396] [SCENE] Set Source [The Dreadnought]';
    expect(parseLogLine(sceneLine)).toEqual({
      type: 'area-entered',
      displayName: 'The Dreadnought',
    });
  });

  it('supports a visible entry message as a fallback', () => {
    expect(parseLogLine(`${prefix}You have entered The Red Vale.`)).toEqual({
      type: 'area-entered',
      displayName: 'The Red Vale',
    });
  });

  it.each([
    '***** LOG FILE OPENING *****',
    '2026/06/04 10:51:25 77406656 3ef23347 [INFO Client 29396] Async connecting to login server',
    '2026/06/04 10:51:25 77406656 3ef23347 [INFO Client 29396] Abnormal disconnect',
  ])('detects a session boundary: %s', (line) => {
    expect(parseLogLine(line)).toEqual({ type: 'session-reset' });
  });

  it.each([
    '',
    'not a tracked event',
    `${prefix}Generating level 99 area "invalid"`,
    `${prefix}Aster (Ranger) is now level zero`,
    `${prefix}Aster (Ranger) is now level 0`,
  ])('returns null for missing or invalid data: %s', (line) => {
    expect(parseLogLine(line, { characterName: 'Aster' })).toBeNull();
  });
});
