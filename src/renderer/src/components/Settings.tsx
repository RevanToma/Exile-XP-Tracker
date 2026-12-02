import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bug,
  Check,
  EyeOff,
  FolderOpen,
  Info,
  Keyboard,
  Minimize2,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppSnapshot, TrackerSettings } from '@shared/types';
import { useTracker } from '@/hooks/use-tracker';
import { Button } from './ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Switch } from './ui/switch';

interface EditableSettings extends Omit<
  TrackerSettings,
  'manualCharacterLevel' | 'manualZoneLevel'
> {
  manualCharacterLevel: string;
  manualZoneLevel: string;
}

function editableSettings(settings: TrackerSettings): EditableSettings {
  return {
    ...settings,
    keyboardShortcuts: { ...settings.keyboardShortcuts },
    manualCharacterLevel: settings.manualCharacterLevel?.toString() ?? '',
    manualZoneLevel: settings.manualZoneLevel?.toString() ?? '',
  };
}

function parseOptionalLevel(value: string): number | null {
  if (!value.trim()) {
    return null;
  }
  const level = Number(value);
  if (!Number.isInteger(level) || level < 1 || level > 65) {
    throw new RangeError('Manual levels must be whole numbers from 1 to 65.');
  }
  return level;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : 'The settings could not be saved.';
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  icon,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange(checked: boolean): void;
  icon: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="setting-row">
      <div className="setting-copy">
        <div className="setting-icon">{icon}</div>
        <div>
          <Label htmlFor={id}>{label}</Label>
          <p>{description}</p>
        </div>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

function SettingsForm({
  snapshot,
  refresh,
  updateSettings,
}: {
  snapshot: AppSnapshot;
  refresh(): Promise<void>;
  updateSettings: ReturnType<typeof useTracker>['updateSettings'];
}): React.JSX.Element {
  const [draft, setDraft] = useState<EditableSettings>(() =>
    editableSettings(snapshot.settings),
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) {
      setDraft(editableSettings(snapshot.settings));
    }
  }, [dirty, snapshot.settings]);

  const statusLabel = useMemo(() => {
    if (snapshot.tracking.mode === 'connected') return 'Connected';
    if (snapshot.tracking.mode === 'demo') return 'Demo running';
    if (snapshot.tracking.mode === 'searching') return 'Searching';
    if (snapshot.tracking.mode === 'missing') return 'Log not found';
    return 'Needs attention';
  }, [snapshot.tracking.mode]);

  function change<K extends keyof EditableSettings>(
    key: K,
    value: EditableSettings[K],
  ): void {
    setDirty(true);
    setNotice(null);
    setError(null);
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function selectLog(): Promise<void> {
    try {
      const result = await window.exileApi.selectClientLog();
      if (result.path) {
        change('clientLogPath', result.path);
        setDirty(false);
        await refresh();
        setNotice('Client.txt selected and tracking restarted.');
      }
    } catch (selectionError) {
      setError(messageFrom(selectionError));
    }
  }

  async function save(): Promise<void> {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await updateSettings({
        clientLogPath: draft.clientLogPath,
        characterName: draft.characterName,
        manualCharacterLevel: parseOptionalLevel(draft.manualCharacterLevel),
        manualZoneLevel: parseOptionalLevel(draft.manualZoneLevel),
        compactMode: draft.compactMode,
        overlayOpacity: draft.overlayOpacity,
        overlayScale: draft.overlayScale,
        clickThrough: draft.clickThrough,
        applyThresholdWhenOverleveled: draft.applyThresholdWhenOverleveled,
        keyboardShortcuts: draft.keyboardShortcuts,
        debugMode: draft.debugMode,
        demoMode: draft.demoMode,
      });
      setDirty(false);
      setNotice('Settings saved locally.');
    } catch (saveError) {
      setError(messageFrom(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function resetOverlay(): Promise<void> {
    try {
      const next = await window.exileApi.resetOverlayPosition();
      setDraft((current) => ({
        ...current,
        overlayBounds: next.settings.overlayBounds,
      }));
      setNotice('Overlay position reset.');
    } catch (resetError) {
      setError(messageFrom(resetError));
    }
  }

  return (
    <main className="settings-root">
      <header className="settings-header">
        <div className="settings-brand">
          <div className="settings-sigil">
            <ShieldCheck size={20} />
          </div>
          <div>
            <p className="eyebrow">PATH OF EXILE 2 COMPANION</p>
            <h1>Exile XP Tracker</h1>
          </div>
        </div>
        <Button
          aria-label="Close settings"
          variant="ghost"
          size="icon"
          onClick={() => window.exileApi.closeSettings()}
        >
          <X size={18} />
        </Button>
      </header>

      <div className="settings-scroll">
        <div className="status-strip">
          <div className={`status-summary status-${snapshot.tracking.mode}`}>
            <span className="status-dot" />
            <strong>{statusLabel}</strong>
          </div>
          <span>{snapshot.tracking.message}</span>
        </div>

        {notice ? (
          <div className="form-notice" role="status">
            <Check size={15} />
            {notice}
          </div>
        ) : null}
        {error ? (
          <div className="form-error" role="alert">
            <Info size={15} />
            {error}
          </div>
        ) : null}

        <Card className="settings-card">
          <CardHeader>
            <CardTitle>Game log and character</CardTitle>
            <CardDescription>
              Exile XP Tracker only tails the local Client.txt file. It never
              reads game memory or changes game files.
            </CardDescription>
          </CardHeader>
          <CardContent className="settings-card-content">
            <div className="field">
              <Label htmlFor="client-log-path">Client.txt path</Label>
              <div className="input-action-row">
                <Input
                  id="client-log-path"
                  value={draft.clientLogPath}
                  placeholder="Automatically detect Client.txt"
                  onChange={(event) =>
                    change('clientLogPath', event.currentTarget.value)
                  }
                />
                <Button type="button" variant="outline" onClick={() => void selectLog()}>
                  <FolderOpen size={15} />
                  Browse
                </Button>
              </div>
              <p className="field-help">
                Common Steam and standalone paths are detected automatically.
              </p>
            </div>

            <div className="two-column-fields">
              <div className="field">
                <Label htmlFor="character-name">Character name</Label>
                <Input
                  id="character-name"
                  value={draft.characterName}
                  placeholder="Exact in-game name"
                  maxLength={32}
                  autoComplete="off"
                  onChange={(event) =>
                    change('characterName', event.currentTarget.value)
                  }
                />
                <p className="field-help">
                  Other players' level-up messages are ignored.
                </p>
              </div>
              <div className="field">
                <Label htmlFor="character-level">Character level override</Label>
                <Input
                  id="character-level"
                  type="number"
                  min={1}
                  max={65}
                  value={draft.manualCharacterLevel}
                  placeholder="Auto"
                  onChange={(event) =>
                    change('manualCharacterLevel', event.currentTarget.value)
                  }
                />
                <p className="field-help">Leave blank to use log events.</p>
              </div>
              <div className="field">
                <Label htmlFor="zone-level">Zone level override</Label>
                <Input
                  id="zone-level"
                  type="number"
                  min={1}
                  max={65}
                  value={draft.manualZoneLevel}
                  placeholder="Auto"
                  onChange={(event) =>
                    change('manualZoneLevel', event.currentTarget.value)
                  }
                />
                <p className="field-help">Clear it when returning to auto mode.</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="settings-card">
          <CardHeader>
            <CardTitle>Experience estimate</CardTitle>
            <CardDescription>
              Community-derived campaign estimate for levels 1–65. It is not an
              official Grinding Gear Games value. “XP penalty” is the share of
              normal XP lost, while “XP received” is the share kept. They always
              add up to 100%.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ToggleRow
              id="overlevel-threshold"
              label="Apply the safety threshold while overleveled"
              description="Turn off to make any character-to-zone difference in a lower area count as a penalty."
              checked={draft.applyThresholdWhenOverleveled}
              onCheckedChange={(checked) =>
                change('applyThresholdWhenOverleveled', checked)
              }
              icon={<Activity size={17} />}
            />
          </CardContent>
        </Card>

        <Card className="settings-card">
          <CardHeader>
            <CardTitle>Overlay</CardTitle>
            <CardDescription>
              The frameless window stays above windowed and borderless fullscreen
              games. Drag the header to move it and drag an edge to resize it.
            </CardDescription>
          </CardHeader>
          <CardContent className="settings-card-content">
            <ToggleRow
              id="compact-mode"
              label="Compact overlay"
              description="Show XP values, the session timer, and the settings button in a small draggable rectangle."
              checked={draft.compactMode}
              onCheckedChange={(checked) => change('compactMode', checked)}
              icon={<Minimize2 size={17} />}
            />
            <div className="range-setting">
              <div>
                <Label htmlFor="overlay-opacity">Overlay opacity</Label>
                <span>{Math.round(draft.overlayOpacity * 100)}%</span>
              </div>
              <input
                id="overlay-opacity"
                type="range"
                min={35}
                max={100}
                step={1}
                value={Math.round(draft.overlayOpacity * 100)}
                onChange={(event) =>
                  change('overlayOpacity', Number(event.currentTarget.value) / 100)
                }
              />
            </div>
            <div className="range-setting">
              <div>
                <Label htmlFor="overlay-scale">Overlay scale</Label>
                <span>{Math.round(draft.overlayScale * 100)}%</span>
              </div>
              <input
                id="overlay-scale"
                type="range"
                min={75}
                max={150}
                step={5}
                value={Math.round(draft.overlayScale * 100)}
                onChange={(event) =>
                  change('overlayScale', Number(event.currentTarget.value) / 100)
                }
              />
            </div>
            <ToggleRow
              id="click-through"
              label="Click-through mode"
              description="Mouse clicks pass through the transparent window. The tracker never synthesizes input."
              checked={draft.clickThrough}
              onCheckedChange={(checked) => change('clickThrough', checked)}
              icon={<EyeOff size={17} />}
            />
            <Button type="button" variant="outline" onClick={() => void resetOverlay()}>
              <RotateCcw size={15} />
              Reset overlay position
            </Button>
          </CardContent>
        </Card>

        <Card className="settings-card">
          <CardHeader>
            <CardTitle className="inline-title">
              <Keyboard size={17} />
              Keyboard shortcuts
            </CardTitle>
            <CardDescription>
              Use Electron accelerator syntax, such as
              CommandOrControl+Shift+X or Num1 for keypad 1. Num1, Num2, and
              Num3 start, pause, and reset the timer by default. Shortcuts are
              only registered for this app; no keys are sent to the game.
            </CardDescription>
          </CardHeader>
          <CardContent className="two-column-fields">
            <div className="field">
              <Label htmlFor="click-shortcut">Toggle click-through</Label>
              <Input
                id="click-shortcut"
                value={draft.keyboardShortcuts.toggleClickThrough}
                onChange={(event) =>
                  change('keyboardShortcuts', {
                    ...draft.keyboardShortcuts,
                    toggleClickThrough: event.currentTarget.value,
                  })
                }
              />
            </div>
            <div className="field">
              <Label htmlFor="settings-shortcut">Open settings</Label>
              <Input
                id="settings-shortcut"
                value={draft.keyboardShortcuts.openSettings}
                onChange={(event) =>
                  change('keyboardShortcuts', {
                    ...draft.keyboardShortcuts,
                    openSettings: event.currentTarget.value,
                  })
                }
              />
            </div>
            <div className="field">
              <Label htmlFor="timer-start-shortcut">Start timer</Label>
              <Input
                id="timer-start-shortcut"
                value={draft.keyboardShortcuts.startTimer}
                onChange={(event) =>
                  change('keyboardShortcuts', {
                    ...draft.keyboardShortcuts,
                    startTimer: event.currentTarget.value,
                  })
                }
              />
            </div>
            <div className="field">
              <Label htmlFor="timer-pause-shortcut">Pause timer</Label>
              <Input
                id="timer-pause-shortcut"
                value={draft.keyboardShortcuts.pauseTimer}
                onChange={(event) =>
                  change('keyboardShortcuts', {
                    ...draft.keyboardShortcuts,
                    pauseTimer: event.currentTarget.value,
                  })
                }
              />
            </div>
            <div className="field">
              <Label htmlFor="timer-reset-shortcut">Reset timer</Label>
              <Input
                id="timer-reset-shortcut"
                value={draft.keyboardShortcuts.resetTimer}
                onChange={(event) =>
                  change('keyboardShortcuts', {
                    ...draft.keyboardShortcuts,
                    resetTimer: event.currentTarget.value,
                  })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card className="settings-card">
          <CardHeader>
            <CardTitle>Development and diagnostics</CardTitle>
          </CardHeader>
          <CardContent className="settings-card-content">
            <ToggleRow
              id="demo-mode"
              label="Demo mode"
              description="Plays simulated level-up and area events without Path of Exile 2 running."
              checked={draft.demoMode}
              onCheckedChange={(checked) => change('demoMode', checked)}
              icon={<Play size={17} />}
            />
            <ToggleRow
              id="debug-mode"
              label="Debug mode"
              description="Shows area IDs, parsed event count, and log offset on the overlay."
              checked={draft.debugMode}
              onCheckedChange={(checked) => change('debugMode', checked)}
              icon={<Bug size={17} />}
            />
            {draft.debugMode ? (
              <div className="debug-box">
                <p>
                  <strong>Path:</strong> {snapshot.tracking.logPath ?? 'Not selected'}
                </p>
                <p>
                  <strong>Offset:</strong> {snapshot.tracking.watcherOffset ?? '—'}
                </p>
                <p>
                  <strong>Parsed events:</strong> {snapshot.tracking.parsedEventCount}
                </p>
                {snapshot.tracking.error ? (
                  <p className="debug-error">{snapshot.tracking.error}</p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="privacy-card">
          <CardContent>
            <Info size={18} />
            <div>
              <strong>What is read and stored</strong>
              <p>
                Exile XP Tracker reads only character level-up and area-generation
                events from Client.txt. Your logs, character details, and chat
                are never uploaded. It does not automate gameplay, send input,
                read memory, inject code, or modify game files. Settings stay in
                electron-store on this Windows account.
              </p>
            </div>
          </CardContent>
        </Card>

        <footer className="settings-footer">
          <span className={dirty ? 'dirty-indicator' : 'clean-indicator'}>
            {dirty ? 'Unsaved changes' : 'Stored locally'}
          </span>
          <div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => window.exileApi.quitApplication()}
            >
              Quit
            </Button>
            <Button type="button" onClick={() => void save()} disabled={saving}>
              <Save size={15} />
              {saving ? 'Saving…' : 'Save settings'}
            </Button>
          </div>
        </footer>
      </div>
    </main>
  );
}

export function Settings(): React.JSX.Element {
  const tracker = useTracker();

  if (tracker.loading || !tracker.snapshot) {
    return (
      <main className="settings-root settings-loading">
        <ShieldCheck size={24} />
        <p>Loading local settings…</p>
      </main>
    );
  }

  return (
    <SettingsForm
      snapshot={tracker.snapshot}
      refresh={tracker.refresh}
      updateSettings={tracker.updateSettings}
    />
  );
}
