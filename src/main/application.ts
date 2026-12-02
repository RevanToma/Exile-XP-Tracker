import {
  app,
  dialog,
  ipcMain,
  Menu,
  session,
  type IpcMainInvokeEvent,
} from 'electron';
import { IPC_CHANNELS } from '@shared/ipc';
import type {
  AppSnapshot,
  OverlayBounds,
  SelectLogResult,
  TrackerSettings,
  TrackerSettingsPatch,
} from '@shared/types';
import { SettingsStore } from '@main/settings/settings-store';
import { ShortcutManager } from '@main/shortcuts/shortcut-manager';
import { TrackerService } from '@main/services/tracker-service';
import { WindowManager } from '@main/windows/window-manager';

export class ExileXpApplication {
  private readonly settingsStore = new SettingsStore();
  private readonly shortcutManager = new ShortcutManager();
  private readonly trackerService: TrackerService;
  private readonly windowManager: WindowManager;
  private initialized = false;

  constructor() {
    this.windowManager = new WindowManager(this.settingsStore.get(), {
      onOverlayBounds: (bounds) => this.saveOverlayBounds(bounds),
      onToggleClickThrough: () => this.runSafely(this.toggleClickThrough()),
      onOpenSettings: () => this.runSafely(this.windowManager.showSettings()),
      onQuit: () => app.quit(),
    });
    this.trackerService = new TrackerService(
      this.settingsStore,
      (snapshot) => this.windowManager.broadcast(snapshot),
    );
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    Menu.setApplicationMenu(null);
    this.configurePermissions();
    this.registerIpc();
    await this.windowManager.createWindows();
    try {
      this.applyGlobalShortcuts(this.settingsStore.get());
    } catch (error) {
      const message =
        error instanceof Error
          ? `${error.message} The app will continue without shortcuts until you change them in Settings.`
          : 'Keyboard shortcuts could not be registered. The app will continue without them.';
      dialog.showErrorBox('Shortcut unavailable', message);
      console.error('[Exile XP Tracker shortcuts]', error);
    }
    await this.trackerService.initialize();
    if (this.trackerService.getSnapshot().tracking.mode === 'missing') {
      await this.windowManager.showSettings();
    }
  }

  async showSettings(): Promise<void> {
    await this.windowManager.showSettings();
  }

  shutdown(): void {
    this.trackerService.shutdown();
    this.shortcutManager.unregisterAll();
    this.windowManager.destroy();
  }

  private registerIpc(): void {
    ipcMain.handle(
      IPC_CHANNELS.getSnapshot,
      (_event: IpcMainInvokeEvent): AppSnapshot => this.trackerService.getSnapshot(),
    );
    ipcMain.handle(
      IPC_CHANNELS.updateSettings,
      (
        _event: IpcMainInvokeEvent,
        patch: TrackerSettingsPatch,
      ): Promise<AppSnapshot> => this.updateSettings(patch),
    );
    ipcMain.handle(
      IPC_CHANNELS.selectClientLog,
      async (): Promise<SelectLogResult> => {
        const result = await this.windowManager.selectClientLog();
        if (result.path) {
          await this.updateSettings({ clientLogPath: result.path });
        }
        return result;
      },
    );
    ipcMain.handle(
      IPC_CHANNELS.resetOverlayPosition,
      (): AppSnapshot => {
        const bounds = this.windowManager.resetOverlayPosition();
        const settings = this.settingsStore.update({ overlayBounds: bounds });
        this.windowManager.applySettings(settings);
        this.trackerService.getSnapshot();
        this.publish();
        return this.trackerService.getSnapshot();
      },
    );
    ipcMain.handle(
      IPC_CHANNELS.toggleClickThrough,
      (): Promise<AppSnapshot> => this.toggleClickThrough(),
    );
    ipcMain.handle(
      IPC_CHANNELS.toggleTimer,
      (): AppSnapshot => this.trackerService.toggleTimer(),
    );
    ipcMain.handle(
      IPC_CHANNELS.resetTimer,
      (): AppSnapshot => this.trackerService.resetTimer(),
    );
    ipcMain.on(IPC_CHANNELS.openSettings, () => {
      this.runSafely(this.showSettings());
    });
    ipcMain.on(IPC_CHANNELS.closeSettings, () => {
      this.windowManager.closeSettings();
    });
    ipcMain.on(IPC_CHANNELS.quitApplication, () => app.quit());
  }

  private async updateSettings(
    patch: TrackerSettingsPatch,
  ): Promise<AppSnapshot> {
    const previous = this.settingsStore.get();
    const next = this.settingsStore.preview(patch);
    this.applyGlobalShortcuts(next);
    this.settingsStore.save(next);
    await this.trackerService.applySettings(previous, next);
    this.windowManager.applySettings(this.settingsStore.get());
    this.publish();
    return this.trackerService.getSnapshot();
  }

  private async toggleClickThrough(): Promise<AppSnapshot> {
    const current = this.settingsStore.get();
    return this.updateSettings({
      clickThrough: !current.clickThrough,
    });
  }

  private applyGlobalShortcuts(settings: TrackerSettings): void {
    this.shortcutManager.apply(settings.keyboardShortcuts, {
      toggleClickThrough: () => this.runSafely(this.toggleClickThrough()),
      openSettings: () => this.runSafely(this.showSettings()),
      startTimer: () => {
        this.trackerService.startTimer();
      },
      pauseTimer: () => {
        this.trackerService.pauseTimer();
      },
      resetTimer: () => {
        this.trackerService.resetTimer();
      },
    });
  }

  private saveOverlayBounds(bounds: OverlayBounds): void {
    const settings = this.settingsStore.update({ overlayBounds: bounds });
    this.windowManager.applySettings(settings);
    this.publish();
  }

  private publish(): void {
    this.windowManager.broadcast(this.trackerService.getSnapshot());
  }

  private configurePermissions(): void {
    session.defaultSession.setPermissionRequestHandler(
      (_webContents, _permission, callback) => callback(false),
    );
    session.defaultSession.setPermissionCheckHandler(
      () => false,
    );
  }

  private runSafely(operation: Promise<unknown>): void {
    void operation.catch((error: unknown) => {
      const message =
        error instanceof Error ? error.message : 'The operation failed unexpectedly.';
      dialog.showErrorBox('Exile XP Tracker', message);
      console.error('[Exile XP Tracker]', error);
    });
  }
}
