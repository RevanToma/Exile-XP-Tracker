import { isCampaignLevel } from '@shared/xp';

export type ParsedLogEvent =
  | {
      type: 'character-level';
      characterName: string;
      level: number;
    }
  | {
      type: 'area-generation';
      areaId: string;
      level: number;
      displayName: string | null;
    }
  | {
      type: 'area-entered';
      displayName: string;
    }
  | {
      type: 'session-reset';
    };

export interface LogParserOptions {
  characterName?: string | null;
}

const CLIENT_PAYLOAD_PATTERN =
  /\[(?:\w+\s+)?Client\s+\d+\]\s*:?\s*(.*?)\s*$/i;
const LEVEL_PATTERNS = [
  /^(.*?)\s+\([^)]+\)\s+is now level\s+(\d{1,3})\s*[.!]?\s*$/i,
  /^(.*?)\s+has reached level\s+(\d{1,3})\s*[.!]?\s*$/i,
];
const AREA_GENERATION_PATTERN =
  /\bGenerating level\s+(\d{1,3})\s+area\s+"([^"]+)"(?:\s+(?:named|with name)\s+"([^"]+)"|\s+\("([^"]+)"\))?/i;
const AREA_ENTER_PATTERNS = [
  /^\[SCENE\]\s+Set Source\s+\[(.+?)]\s*$/i,
  /^You have entered\s+["“]?(.+?)["”]?[.!]?\s*$/i,
  /^Entering area\s+["“]?(.+?)["”]?[.!]?\s*$/i,
];
const SESSION_RESET_PATTERN =
  /(?:\*{5}\s*LOG FILE OPENING\s*\*{5}|Async connecting to \S*login\S*|Connected to \S*login\S*|Abnormal disconnect)/i;

function payloadFrom(line: string): string {
  const payload = line.match(CLIENT_PAYLOAD_PATTERN);
  return (payload?.[1] ?? line).trim();
}

function normalizeCharacterName(name: string): string {
  return name.trim().replace(/^["“]|["”]$/g, '');
}

function parseAreaGeneration(payload: string): ParsedLogEvent | null {
  const match = payload.match(AREA_GENERATION_PATTERN);
  if (!match) {
    return null;
  }

  const level = Number(match[1]);
  if (!isCampaignLevel(level) || !match[2].trim()) {
    return null;
  }

  return {
    type: 'area-generation',
    level,
    areaId: match[2].trim(),
    displayName: match[3]?.trim() || match[4]?.trim() || null,
  };
}

function parseCharacterLevel(
  payload: string,
  configuredName: string | null | undefined,
): ParsedLogEvent | null {
  if (!configuredName?.trim()) {
    return null;
  }

  for (const pattern of LEVEL_PATTERNS) {
    const match = payload.match(pattern);
    if (!match) {
      continue;
    }

    const characterName = normalizeCharacterName(match[1]);
    const level = Number(match[2]);
    if (
      !characterName ||
      characterName.localeCompare(configuredName.trim(), undefined, {
        sensitivity: 'accent',
      }) !== 0 ||
      !isCampaignLevel(level)
    ) {
      return null;
    }

    return {
      type: 'character-level',
      characterName,
      level,
    };
  }

  return null;
}

function parseEnteredArea(payload: string): ParsedLogEvent | null {
  for (const pattern of AREA_ENTER_PATTERNS) {
    const match = payload.match(pattern);
    if (!match) {
      continue;
    }

    const displayName = match[1].trim().replace(/^["“]|["”]$/g, '');
    if (displayName) {
      return {
        type: 'area-entered',
        displayName,
      };
    }
  }

  return null;
}

export function parseLogLine(
  line: string,
  options: LogParserOptions = {},
): ParsedLogEvent | null {
  if (typeof line !== 'string' || !line.trim()) {
    return null;
  }

  const payload = payloadFrom(line);
  if (SESSION_RESET_PATTERN.test(payload)) {
    return { type: 'session-reset' };
  }
  return (
    parseAreaGeneration(payload) ??
    parseCharacterLevel(payload, options.characterName) ??
    parseEnteredArea(payload)
  );
}
