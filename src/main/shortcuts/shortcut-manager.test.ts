import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { KeyboardShortcuts } from '@shared/types';

const globalShortcut = vi.hoisted(() => ({
  register: vi.fn<(accelerator: string, callback: () => void) => boolean>(
    () => true,
  ),
  unregisterAll: vi.fn<() => void>(),
}));

vi.mock('electron', () => ({ globalShortcut }));

import {
  ShortcutManager,
  type ShortcutActions,
} from './shortcut-manager';

const shortcuts: KeyboardShortcuts = {
  toggleClickThrough: 'CommandOrControl+Shift+X',
  openSettings: 'CommandOrControl+Shift+O',
  startTimer: 'Num1',
  pauseTimer: 'Num2',
  resetTimer: 'Num3',
};

interface MockShortcutActions extends ShortcutActions {
  toggleClickThrough: Mock<() => void>;
  openSettings: Mock<() => void>;
  startTimer: Mock<() => void>;
  pauseTimer: Mock<() => void>;
  resetTimer: Mock<() => void>;
}

function actions(): MockShortcutActions {
  return {
    toggleClickThrough: vi.fn<() => void>(),
    openSettings: vi.fn<() => void>(),
    startTimer: vi.fn<() => void>(),
    pauseTimer: vi.fn<() => void>(),
    resetTimer: vi.fn<() => void>(),
  };
}

describe('ShortcutManager', () => {
  beforeEach(() => {
    globalShortcut.register.mockReset().mockReturnValue(true);
    globalShortcut.unregisterAll.mockReset();
  });

  it('registers the timer and existing shortcuts', () => {
    const manager = new ShortcutManager();
    const callbacks = actions();

    manager.apply(shortcuts, callbacks);

    expect(globalShortcut.register.mock.calls.map(([accelerator]) => accelerator)).toEqual([
      'CommandOrControl+Shift+X',
      'CommandOrControl+Shift+O',
      'Num1',
      'Num2',
      'Num3',
    ]);
    globalShortcut.register.mock.calls[2]?.[1]();
    expect(callbacks.startTimer).toHaveBeenCalledOnce();
  });

  it('does not re-register unchanged shortcuts', () => {
    const manager = new ShortcutManager();

    manager.apply(shortcuts, actions());
    manager.apply({ ...shortcuts }, actions());

    expect(globalShortcut.register).toHaveBeenCalledTimes(5);
    expect(globalShortcut.unregisterAll).toHaveBeenCalledTimes(1);
  });

  it('restores the previous bindings when a new timer shortcut conflicts', () => {
    const manager = new ShortcutManager();
    const callbacks = actions();
    manager.apply(shortcuts, callbacks);
    globalShortcut.register.mockClear();
    globalShortcut.unregisterAll.mockClear();
    globalShortcut.register.mockImplementation(
      (accelerator) => accelerator !== 'Num8',
    );

    expect(() =>
      manager.apply(
        {
          ...shortcuts,
          startTimer: 'Num8',
        },
        actions(),
      ),
    ).toThrow('Num8');

    expect(globalShortcut.unregisterAll).toHaveBeenCalledTimes(2);
    expect(
      globalShortcut.register.mock.calls.slice(-5).map(([accelerator]) => accelerator),
    ).toEqual(Object.values(shortcuts));
  });
});
