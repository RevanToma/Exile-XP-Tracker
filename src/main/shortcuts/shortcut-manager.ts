import { globalShortcut } from 'electron';
import type { KeyboardShortcuts } from '@shared/types';

export interface ShortcutActions {
  toggleClickThrough(): void;
  openSettings(): void;
  startTimer(): void;
  pauseTimer(): void;
  resetTimer(): void;
}

export class ShortcutManager {
  private registered: KeyboardShortcuts | null = null;
  private actions: ShortcutActions | null = null;

  apply(shortcuts: KeyboardShortcuts, actions: ShortcutActions): void {
    if (
      this.registered?.toggleClickThrough === shortcuts.toggleClickThrough &&
      this.registered?.openSettings === shortcuts.openSettings &&
      this.registered?.startTimer === shortcuts.startTimer &&
      this.registered?.pauseTimer === shortcuts.pauseTimer &&
      this.registered?.resetTimer === shortcuts.resetTimer
    ) {
      return;
    }

    const previous = this.registered;
    const previousActions = this.actions;
    globalShortcut.unregisterAll();

    try {
      this.registerPair(shortcuts, actions);
      this.registered = shortcuts;
      this.actions = actions;
    } catch (error) {
      globalShortcut.unregisterAll();
      if (previous && previousActions) {
        this.registerPair(previous, previousActions);
      }
      throw error;
    }
  }

  unregisterAll(): void {
    globalShortcut.unregisterAll();
    this.registered = null;
    this.actions = null;
  }

  private registerPair(
    shortcuts: KeyboardShortcuts,
    actions: ShortcutActions,
  ): void {
    const bindings: Array<[string, () => void]> = [
      [shortcuts.toggleClickThrough, actions.toggleClickThrough],
      [shortcuts.openSettings, actions.openSettings],
      [shortcuts.startTimer, actions.startTimer],
      [shortcuts.pauseTimer, actions.pauseTimer],
      [shortcuts.resetTimer, actions.resetTimer],
    ];

    for (const [accelerator, action] of bindings) {
      if (!globalShortcut.register(accelerator, action)) {
        throw new Error(
          `The shortcut "${accelerator}" could not be registered. It may already be in use.`,
        );
      }
    }
  }
}
