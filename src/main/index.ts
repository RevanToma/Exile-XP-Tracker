import { app, dialog } from 'electron';
import { ExileXpApplication } from './application';

const hasSingleInstanceLock = app.requestSingleInstanceLock();
let exileApplication: ExileXpApplication | null = null;

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    void exileApplication?.showSettings();
  });

  app.whenReady().then(async () => {
    exileApplication = new ExileXpApplication();
    try {
      await exileApplication.initialize();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'The application could not start.';
      dialog.showErrorBox('Exile XP Tracker', message);
      console.error('[Exile XP Tracker startup]', error);
      app.quit();
    }
  });

  app.on('before-quit', () => {
    exileApplication?.shutdown();
  });

  app.on('window-all-closed', () => {
    // The tray and overlay intentionally keep the Windows companion running.
  });
}
