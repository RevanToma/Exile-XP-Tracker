import { useEffect, useState } from 'react';
import {
  Activity,
  EyeOff,
  GripHorizontal,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import type { XpEstimate } from '@shared/xp';
import type { TimerState, TrackingMode } from '@shared/types';
import {
  formatCampaignAreaHint,
  getCampaignAreaRecommendation,
} from '@shared/campaign-areas';
import { useTracker } from '@/hooks/use-tracker';
import { formatTimerDuration } from '@shared/timer';
import { Button } from './ui/button';

function percent(value: number): string {
  const normalized = Math.max(0, Math.min(100, value));
  if (normalized === 0 || normalized === 100) {
    return `${normalized.toFixed(0)}%`;
  }
  if (normalized < 1 || normalized > 99) {
    return `${Number(normalized.toFixed(2))}%`;
  }
  return `${Number(normalized.toFixed(1))}%`;
}

function penaltyTone(value: number): string {
  if (value <= 0) {
    return 'penalty-safe';
  }
  if (value <= 10) {
    return 'penalty-low';
  }
  if (value <= 30) {
    return 'penalty-medium';
  }
  return 'penalty-high';
}

function connectionTone(mode: TrackingMode): string {
  switch (mode) {
    case 'connected':
      return 'status-connected';
    case 'demo':
      return 'status-demo';
    case 'searching':
      return 'status-searching';
    case 'error':
    case 'missing':
      return 'status-disconnected';
  }
}

function directionLabel(xp: XpEstimate): string {
  if (xp.direction === 'underleveled') {
    return 'Underleveled';
  }
  if (xp.direction === 'overleveled') {
    return 'Overleveled';
  }
  return 'Level matched';
}

function penaltyFreeCondition(xp: XpEstimate): string {
  if (xp.xpPenalty === 0) {
    return 'Already in range';
  }
  if (xp.direction === 'underleveled' && xp.levelsToRemovePenalty !== null) {
    return `Reach level ${xp.minimumPlayerLevelRequired} (+${xp.levelsToRemovePenalty})`;
  }
  return `Enter a level ${Math.max(1, xp.playerLevel - xp.threshold)}+ zone`;
}

function openSettings(): void {
  window.exileApi.openSettings();
}

function TimerControls({
  timer,
  compact = false,
}: {
  timer: TimerState;
  compact?: boolean;
}): React.JSX.Element {
  const running = timer.status === 'running';
  const [now, setNow] = useState(() => Date.now());
  const label =
    timer.status === 'running'
      ? 'Pause timer'
      : timer.status === 'paused'
        ? 'Resume timer'
        : 'Start timer';
  const elapsedMs =
    timer.elapsedMs +
    (running ? Math.max(0, now - timer.updatedAt) : 0);

  useEffect(() => {
    setNow(Date.now());
    if (!running) {
      return;
    }
    const interval = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(interval);
  }, [running, timer.updatedAt]);

  return (
    <div className={`overlay-timer ${compact ? 'overlay-timer-compact' : ''}`}>
      <span className="timer-label">Session timer</span>
      <time
        className={running ? 'timer-running' : ''}
        title={label}
        aria-label={`${formatTimerDuration(elapsedMs)}, ${timer.status}`}
      >
        {formatTimerDuration(elapsedMs)}
      </time>
      <Button
        aria-label={label}
        title={label}
        variant="ghost"
        size="icon"
        className="timer-button no-drag"
        onClick={() => void window.exileApi.toggleTimer()}
      >
        {running ? <Pause size={13} /> : <Play size={13} />}
      </Button>
      <Button
        aria-label="Reset timer"
        title="Reset timer"
        variant="ghost"
        size="icon"
        className="timer-button no-drag"
        disabled={timer.status === 'idle'}
        onClick={() => void window.exileApi.resetTimer()}
      >
        <RotateCcw size={13} />
      </Button>
    </div>
  );
}

function CompactOverlay({
  xp,
  characterLevel,
  zoneLevel,
  zoneName,
  timer,
}: {
  xp: XpEstimate | null;
  characterLevel: number | null;
  zoneLevel: number | null;
  zoneName: string | null;
  timer: TimerState;
}): React.JSX.Element {
  const context =
    characterLevel !== null && zoneLevel !== null
      ? `Estimated from character level ${characterLevel} and area level ${zoneLevel}.`
      : 'Set or detect both character and area levels to calculate XP.';
  const recommendation = getCampaignAreaRecommendation(zoneName);

  return (
    <section className={`overlay-card overlay-card-compact ${recommendation ? 'has-area-hint' : ''} ${xp ? penaltyTone(xp.xpPenalty) : 'penalty-unknown'}`}>
      <div className="compact-metric" title={`${context} XP penalty is normal XP lost.`}>
        <span>XP penalty</span>
        <strong>{xp ? percent(xp.xpPenalty) : '—'}</strong>
        <small>lost</small>
      </div>
      <div className="compact-divider" />
      <div className="compact-metric" title={`${context} XP received is normal XP kept.`}>
        <span>XP received</span>
        <strong>{xp ? percent(xp.xpReceived) : '—'}</strong>
        <small>kept</small>
      </div>
      <Button
        aria-label="Open tracker settings"
        title="Open tracker settings"
        variant="ghost"
        size="icon"
        className="compact-settings-button no-drag"
        onClick={openSettings}
      >
        <Settings2 size={16} />
      </Button>
      <TimerControls timer={timer} compact />
      {recommendation ? (
        <div
          className="compact-area-hint"
          title={`${recommendation.name}: ${formatCampaignAreaHint(recommendation)}`}
        >
          <span>+</span>
          <strong>{formatCampaignAreaHint(recommendation)}</strong>
        </div>
      ) : null}
    </section>
  );
}

export function Overlay(): React.JSX.Element {
  const { snapshot, loading } = useTracker();

  if (loading || !snapshot) {
    return (
      <main className="overlay-root">
        <section className="overlay-card overlay-loading">
          <ShieldCheck size={18} />
          <span>Starting tracker…</span>
        </section>
      </main>
    );
  }

  const { settings, state, tracking, timer } = snapshot;
  const scale = settings.overlayScale;
  const xp = state.xp;
  const recommendation = getCampaignAreaRecommendation(state.zoneName);

  if (settings.compactMode) {
    return (
      <main
        className="overlay-root"
        style={{
          transform: `scale(${scale})`,
          width: `${100 / scale}%`,
          height: `${100 / scale}%`,
          transformOrigin: 'top left',
        }}
      >
        <CompactOverlay
          xp={xp}
          characterLevel={state.characterLevel}
          zoneLevel={state.zoneLevel}
          zoneName={state.zoneName}
          timer={timer}
        />
      </main>
    );
  }

  return (
    <main
      className="overlay-root"
      style={{
        transform: `scale(${scale})`,
        width: `${100 / scale}%`,
        height: `${100 / scale}%`,
        transformOrigin: 'top left',
      }}
    >
      <section className="overlay-card">
        <header className="overlay-header">
          <div className="overlay-brand">
            <div className="sigil" aria-hidden="true">
              <ShieldCheck size={15} />
            </div>
            <div>
              <p className="eyebrow">EXILE XP TRACKER</p>
              <p className="character-name">Campaign estimate</p>
            </div>
          </div>
          <div className="overlay-actions no-drag">
            {settings.clickThrough ? (
              <span className="click-through-badge" title="Click-through enabled">
                <EyeOff size={13} />
              </span>
            ) : null}
            <Button
              aria-label="Open settings"
              title="Open settings"
              variant="ghost"
              size="icon"
              className="overlay-icon-button"
              onClick={openSettings}
            >
              <Settings2 size={16} />
            </Button>
          </div>
        </header>

        <TimerControls timer={timer} />

        <div className="zone-block">
          <div className="zone-copy">
            <p className="micro-label">Current area</p>
            <h1 title={state.zoneName ?? undefined}>
              {state.zoneName ?? 'Waiting for area…'}
            </h1>
          </div>
          <div className="level-orb" aria-label={`Character level ${state.characterLevel ?? 'unknown'}`}>
            <span>LVL</span>
            <strong>{state.characterLevel ?? '—'}</strong>
          </div>
        </div>

        <div className={`xp-panel ${xp ? penaltyTone(xp.xpPenalty) : 'penalty-unknown'}`}>
          <div>
            <p className="micro-label">XP penalty (lost)</p>
            <strong>{xp ? percent(xp.xpPenalty) : '—'}</strong>
          </div>
          <div className="xp-received">
            <p className="micro-label">XP received (kept)</p>
            <strong>{xp ? percent(xp.xpReceived) : '—'}</strong>
          </div>
          {xp ? (
            <span className="direction-pill">{directionLabel(xp)}</span>
          ) : (
            <span className="direction-pill">Need level data</span>
          )}
        </div>

        <div className="metric-grid">
          <div>
            <p className="micro-label">Zone level</p>
            <strong>{state.zoneLevel ?? '—'}</strong>
          </div>
          <div>
            <p className="micro-label">Max safe zone</p>
            <strong>{xp?.maxZoneLevelWithoutPenalty ?? '—'}</strong>
          </div>
          <div className="metric-wide">
            <p className="micro-label">Penalty-free condition</p>
            <strong>{xp ? penaltyFreeCondition(xp) : '—'}</strong>
          </div>
        </div>

        {settings.debugMode ? (
          <div className="overlay-debug">
            <Activity size={11} />
            <span>{state.areaId ?? 'no-area-id'}</span>
            <span>events {tracking.parsedEventCount}</span>
            <span>offset {tracking.watcherOffset ?? '—'}</span>
          </div>
        ) : null}

        {recommendation ? (
          <div
            className="overlay-area-hint"
            title={`${recommendation.name}: ${formatCampaignAreaHint(recommendation)}`}
          >
            <span>+</span>
            <strong>{formatCampaignAreaHint(recommendation)}</strong>
          </div>
        ) : null}

        <footer className="overlay-footer">
          <div className={`connection-state ${connectionTone(tracking.mode)}`}>
            <span className="status-dot" />
            <span title={tracking.logPath ?? undefined}>{tracking.message}</span>
          </div>
          <GripHorizontal className="drag-hint" size={16} aria-label="Drag overlay" />
        </footer>
      </section>
    </main>
  );
}
