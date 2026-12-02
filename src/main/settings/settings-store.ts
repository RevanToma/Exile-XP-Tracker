import Store from 'electron-store';
import {
  type KeyboardShortcuts,
  MAX_CAMPAIGN_LEVEL,
  MIN_CAMPAIGN_LEVEL,
  type OverlayBounds,
  type TrackerSettings,
  type TrackerSettingsPatch,
} from '@shared/types';
import { normalizeClientLogPath } from '@main/log/client-log-path';
import { isCampaignLevel } from '@shared/xp';

interface SettingsData {
  settings: TrackerSettings;
}

export const DEFAULT_SETTINGS: TrackerSettings = {
  clientLogPath: '',
  characterName: '',
  manualCharacterLevel: null,
  manualZoneLevel: null,
  compactMode: true,
  overlayOpacity: 0.94,
  overlayScale: 1,
  overlayBounds: null,
  clickThrough: false,
  applyThresholdWhenOverleveled: true,
  keyboardShortcuts: {
    toggleClickThrough: 'CommandOrControl+Shift+X',
    openSettings: 'CommandOrControl+Shift+O',
    startTimer: 'Num1',
    pauseTimer: 'Num2',
    resetTimer: 'Num3',
  },
  debugMode: false,
  demoMode: false,
};

function requireNullableLevel(value: unknown, field: string): number | null {
  if (value === null) {
    return null;
  }
  if (!isCampaignLevel(value)) {
    throw new RangeError(
      `${field} must be an integer from ${MIN_CAMPAIGN_LEVEL} to ${MAX_CAMPAIGN_LEVEL}.`,
    );
  }
  return value;
}

function requireNumberInRange(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new RangeError(`${field} must be between ${minimum} and ${maximum}.`);
  }
  return value;
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new TypeError(`${field} must be true or false.`);
  }
  return value;
}

function requireString(
  value: unknown,
  field: string,
  maxLength: number,
): string {
  if (typeof value !== 'string') {
    throw new TypeError(`${field} must be text.`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new RangeError(`${field} must be ${maxLength} characters or fewer.`);
  }
  return normalized;
}

function mergeShortcuts(
  current: KeyboardShortcuts,
  patch: Partial<KeyboardShortcuts> | undefined,
): KeyboardShortcuts {
  const toggleClickThrough =
    patch?.toggleClickThrough === undefined
      ? current.toggleClickThrough
      : requireString(
          patch.toggleClickThrough,
          'Toggle click-through shortcut',
          64,
        );
  const openSettings =
    patch?.openSettings === undefined
      ? current.openSettings
      : requireString(patch.openSettings, 'Open settings shortcut', 64);
  const startTimer =
    patch?.startTimer === undefined
      ? current.startTimer
      : requireString(patch.startTimer, 'Start timer shortcut', 64);
  const pauseTimer =
    patch?.pauseTimer === undefined
      ? current.pauseTimer
      : requireString(patch.pauseTimer, 'Pause timer shortcut', 64);
  const resetTimer =
    patch?.resetTimer === undefined
      ? current.resetTimer
      : requireString(patch.resetTimer, 'Reset timer shortcut', 64);
  const merged: KeyboardShortcuts = {
    toggleClickThrough,
    openSettings,
    startTimer,
    pauseTimer,
    resetTimer,
  };

  if (Object.values(merged).some((shortcut) => !shortcut)) {
    throw new RangeError('Keyboard shortcuts cannot be empty.');
  }
  if (
    new Set(Object.values(merged).map((shortcut) => shortcut.toLowerCase())).size !==
    Object.values(merged).length
  ) {
    throw new RangeError('Keyboard shortcuts must be different.');
  }

  return merged;
}

function validateBounds(value: unknown): OverlayBounds | null {
  if (value === null) {
    return null;
  }
  if (
    typeof value !== 'object' ||
    !value ||
    !('x' in value) ||
    !('y' in value) ||
    !('width' in value) ||
    !('height' in value)
  ) {
    throw new TypeError('Overlay bounds are invalid.');
  }

  const bounds = value as OverlayBounds;
  if (
    ![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite) ||
    bounds.width < 240 ||
    bounds.height < 80
  ) {
    throw new RangeError('Overlay bounds are invalid.');
  }
  return {
    x: Math.round(bounds.x),
    y: Math.round(bounds.y),
    width: Math.round(bounds.width),
    height: Math.round(bounds.height),
  };
}

export class SettingsStore {
  private readonly store: Store<SettingsData>;

  constructor() {
    this.store = new Store<SettingsData>({
      name: 'settings',
      defaults: {
        settings: DEFAULT_SETTINGS,
      },
      clearInvalidConfig: true,
    });
  }

  get(): TrackerSettings {
    const stored = this.store.get('settings') as Partial<TrackerSettings>;
    return {
      ...structuredClone(DEFAULT_SETTINGS),
      ...structuredClone(stored),
      keyboardShortcuts: {
        ...DEFAULT_SETTINGS.keyboardShortcuts,
        ...stored.keyboardShortcuts,
      },
    };
  }

  preview(patch: TrackerSettingsPatch): TrackerSettings {
    const current = this.get();
    const merged: TrackerSettings = {
      ...current,
      ...patch,
      clientLogPath:
        patch.clientLogPath === undefined
          ? current.clientLogPath
          : normalizeClientLogPath(patch.clientLogPath),
      characterName:
        patch.characterName === undefined
          ? current.characterName
          : requireString(patch.characterName, 'Character name', 32),
      manualCharacterLevel:
        patch.manualCharacterLevel === undefined
          ? current.manualCharacterLevel
          : requireNullableLevel(
              patch.manualCharacterLevel,
              'Manual character level',
            ),
      manualZoneLevel:
        patch.manualZoneLevel === undefined
          ? current.manualZoneLevel
          : requireNullableLevel(patch.manualZoneLevel, 'Manual zone level'),
      compactMode:
        patch.compactMode === undefined
          ? current.compactMode
          : requireBoolean(patch.compactMode, 'Compact overlay mode'),
      overlayOpacity:
        patch.overlayOpacity === undefined
          ? current.overlayOpacity
          : requireNumberInRange(
              patch.overlayOpacity,
              'Overlay opacity',
              0.35,
              1,
            ),
      overlayScale:
        patch.overlayScale === undefined
          ? current.overlayScale
          : requireNumberInRange(patch.overlayScale, 'Overlay scale', 0.75, 1.5),
      overlayBounds:
        patch.overlayBounds === undefined
          ? current.overlayBounds
          : validateBounds(patch.overlayBounds),
      keyboardShortcuts: mergeShortcuts(
        current.keyboardShortcuts,
        patch.keyboardShortcuts,
      ),
    };

    return structuredClone(merged);
  }

  save(settings: TrackerSettings): void {
    this.store.set('settings', structuredClone(settings));
  }

  update(patch: TrackerSettingsPatch): TrackerSettings {
    const next = this.preview(patch);
    this.save(next);
    return next;
  }
}
