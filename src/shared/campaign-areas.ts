export interface CampaignAreaRecommendation {
  act: number;
  name: string;
  recommendedLevel: number | null;
  shortTip: string | null;
}

interface AreaDefinition extends CampaignAreaRecommendation {
  aliases?: string[];
}

function normalizeAreaName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const RECOMMENDED_XP_AREAS: AreaDefinition[] = [
  {
    act: 1,
    name: 'The Red Vale',
    recommendedLevel: null,
    shortTip: null,
  },
  {
    act: 1,
    name: 'Cemetery of the Eternals',
    recommendedLevel: null,
    shortTip: null,
  },
  {
    act: 1,
    name: 'Tomb of the Consort',
    recommendedLevel: null,
    shortTip: null,
  },
  {
    act: 1,
    name: 'Hunting Grounds',
    recommendedLevel: null,
    shortTip: null,
  },
  {
    act: 1,
    name: 'The Manor Ramparts',
    recommendedLevel: null,
    shortTip: null,
    aliases: ['Manor Ramparts'],
  },
  {
    act: 2,
    name: 'The Buried Shrines',
    recommendedLevel: 21,
    shortTip: 'magic packs on the bridges',
    aliases: ['Buried Shrines'],
  },
  {
    act: 2,
    name: 'Deshar',
    recommendedLevel: 24,
    shortTip: null,
  },
  {
    act: 2,
    name: 'Spires of Deshar',
    recommendedLevel: 25,
    shortTip: null,
  },
  {
    act: 2,
    name: 'Dreadnought',
    recommendedLevel: 26,
    shortTip: null,
    aliases: ['The Dreadnought', 'Dreadnought Vanguard', 'The Dreadnought Vanguard'],
  },
  {
    act: 3,
    name: 'The Azak Bog',
    recommendedLevel: null,
    shortTip: 'reset at the checkpoint to farm',
    aliases: ['Azak Bog'],
  },
  {
    act: 4,
    name: 'Isle of Kin',
    recommendedLevel: 41,
    shortTip: null,
  },
  {
    act: 4,
    name: 'The Excavation',
    recommendedLevel: 46,
    shortTip: null,
    aliases: ['Excavation'],
  },
];

const RECOMMENDATIONS_BY_NAME = new Map<string, CampaignAreaRecommendation>(
  RECOMMENDED_XP_AREAS.flatMap((area) => {
    const recommendation: CampaignAreaRecommendation = {
      act: area.act,
      name: area.name,
      recommendedLevel: area.recommendedLevel,
      shortTip: area.shortTip,
    };
    return [area.name, ...(area.aliases ?? [])].map((name) => [
      normalizeAreaName(name),
      recommendation,
    ]);
  }),
);

export function getCampaignAreaRecommendation(
  areaName: string | null | undefined,
): CampaignAreaRecommendation | null {
  if (!areaName?.trim()) {
    return null;
  }
  return RECOMMENDATIONS_BY_NAME.get(normalizeAreaName(areaName)) ?? null;
}

export function formatRecommendedLevel(level: number): string {
  return Number.isInteger(level) ? String(level) : level.toFixed(1);
}

export function formatCampaignAreaHint(
  recommendation: CampaignAreaRecommendation,
): string {
  const details: string[] = ['Great XP area'];
  if (recommendation.recommendedLevel !== null) {
    details.push(
      `Recommended Lv ${formatRecommendedLevel(recommendation.recommendedLevel)}`,
    );
  } else {
    details.push(`Act ${recommendation.act}`);
  }
  if (recommendation.shortTip) {
    details.push(recommendation.shortTip);
  }
  return details.join(' · ');
}
