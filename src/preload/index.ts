import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '@shared/ipc';
import type {
  AppSnapshot,
  TrackerSettingsPatch,
  WindowApi,
} from '@shared/types';

const api: WindowApi = {
  getSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.getSnapshot),
  updateSettings: (patch: TrackerSettingsPatch) =>
    ipcRenderer.invoke(IPC_CHANNELS.updateSettings, patch),
  selectClientLog: () => ipcRenderer.invoke(IPC_CHANNELS.selectClientLog),
  resetOverlayPosition: () =>
    ipcRenderer.invoke(IPC_CHANNELS.resetOverlayPosition),
  toggleClickThrough: () =>
    ipcRenderer.invoke(IPC_CHANNELS.toggleClickThrough),
  toggleTimer: () => ipcRenderer.invoke(IPC_CHANNELS.toggleTimer),
  resetTimer: () => ipcRenderer.invoke(IPC_CHANNELS.resetTimer),
  openSettings: () => ipcRenderer.send(IPC_CHANNELS.openSettings),
  closeSettings: () => ipcRenderer.send(IPC_CHANNELS.closeSettings),
  quitApplication: () => ipcRenderer.send(IPC_CHANNELS.quitApplication),
  onSnapshot: (listener: (snapshot: AppSnapshot) => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      snapshot: AppSnapshot,
    ): void => listener(snapshot);
    ipcRenderer.on(IPC_CHANNELS.snapshotChanged, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.snapshotChanged, handler);
  },
};

contextBridge.exposeInMainWorld('exileApi', api);
