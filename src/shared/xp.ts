import {
  MAX_CAMPAIGN_LEVEL,
  MIN_CAMPAIGN_LEVEL,
  type LevelDirection,
} from './types';

export interface XpCalculationOptions {
  applyThresholdWhenOverleveled?: boolean;
}

export interface XpEstimate {
  playerLevel: number;
  zoneLevel: number;
  threshold: number;
  baseThreshold: number;
  effectiveDifference: number;
  multiplier: number;
  xpReceived: number;
  xpPenalty: number;
  maxZoneLevelWithoutPenalty: number;
  minimumPlayerLevelRequired: number;
  levelsToRemovePenalty: number | null;
  canLevelOutOfPenalty: boolean;
  direction: LevelDirection;
}

export function isCampaignLevel(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_CAMPAIGN_LEVEL &&
    value <= MAX_CAMPAIGN_LEVEL
  );
}

export function campaignThreshold(playerLevel: number): number {
  return 3 + Math.floor(playerLevel / 16);
}

function effectivePenaltyDifference(
  playerLevel: number,
  zoneLevel: number,
  applyThresholdWhenOverleveled: boolean,
): number {
  const rawThreshold = campaignThreshold(playerLevel);
  const threshold =
    playerLevel > zoneLevel && !applyThresholdWhenOverleveled ? 0 : rawThreshold;
  return Math.max(0, Math.abs(playerLevel - zoneLevel) - threshold);
}

function estimateForLevel(
  playerLevel: number,
  zoneLevel: number,
  applyThresholdWhenOverleveled: boolean,
): { penalty: number; difference: number } {
  const difference = effectivePenaltyDifference(
    playerLevel,
    zoneLevel,
    applyThresholdWhenOverleveled,
  );
  const multiplier = Math.pow(
    (playerLevel + 5) /
      (playerLevel + 5 + Math.pow(difference, 2.5)),
    1.3,
  );

  return {
    difference,
    penalty: difference === 0 ? 0 : (1 - multiplier) * 100,
  };
}

export function calculateXpEstimate(
  playerLevel: unknown,
  zoneLevel: unknown,
  options: XpCalculationOptions = {},
): XpEstimate | null {
  if (!isCampaignLevel(playerLevel) || !isCampaignLevel(zoneLevel)) {
    return null;
  }

  const applyThresholdWhenOverleveled =
    options.applyThresholdWhenOverleveled ?? true;
  const baseThreshold = campaignThreshold(playerLevel);
  const direction: LevelDirection =
    playerLevel < zoneLevel
      ? 'underleveled'
      : playerLevel > zoneLevel
        ? 'overleveled'
        : 'matched';
  const threshold =
    direction === 'overleveled' && !applyThresholdWhenOverleveled
      ? 0
      : baseThreshold;
  const result = estimateForLevel(
    playerLevel,
    zoneLevel,
    applyThresholdWhenOverleveled,
  );
  const multiplier = Math.max(0, Math.min(1, 1 - result.penalty / 100));
  let minimumPlayerLevelRequired = playerLevel;

  for (let candidate = MIN_CAMPAIGN_LEVEL; candidate <= MAX_CAMPAIGN_LEVEL; candidate += 1) {
    if (
      estimateForLevel(candidate, zoneLevel, applyThresholdWhenOverleveled).penalty === 0
    ) {
      minimumPlayerLevelRequired = candidate;
      break;
    }
  }

  let levelsToRemovePenalty: number | null = null;
  if (result.penalty === 0) {
    levelsToRemovePenalty = 0;
  } else if (direction === 'underleveled') {
    for (let candidate = playerLevel; candidate <= MAX_CAMPAIGN_LEVEL; candidate += 1) {
      if (
        estimateForLevel(candidate, zoneLevel, applyThresholdWhenOverleveled).penalty === 0
      ) {
        levelsToRemovePenalty = candidate - playerLevel;
        break;
      }
    }
  }

  return {
    playerLevel,
    zoneLevel,
    threshold,
    baseThreshold,
    effectiveDifference: result.difference,
    multiplier,
    xpReceived: multiplier * 100,
    xpPenalty: result.penalty,
    maxZoneLevelWithoutPenalty: Math.min(
      MAX_CAMPAIGN_LEVEL,
      playerLevel + baseThreshold,
    ),
    minimumPlayerLevelRequired,
    levelsToRemovePenalty,
    canLevelOutOfPenalty: direction === 'underleveled' && levelsToRemovePenalty !== null,
    direction,
  };
}
