# Exile XP Tracker

A lightweight, local-only Windows desktop companion for tracking Path of Exile 2
campaign level and estimated experience penalties. Exile XP Tracker reads only
the game's `Client.txt` log and does not use a backend or require an account.

## MVP features

- Automatic `Client.txt` discovery for common Steam and standalone installs
- Native file picker for custom game locations
- Incremental log tailing with file offsets, partial-line buffering, truncation
  recovery, and log rotation recovery
- Character-specific level-up parsing
- Area level, ID, and display-name extraction
- Manual character and zone level overrides
- Community-derived campaign XP estimate for levels 1-65
- Configurable overleveled-zone threshold behavior
- Compact transparent, frameless, always-on-top overlay
- Compact mode showing only XP penalty, XP received, and Settings
- One-line Great XP-area hint only in recommended campaign farming zones
- Built-in LiveSplit-style session timer with start/pause/resume/reset controls
- Draggable/resizable overlay with persisted bounds, opacity, and scale
- Click-through mode and configurable global shortcuts
- Separate shadcn-style settings window
- Demo mode and a simulated log fixture for development
- Typed IPC with Electron `contextIsolation` and no renderer Node integration

## Privacy and passive use

Exile XP Tracker:

- Reads only local `Client.txt` data needed for level-up and area-generation
  events.
- Does not upload logs, character data, or chat messages.
- Does not read process memory.
- Does not inject code or modify game files.
- Does not automate gameplay.
- Does not synthesize keyboard or mouse input.

Click-through mode lets the user's normal mouse input pass through the transparent
window. The app itself never sends input to Path of Exile 2.

## Requirements

- Windows 10 or Windows 11
- Node.js 20 or newer for development
- npm

## Install and run for development

```powershell
cd C:\Users\wowev\Documents\projects\exile-xp-tracker
npm install
npm run dev
```

The app first tries to find `Client.txt` in common locations, including:

```text
C:\Program Files (x86)\Steam\steamapps\common\Path of Exile 2\logs\Client.txt
C:\Program Files (x86)\Grinding Gear Games\Path of Exile 2 - poe2_production\logs\Client.txt
```

If automatic discovery fails, open Settings and use **Browse** to select the
file. A directory or full `Client.txt` path can also be pasted into Settings.

## Client.txt parser verification

The parser was checked against public PoE 2 Client.txt samples and independent
log readers before its primary regular expressions were finalized. Observed
shapes are:

```text
2026/06/04 10:51:25 77406656 3ef23347 [INFO Client 29396] : Name (Class) is now level 66
2026/06/04 10:51:26 77406656 3ef23347 [DEBUG Client 29396] Generating level 62 area "P2_1" with seed 3720906296
2026/06/04 10:51:27 77406656 3ef23347 [DEBUG Client 29396] [SCENE] Set Source [Zone Display Name]
```

Sources used for verification:

- [poe2-mcp ClientLogReader](https://github.com/HivemindOverlord/poe2-mcp/blob/6987cbdbd78de6bfc322e8f9eb5d6a0875a9bde9/src/api/client_log_reader.py)
- [poe2-upgrade-checker log parser](https://github.com/ets-public/poe2-upgrade-checker/blob/1b3110949bb54b869265a5f767e06bd25fc7885c/src/core/route.js)
- [poe2-leveling-overlay zone format notes](https://github.com/Lechkolion/poe2-leveling-overlay/blob/8a9fbfad2747176faa6cf91e08fc6a560736f117/README.md)

These samples show that another player's level-up uses the same shape, so the
event is accepted only when its captured name exactly matches the configured
character name. `Generating level ... area ...` provides the stable area ID and
level; `[SCENE] Set Source [...]` supplies a display name when available.

## First use

1. Set the exact in-game character name.
2. Leave manual levels blank to use log tracking, or set an initial campaign
   level while waiting for the next level-up event.
3. If needed, select a manual zone level.
4. Position and resize the overlay.
5. Save the settings.

Manual levels are explicit overrides. Clear either override to return that value
to automatic log tracking. Calculated XP values are hidden until both character
and zone levels are known.

Compact overlay mode is enabled by default and uses a small 300×124 window. Turn
it off in Settings to restore the detailed area and level view. Both modes remain
draggable and resizable. When the current area is one of the curated Great XP
zones, a single line appears below the XP values with the recommended level or
the relevant farming tip. The line stays hidden in every other area.

The slim timer row uses a play/pause button and reset button. Starting after a
pause resumes the same session time, and reset returns the timer to zero and
stops it. Timer state is kept in the Electron main process for the life of the
app and resets when the app exits; no LiveSplit process or plugin is required.

The tray menu, the overlay gear, and the `CommandOrControl+Shift+O` shortcut open
Settings. `CommandOrControl+Shift+X` toggles click-through mode by default. Both
shortcuts are editable in Settings. The timer uses separate global shortcuts:
`Num1` starts it, `Num2` pauses it, and `Num3` resets it. All three keypad binds
are editable in Settings.

## XP estimate

The campaign estimate uses the community-derived formula:

```ts
const threshold = 3 + Math.floor(playerLevel / 16);

const effectiveDifference = Math.max(
  0,
  Math.abs(playerLevel - zoneLevel) - threshold,
);

const multiplier = Math.pow(
  (playerLevel + 5) /
    (playerLevel + 5 + Math.pow(effectiveDifference, 2.5)),
  1.3,
);

const xpReceived = multiplier * 100;
const xpPenalty = (1 - multiplier) * 100;
```

Settings can disable threshold protection while the character is higher level
than the zone. Threshold transitions at levels 16, 32, 48, and 64 are included
when calculating the minimum level needed to remove an underlevel penalty.

The estimate is intended only for campaign levels 1-65 and is not an official
Grinding Gear Games calculation.

On the overlay, **XP penalty** means the percentage of normal XP lost, while
**XP received** means the percentage kept. For example, a 3% penalty produces
97% received, and a 97% penalty produces 3% received. The two values always add
up to 100%.

## Tests

```powershell
npm run test
npm run test:watch
npm run typecheck
```

Tests cover:

- Threshold boundaries and level transitions
- Invalid or missing XP inputs
- Overleveled and underleveled states
- Exact-character filtering and character switching
- Repeated area generation events
- Missing and invalid log data
- Incomplete lines, append offsets, truncation, and rotation

The sample in [fixtures/client-simulated.log](./fixtures/client-simulated.log)
can be appended to a test log. Demo mode plays equivalent events from the main
process without requiring the game to run.

## Build and Windows packaging

```powershell
npm run build
npm run package
```

`npm run package` and `npm run dist:win` create an NSIS x64 installer in
`dist\`. To create a portable executable instead:

```powershell
npm run dist:portable
```

Production renderer files are emitted to `out\renderer`, and main/preload
bundles are emitted to `out\main` and `out\preload`.

## Project structure

```text
src/
  main/          Electron windows, log watching, settings, and IPC handlers
  preload/       Minimal typed contextBridge API
  renderer/      React overlay and settings UI
  shared/        Shared types, IPC channels, and pure XP calculation
fixtures/        Simulated Client.txt events
```

## Troubleshooting

- If the overlay does not show above a game, use borderless fullscreen and confirm
  that the overlay is not disabled by an external display utility.
- If click-through prevents access to the overlay, press the configured
  click-through shortcut or use the tray menu.
- If no level updates appear, verify the exact character name. The parser
  intentionally ignores events for every other character.
- If the log path changes after reinstalling, use the Settings file picker.
- Debug mode displays only local parser offsets, event counts, and area IDs; it
  does not display or upload raw log lines.
