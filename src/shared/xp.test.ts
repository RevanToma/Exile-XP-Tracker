import { describe, expect, it } from 'vitest';
import { calculateXpEstimate, campaignThreshold } from './xp';

describe('calculateXpEstimate', () => {
  it('returns no penalty while the level difference is inside the threshold', () => {
    const estimate = calculateXpEstimate(15, 18);

    expect(estimate).not.toBeNull();
    expect(estimate?.threshold).toBe(3);
    expect(estimate?.effectiveDifference).toBe(0);
    expect(estimate?.xpPenalty).toBe(0);
    expect(estimate?.xpReceived).toBe(100);
    expect(estimate?.maxZoneLevelWithoutPenalty).toBe(18);
  });

  it('uses the published multiplier outside the threshold', () => {
    const estimate = calculateXpEstimate(20, 30);
    const effectiveDifference = 6;
    const multiplier = Math.pow(
      25 / (25 + Math.pow(effectiveDifference, 2.5)),
      1.3,
    );

    expect(estimate).not.toBeNull();
    expect(estimate?.effectiveDifference).toBe(effectiveDifference);
    expect(estimate?.multiplier).toBeCloseTo(multiplier, 12);
    expect(estimate?.xpPenalty).toBeCloseTo((1 - multiplier) * 100, 12);
    expect(
      (estimate?.xpReceived ?? 0) + (estimate?.xpPenalty ?? 0),
    ).toBeCloseTo(100, 12);
  });

  it.each([
    [15, 3],
    [16, 4],
    [31, 4],
    [32, 5],
    [47, 5],
    [48, 6],
    [63, 6],
    [64, 7],
  ])('sets the threshold at level %i to %i', (level, expected) => {
    expect(campaignThreshold(level)).toBe(expected);
  });

  it('accounts for a threshold increase when calculating required levels', () => {
    const estimate = calculateXpEstimate(29, 36);

    expect(estimate?.minimumPlayerLevelRequired).toBe(32);
    expect(estimate?.levelsToRemovePenalty).toBe(3);
  });

  it('reports when leveling cannot remove an overlevel penalty', () => {
    const estimate = calculateXpEstimate(40, 20);

    expect(estimate?.direction).toBe('overleveled');
    expect(estimate?.minimumPlayerLevelRequired).toBe(16);
    expect(estimate?.levelsToRemovePenalty).toBeNull();
    expect(estimate?.canLevelOutOfPenalty).toBe(false);
  });

  it('can remove the overlevel threshold through settings', () => {
    const standard = calculateXpEstimate(20, 17);
    const strict = calculateXpEstimate(20, 17, {
      applyThresholdWhenOverleveled: false,
    });

    expect(standard?.xpPenalty).toBe(0);
    expect(strict?.threshold).toBe(0);
    expect(strict?.xpPenalty).toBeGreaterThan(0);
  });

  it('caps the maximum safe zone at level 65', () => {
    expect(calculateXpEstimate(64, 65)?.maxZoneLevelWithoutPenalty).toBe(65);
  });

  it.each([
    [null, 20],
    [20, null],
    [0, 20],
    [20, 66],
    [12.5, 20],
    [Number.NaN, 20],
    ['20', 20],
  ])('returns null for invalid input %j / %j', (playerLevel, zoneLevel) => {
    expect(calculateXpEstimate(playerLevel, zoneLevel)).toBeNull();
  });
});
