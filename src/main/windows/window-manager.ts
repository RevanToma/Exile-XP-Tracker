import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeImage,
  screen,
  Tray,
  type BrowserWindowConstructorOptions,
} from 'electron';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IPC_CHANNELS } from '@shared/ipc';
import type {
  AppSnapshot,
  OverlayBounds,
  SelectLogResult,
  TrackerSettings,
} from '@shared/types';

export interface WindowManagerCallbacks {
  onOverlayBounds(bounds: OverlayBounds): void;
  onToggleClickThrough(): void;
  onOpenSettings(): void;
  onQuit(): void;
}

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const preloadPath = join(currentDirectory, '../preload/index.cjs');
const rendererPath = join(currentDirectory, '../renderer/index.html');
const COMPACT_SIZE = { width: 300, height: 96 };
const DETAILED_SIZE = { width: 360, height: 292 };
const COMPACT_MIN_SIZE = { width: 240, height: 80 };
const COMPACT_MAX_SIZE = { width: 420, height: 128 };
const DETAILED_MIN_SIZE = { width: 280, height: 180 };

function trayIcon(): Electron.NativeImage {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="7" fill="#11100d"/>
      <path d="M16 4 28 11 24 25 16 29 8 25 4 11Z" fill="#191610" stroke="#c59b52" stroke-width="2"/>
      <path d="m11 10 5 4 5-4 3 12H8Z" fill="none" stroke="#d6ad61" stroke-width="2"/>
    </svg>`;
  return nativeImage
    .createFromDataURL(
      `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
    )
    .resize({ width: 16, height: 16 });
}

export class WindowManager {
  private overlayWindow: BrowserWindow | null = null;
  private settingsWindow: BrowserWindow | null = null;
  private tray: Tray | null = null;
  private boundsSaveTimer: NodeJS.Timeout | null = null;
  private settings: TrackerSettings;

  constructor(
    settings: TrackerSettings,
    private readonly callbacks: WindowManagerCallbacks,
  ) {
    this.settings = structuredClone(settings);
  }

  async createWindows(): Promise<void> {
    this.createOverlayWindow();
    this.createTray();
    await this.loadRenderer(this.overlayWindow, 'overlay');
    this.overlayWindow?.showInactive();
  }

  async showSettings(): Promise<void> {
    if (!this.settingsWindow || this.settingsWindow.isDestroyed()) {
      this.createSettingsWindow();
      await this.loadRenderer(this.settingsWindow, 'settings');
    }
    this.settingsWindow?.show();
    this.settingsWindow?.focus();
  }

  closeSettings(): void {
    this.settingsWindow?.close();
  }

  applySettings(settings: TrackerSettings): void {
    const previous = this.settings;
    this.settings = structuredClone(settings);
    const overlay = this.overlayWindow;
    if (!overlay || overlay.isDestroyed()) {
      return;
    }

    if (
      previous.overlayOpacity !== settings.overlayOpacity ||
      overlay.getOpacity() !== settings.overlayOpacity
    ) {
      overlay.setOpacity(settings.overlayOpacity);
    }
    if (
      previous.clickThrough !== settings.clickThrough ||
      !settings.clickThrough
    ) {
      overlay.setIgnoreMouseEvents(settings.clickThrough, { forward: true });
    }
    if (previous.compactMode !== settings.compactMode) {
      const compact = settings.compactMode;
      overlay.setMinimumSize(
        compact ? COMPACT_MIN_SIZE.width : DETAILED_MIN_SIZE.width,
        compact ? COMPACT_MIN_SIZE.height : DETAILED_MIN_SIZE.height,
      );
      overlay.setMaximumSize(
        compact ? COMPACT_MAX_SIZE.width : 900,
        compact ? COMPACT_MAX_SIZE.height : 900,
      );
      const current = overlay.getBounds();
      const size = compact ? COMPACT_SIZE : DETAILED_SIZE;
      overlay.setBounds(
        this.constrainBounds({
          ...current,
          width: size.width,
          height: size.height,
        }),
      );
    } else if (
      settings.overlayBounds &&
      !this.boundsEqual(previous.overlayBounds, settings.overlayBounds)
    ) {
      overlay.setBounds(this.constrainBounds(settings.overlayBounds));
    }
    this.refreshTrayMenu();
  }

  broadcast(snapshot: AppSnapshot): void {
    for (const window of [this.overlayWindow, this.settingsWindow]) {
      if (window && !window.isDestroyed()) {
        window.webContents.send(IPC_CHANNELS.snapshotChanged, snapshot);
      }
    }
  }

  resetOverlayPosition(): OverlayBounds {
    const bounds = this.defaultOverlayBounds();
    this.overlayWindow?.setBounds(bounds);
    this.callbacks.onOverlayBounds(bounds);
    return bounds;
  }

  async selectClientLog(): Promise<SelectLogResult> {
    const options = {
      title: 'Select Path of Exile 2 Client.txt',
      defaultPath: 'C:\\Program Files (x86)\\Grinding Gear Games',
      properties: ['openFile', 'showHiddenFiles'] as Array<
        'openFile' | 'showHiddenFiles'
      >,
      filters: [{ name: 'PoE 2 Client log', extensions: ['txt'] }],
    };
    const parent = this.settingsWindow ?? this.overlayWindow;
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);

    return {
      canceled: result.canceled,
      path: result.canceled ? null : result.filePaths[0] ?? null,
    };
  }

  destroy(): void {
    if (this.boundsSaveTimer) {
      clearTimeout(this.boundsSaveTimer);
      this.boundsSaveTimer = null;
    }
    this.tray?.destroy();
    this.tray = null;
    this.settingsWindow?.destroy();
    this.overlayWindow?.destroy();
  }

  private createOverlayWindow(): void {
    const bounds = this.constrainBounds(
      this.settings.overlayBounds ?? this.defaultOverlayBounds(),
    );
    const options: BrowserWindowConstructorOptions = {
      ...bounds,
      title: 'Exile XP Tracker',
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      resizable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      show: false,
      minWidth: this.settings.compactMode
        ? COMPACT_MIN_SIZE.width
        : DETAILED_MIN_SIZE.width,
      minHeight: this.settings.compactMode
        ? COMPACT_MIN_SIZE.height
        : DETAILED_MIN_SIZE.height,
      maxWidth: this.settings.compactMode ? COMPACT_MAX_SIZE.width : 900,
      maxHeight: this.settings.compactMode ? COMPACT_MAX_SIZE.height : 900,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    };
    this.overlayWindow = new BrowserWindow(options);
    this.configureRendererSecurity(this.overlayWindow);
    this.overlayWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    this.overlayWindow.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
    });
    this.overlayWindow.setOpacity(this.settings.overlayOpacity);
    this.overlayWindow.setIgnoreMouseEvents(this.settings.clickThrough, {
      forward: true,
    });
    this.overlayWindow.on('move', () => this.scheduleBoundsSave());
    this.overlayWindow.on('resize', () => this.scheduleBoundsSave());
    this.overlayWindow.on('closed', () => {
      this.overlayWindow = null;
      if (this.tray) {
        this.tray.setToolTip('Exile XP Tracker');
      }
    });
    if (
      !this.settings.overlayBounds ||
      !this.boundsEqual(this.settings.overlayBounds, bounds)
    ) {
      this.callbacks.onOverlayBounds(bounds);
    }
  }

  private createSettingsWindow(): void {
    this.settingsWindow = new BrowserWindow({
      width: 620,
      height: 820,
      minWidth: 540,
      minHeight: 640,
      title: 'Exile XP Tracker Settings',
      backgroundColor: '#0c0b09',
      autoHideMenuBar: true,
      show: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    this.configureRendererSecurity(this.settingsWindow);
    this.settingsWindow.on('closed', () => {
      this.settingsWindow = null;
    });
  }

  private async loadRenderer(
    window: BrowserWindow | null,
    view: 'overlay' | 'settings',
  ): Promise<void> {
    if (!window) {
      return;
    }

    const developmentUrl = process.env.ELECTRON_RENDERER_URL;
    if (!app.isPackaged && developmentUrl) {
      const url = new URL(developmentUrl);
      url.searchParams.set('view', view);
      await window.loadURL(url.toString());
      return;
    }

    await window.loadFile(rendererPath, {
      query: { view },
    });
  }

  private configureRendererSecurity(window: BrowserWindow): void {
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    if (!app.isPackaged) {
      window.webContents.on(
        'console-message',
        (_event, level, message, line, sourceId) => {
          const levelName = ['verbose', 'info', 'warning', 'error'][level];
          console[level === 3 ? 'error' : 'log'](
            `[renderer:${levelName}] ${message} (${sourceId}:${line})`,
          );
        },
      );
      window.webContents.on(
        'did-fail-load',
        (_event, code, description, validatedUrl) => {
          console.error(
            `[renderer] Failed to load ${validatedUrl}: ${description} (${code})`,
          );
        },
      );
    }
  }

  private createTray(): void {
    this.tray = new Tray(trayIcon());
    this.tray.setToolTip('Exile XP Tracker');
    this.tray.on('click', () => this.callbacks.onOpenSettings());
    this.refreshTrayMenu();
  }

  private refreshTrayMenu(): void {
    if (!this.tray) {
      return;
    }
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: 'Exile XP Tracker',
          enabled: false,
        },
        { type: 'separator' },
        {
          label: 'Settings…',
          click: () => this.callbacks.onOpenSettings(),
        },
        {
          label: 'Click-through mode',
          type: 'checkbox',
          checked: this.settings.clickThrough,
          click: () => this.callbacks.onToggleClickThrough(),
        },
        { type: 'separator' },
        {
          label: 'Quit',
          click: () => this.callbacks.onQuit(),
        },
      ]),
    );
  }

  private scheduleBoundsSave(): void {
    if (this.boundsSaveTimer) {
      clearTimeout(this.boundsSaveTimer);
    }
    this.boundsSaveTimer = setTimeout(() => {
      this.boundsSaveTimer = null;
      const overlay = this.overlayWindow;
      if (!overlay || overlay.isDestroyed()) {
        return;
      }
      const bounds = overlay.getBounds();
      this.callbacks.onOverlayBounds({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      });
    }, 250);
    this.boundsSaveTimer.unref?.();
  }

  private defaultOverlayBounds(): OverlayBounds {
    const area = screen.getPrimaryDisplay().workArea;
    const { width, height } = this.settings.compactMode
      ? COMPACT_SIZE
      : DETAILED_SIZE;
    return {
      x: area.x + area.width - width - 18,
      y: area.y + 18,
      width,
      height,
    };
  }

  private constrainBounds(bounds: OverlayBounds): OverlayBounds {
    const compact = this.settings.compactMode;
    const isOldDetailedBounds =
      compact && bounds.height > COMPACT_MAX_SIZE.height;
    const migratedBounds = isOldDetailedBounds
      ? {
          ...bounds,
          width: Math.min(bounds.width, COMPACT_SIZE.width),
          height: COMPACT_SIZE.height,
        }
      : bounds;
    const requested = {
      x: migratedBounds.x,
      y: migratedBounds.y,
      width: Math.max(
        compact ? COMPACT_MIN_SIZE.width : DETAILED_MIN_SIZE.width,
        Math.min(
          migratedBounds.width,
          compact ? COMPACT_MAX_SIZE.width : 900,
        ),
      ),
      height: Math.max(
        compact ? COMPACT_MIN_SIZE.height : DETAILED_MIN_SIZE.height,
        Math.min(
          migratedBounds.height,
          compact ? COMPACT_MAX_SIZE.height : 900,
        ),
      ),
    };
    const display = screen.getDisplayMatching(requested);
    const area = display.workArea;
    const width = Math.min(requested.width, area.width);
    const height = Math.min(requested.height, area.height);
    return {
      x: Math.max(area.x, Math.min(requested.x, area.x + area.width - width)),
      y: Math.max(area.y, Math.min(requested.y, area.y + area.height - height)),
      width,
      height,
    };
  }

  private boundsEqual(
    left: OverlayBounds | null,
    right: OverlayBounds | null,
  ): boolean {
    return (
      left === right ||
      (!!left &&
        !!right &&
        left.x === right.x &&
        left.y === right.y &&
        left.width === right.width &&
        left.height === right.height)
    );
  }
}
