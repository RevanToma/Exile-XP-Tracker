export const IPC_CHANNELS = {
  getSnapshot: 'tracker:get-snapshot',
  updateSettings: 'tracker:update-settings',
  selectClientLog: 'tracker:select-client-log',
  resetOverlayPosition: 'tracker:reset-overlay-position',
  toggleClickThrough: 'tracker:toggle-click-through',
  toggleTimer: 'tracker:toggle-timer',
  resetTimer: 'tracker:reset-timer',
  openSettings: 'tracker:open-settings',
  closeSettings: 'tracker:close-settings',
  quitApplication: 'tracker:quit-application',
  snapshotChanged: 'tracker:snapshot-changed',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];
