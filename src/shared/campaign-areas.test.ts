import { describe, expect, it } from 'vitest';
import {
  formatCampaignAreaHint,
  getCampaignAreaRecommendation,
} from './campaign-areas';

describe('campaign area recommendations', () => {
  it('matches a Great XP area and formats its recommended level', () => {
    const recommendation = getCampaignAreaRecommendation('the buried shrines');

    expect(recommendation).toMatchObject({
      act: 2,
      recommendedLevel: 21,
    });
    expect(formatCampaignAreaHint(recommendation!)).toBe(
      'Great XP area · Recommended Lv 21 · magic packs on the bridges',
    );
  });

  it.each(['Dreadnought', 'The Dreadnought', 'Dreadnought Vanguard'])(
    'matches the Dreadnought farming variant %s',
    (areaName) => {
      expect(getCampaignAreaRecommendation(areaName)).toMatchObject({
        act: 2,
        recommendedLevel: 26,
      });
    },
  );

  it('uses the checkpoint farming tip for The Azak Bog', () => {
    const recommendation = getCampaignAreaRecommendation('Azak Bog');

    expect(formatCampaignAreaHint(recommendation!)).toBe(
      'Great XP area · Act 3 · reset at the checkpoint to farm',
    );
  });

  it('matches Act 4 areas and their recommended levels', () => {
    expect(getCampaignAreaRecommendation('Isle of Kin')?.recommendedLevel).toBe(41);
    expect(
      getCampaignAreaRecommendation('Arastas / The Excavation')?.recommendedLevel,
    ).toBeUndefined();
    expect(getCampaignAreaRecommendation('The Excavation')?.recommendedLevel).toBe(
      46,
    );
  });

  it.each([
    'Sandswept Marsh',
    'The Venom Crypts',
    'G1_9',
    '',
    null,
    undefined,
  ])('does not recommend unknown or non-farming area %s', (areaName) => {
    expect(getCampaignAreaRecommendation(areaName)).toBeNull();
  });
});
