import { globalShortcut } from 'electron';
import type { KeyboardShortcuts } from '@shared/types';

export interface ShortcutActions {
  toggleClickThrough(): void;
  openSettings(): void;
}

export class ShortcutManager {
  private registered: KeyboardShortcuts | null = null;
  private actions: ShortcutActions | null = null;

  apply(shortcuts: KeyboardShortcuts, actions: ShortcutActions): void {
    if (
      this.registered?.toggleClickThrough === shortcuts.toggleClickThrough &&
      this.registered?.openSettings === shortcuts.openSettings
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
    if (
      !globalShortcut.register(shortcuts.toggleClickThrough, actions.toggleClickThrough)
    ) {
      throw new Error(
        `The shortcut "${shortcuts.toggleClickThrough}" could not be registered. It may already be in use.`,
      );
    }

    if (!globalShortcut.register(shortcuts.openSettings, actions.openSettings)) {
      throw new Error(
        `The shortcut "${shortcuts.openSettings}" could not be registered. It may already be in use.`,
      );
    }
  }
}
