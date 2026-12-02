import { findClientLogPath } from '@main/log/client-log-path';
import { parseLogLine } from '@main/log/log-parser';
import { LogWatcher } from '@main/log/log-watcher';
import type { SettingsStore } from '@main/settings/settings-store';
import { TimerService } from '@main/services/timer-service';
import type {
  AppSnapshot,
  TrackerSettings,
  TrackingStatus,
  ValueSource,
} from '@shared/types';
import { calculateXpEstimate } from '@shared/xp';

const DEMO_LOG_LINES = [
  '2026/12/02 11:00:00 000000001 000001 [INFO Client 1234] : DemoExile (Witchhunter) is now level 15',
  '2026/12/02 11:00:01 000000002 000001 [DEBUG Client 1234] Generating level 18 area "G1_4_1" with seed 123456',
  '2026/12/02 11:00:01 000000003 000001 [DEBUG Client 1234] [SCENE] Set Source [The Red Vale]',
  '2026/12/02 11:00:20 000000004 000001 [DEBUG Client 1234] Generating level 27 area "G2_8_2" with seed 654321',
  '2026/12/02 11:00:20 000000005 000001 [DEBUG Client 1234] [SCENE] Set Source [The Dreadnought]',
  '2026/12/02 11:00:40 000000006 000001 [INFO Client 1234] : DemoExile (Witchhunter) is now level 16',
] as const;

type SnapshotListener = (snapshot: AppSnapshot) => void;

export class TrackerService {
  private readonly timerService: TimerService;
  private watcher: LogWatcher | null = null;
  private demoTimer: NodeJS.Timeout | null = null;
  private demoIndex = 0;
  private detectedCharacterLevel: number | null = null;
  private detectedZoneLevel: number | null = null;
  private zoneName: string | null = null;
  private areaId: string | null = null;
  private updatedAt: number | null = null;
  private status: TrackingStatus = {
    mode: 'searching',
    message: 'Searching for Client.txt…',
    logPath: null,
    lastEventAt: null,
    watcherOffset: null,
    parsedEventCount: 0,
    error: null,
  };

  constructor(
    private readonly settingsStore: SettingsStore,
    private readonly onSnapshot: SnapshotListener,
  ) {
    this.timerService = new TimerService(() => this.publish());
  }

  async initialize(): Promise<void> {
    const settings = this.settingsStore.get();
    if (settings.demoMode) {
      this.startDemoMode();
      return;
    }
    await this.restartTracking(settings);
  }

  async applySettings(
    previous: TrackerSettings,
    next: TrackerSettings,
  ): Promise<void> {
    if (previous.characterName !== next.characterName) {
      this.detectedCharacterLevel = null;
      this.updatedAt = Date.now();
    }

    if (previous.demoMode !== next.demoMode) {
      if (next.demoMode) {
        this.startDemoMode();
        return;
      }
      this.stopDemoMode();
      this.clearDetectedValues();
      await this.restartTracking(next);
      return;
    }

    if (!next.demoMode && previous.clientLogPath !== next.clientLogPath) {
      this.clearDetectedValues();
      await this.restartTracking(next);
      return;
    }

    this.publish();
  }

  getSnapshot(): AppSnapshot {
    const settings = this.settingsStore.get();
    const characterLevel =
      settings.manualCharacterLevel ?? this.detectedCharacterLevel;
    const characterLevelSource: ValueSource | null =
      characterLevel === null
        ? null
        : settings.manualCharacterLevel !== null
          ? 'manual'
          : 'log';
    const zoneLevel = settings.manualZoneLevel ?? this.detectedZoneLevel;
    const zoneLevelSource: ValueSource | null =
      zoneLevel === null
        ? null
        : settings.manualZoneLevel !== null
          ? 'manual'
          : 'log';

    return {
      settings,
      tracking: structuredClone(this.status),
      timer: this.timerService.getState(),
      state: {
        characterLevel,
        characterLevelSource,
        detectedCharacterLevel: this.detectedCharacterLevel,
        zoneLevel,
        zoneLevelSource,
        detectedZoneLevel: this.detectedZoneLevel,
        zoneName: this.zoneName,
        areaId: this.areaId,
        updatedAt: this.updatedAt,
        xp: calculateXpEstimate(characterLevel, zoneLevel, {
          applyThresholdWhenOverleveled:
            settings.applyThresholdWhenOverleveled,
        }),
      },
    };
  }

  shutdown(): void {
    this.watcher?.stop();
    this.watcher = null;
    this.stopDemoMode();
    this.timerService.shutdown();
  }

  toggleTimer(): AppSnapshot {
    this.timerService.toggle();
    return this.getSnapshot();
  }

  startTimer(): AppSnapshot {
    this.timerService.start();
    return this.getSnapshot();
  }

  pauseTimer(): AppSnapshot {
    this.timerService.pause();
    return this.getSnapshot();
  }

  resetTimer(): AppSnapshot {
    this.timerService.reset();
    return this.getSnapshot();
  }

  private async restartTracking(settings: TrackerSettings): Promise<void> {
    this.watcher?.stop();
    this.watcher = null;
    const requestedPath = settings.clientLogPath || null;
    this.status = {
      ...this.status,
      mode: 'searching',
      message: 'Searching for Client.txt…',
      logPath: requestedPath,
      watcherOffset: null,
      error: null,
    };
    this.publish();

    const resolvedPath = await findClientLogPath(settings.clientLogPath);
    if (!resolvedPath) {
      this.status = {
        ...this.status,
        mode: 'missing',
        message:
          'Client.txt was not found. Select its location in Settings.',
        logPath: requestedPath,
        watcherOffset: null,
        error: null,
      };
      this.publish();
      return;
    }

    if (settings.clientLogPath !== resolvedPath) {
      this.settingsStore.save({
        ...this.settingsStore.get(),
        clientLogPath: resolvedPath,
      });
    }

    this.status = {
      ...this.status,
      mode: 'searching',
      message: 'Opening Client.txt…',
      logPath: resolvedPath,
      watcherOffset: 0,
      error: null,
    };
    this.watcher = new LogWatcher(resolvedPath, {
      onLine: (line) => this.handleLogLine(line),
      onConnected: ({ offset, size }) => {
        this.status = {
          ...this.status,
          mode: 'connected',
          message: 'Watching Client.txt',
          logPath: resolvedPath,
          watcherOffset: offset,
          error: null,
        };
        this.publish();
      },
      onMissing: () => {
        if (this.status.mode !== 'missing') {
          this.status = {
            ...this.status,
            mode: 'missing',
            message: 'Waiting for Client.txt to reappear…',
            logPath: resolvedPath,
            watcherOffset: null,
            error: null,
          };
          this.publish();
        }
      },
      onError: (error) => {
        this.status = {
          ...this.status,
          mode: 'error',
          message: 'The log watcher needs attention.',
          logPath: resolvedPath,
          error: error.message,
        };
        this.publish();
      },
      onPosition: ({ offset }) => {
        if (
          this.status.mode === 'connected' &&
          this.status.watcherOffset === offset
        ) {
          return;
        }
        this.status = {
          ...this.status,
          mode: 'connected',
          message: 'Watching Client.txt',
          logPath: resolvedPath,
          watcherOffset: offset,
          error: null,
        };
        this.publish();
      },
    });
    this.watcher.start();
    this.publish();
  }

  private handleLogLine(line: string, demo = false): void {
    const settings = this.settingsStore.get();
    const event = parseLogLine(line, {
      characterName: demo ? 'DemoExile' : settings.characterName,
    });
    if (!event) {
      return;
    }

    if (event.type === 'character-level') {
      this.detectedCharacterLevel = event.level;
    } else if (event.type === 'area-generation') {
      this.detectedZoneLevel = event.level;
      this.areaId = event.areaId;
      this.zoneName = event.displayName ?? event.areaId;
    } else if (event.type === 'area-entered') {
      this.zoneName = event.displayName;
    } else {
      this.clearDetectedValues();
      this.status = {
        ...this.status,
        mode: demo ? 'demo' : this.status.mode,
        parsedEventCount: this.status.parsedEventCount + 1,
        lastEventAt: Date.now(),
      };
      this.publish();
      return;
    }

    this.updatedAt = Date.now();
    this.status = {
      ...this.status,
      lastEventAt: this.updatedAt,
      parsedEventCount: this.status.parsedEventCount + 1,
    };
    this.publish();
  }

  private startDemoMode(): void {
    this.watcher?.stop();
    this.watcher = null;
    this.stopDemoTimer();
    this.clearDetectedValues();
    this.status = {
      mode: 'demo',
      message: 'Playing simulated Client.txt events',
      logPath: null,
      lastEventAt: Date.now(),
      watcherOffset: null,
      parsedEventCount: 0,
      error: null,
    };
    this.demoIndex = 0;

    for (; this.demoIndex < 3; this.demoIndex += 1) {
      this.handleLogLine(DEMO_LOG_LINES[this.demoIndex], true);
    }

    this.demoTimer = setInterval(() => {
      const line = DEMO_LOG_LINES[this.demoIndex % DEMO_LOG_LINES.length];
      this.handleLogLine(line, true);
      this.demoIndex = (this.demoIndex + 1) % DEMO_LOG_LINES.length;
    }, 2500);
    this.demoTimer.unref?.();
    this.publish();
  }

  private stopDemoMode(): void {
    this.stopDemoTimer();
    this.demoIndex = 0;
  }

  private stopDemoTimer(): void {
    if (this.demoTimer) {
      clearInterval(this.demoTimer);
      this.demoTimer = null;
    }
  }

  private clearDetectedValues(): void {
    this.detectedCharacterLevel = null;
    this.detectedZoneLevel = null;
    this.zoneName = null;
    this.areaId = null;
    this.updatedAt = null;
  }

  private publish(): void {
    this.onSnapshot(this.getSnapshot());
  }
}
