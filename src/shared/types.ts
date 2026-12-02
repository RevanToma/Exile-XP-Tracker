import type { XpEstimate } from './xp';

export const MIN_CAMPAIGN_LEVEL = 1;
export const MAX_CAMPAIGN_LEVEL = 65;

export type TrackingMode = 'searching' | 'connected' | 'missing' | 'error' | 'demo';
export type LevelDirection = 'underleveled' | 'overleveled' | 'matched';
export type ValueSource = 'log' | 'manual';
export type TimerStatus = 'idle' | 'running' | 'paused';

export interface OverlayBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface KeyboardShortcuts {
  toggleClickThrough: string;
  openSettings: string;
  startTimer: string;
  pauseTimer: string;
  resetTimer: string;
}

export interface TrackerSettings {
  clientLogPath: string;
  characterName: string;
  manualCharacterLevel: number | null;
  manualZoneLevel: number | null;
  compactMode: boolean;
  overlayOpacity: number;
  overlayScale: number;
  overlayBounds: OverlayBounds | null;
  clickThrough: boolean;
  applyThresholdWhenOverleveled: boolean;
  keyboardShortcuts: KeyboardShortcuts;
  debugMode: boolean;
  demoMode: boolean;
}

export interface TrackerSettingsPatch {
  clientLogPath?: string;
  characterName?: string;
  manualCharacterLevel?: number | null;
  manualZoneLevel?: number | null;
  compactMode?: boolean;
  overlayOpacity?: number;
  overlayScale?: number;
  overlayBounds?: OverlayBounds | null;
  clickThrough?: boolean;
  applyThresholdWhenOverleveled?: boolean;
  keyboardShortcuts?: Partial<KeyboardShortcuts>;
  debugMode?: boolean;
  demoMode?: boolean;
}

export interface TrackingStatus {
  mode: TrackingMode;
  message: string;
  logPath: string | null;
  lastEventAt: number | null;
  watcherOffset: number | null;
  parsedEventCount: number;
  error: string | null;
}

export interface TrackerState {
  characterLevel: number | null;
  characterLevelSource: ValueSource | null;
  detectedCharacterLevel: number | null;
  zoneLevel: number | null;
  zoneLevelSource: ValueSource | null;
  detectedZoneLevel: number | null;
  zoneName: string | null;
  areaId: string | null;
  updatedAt: number | null;
  xp: XpEstimate | null;
}

export interface TimerState {
  status: TimerStatus;
  elapsedMs: number;
  updatedAt: number;
}

export interface AppSnapshot {
  settings: TrackerSettings;
  state: TrackerState;
  tracking: TrackingStatus;
  timer: TimerState;
}

export interface SelectLogResult {
  path: string | null;
  canceled: boolean;
}

export interface WindowApi {
  getSnapshot(): Promise<AppSnapshot>;
  updateSettings(patch: TrackerSettingsPatch): Promise<AppSnapshot>;
  selectClientLog(): Promise<SelectLogResult>;
  resetOverlayPosition(): Promise<AppSnapshot>;
  toggleClickThrough(): Promise<AppSnapshot>;
  toggleTimer(): Promise<AppSnapshot>;
  resetTimer(): Promise<AppSnapshot>;
  openSettings(): void;
  closeSettings(): void;
  quitApplication(): void;
  onSnapshot(listener: (snapshot: AppSnapshot) => void): () => void;
}

declare global {
  interface Window {
    exileApi: WindowApi;
  }
}
