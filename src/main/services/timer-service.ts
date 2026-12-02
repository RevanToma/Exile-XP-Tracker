import type { TimerState } from '@shared/types';

type TimerListener = () => void;
type Clock = () => number;

export class TimerService {
  private accumulatedMs = 0;
  private runningSince: number | null = null;

  constructor(
    private readonly onChange: TimerListener,
    private readonly now: Clock = Date.now,
  ) {}

  toggle(): TimerState {
    return this.runningSince === null ? this.start() : this.pause();
  }

  start(): TimerState {
    if (this.runningSince !== null) {
      return this.getState();
    }

    this.runningSince = this.now();
    this.onChange();
    return this.getState();
  }

  pause(): TimerState {
    if (this.runningSince === null) {
      return this.getState();
    }

    this.accumulatedMs = this.elapsed();
    this.runningSince = null;
    this.onChange();
    return this.getState();
  }

  reset(): TimerState {
    this.accumulatedMs = 0;
    this.runningSince = null;
    this.onChange();
    return this.getState();
  }

  getState(): TimerState {
    const updatedAt = this.now();
    return {
      status:
        this.runningSince !== null
          ? 'running'
          : this.accumulatedMs > 0
            ? 'paused'
            : 'idle',
      elapsedMs: this.elapsedAt(updatedAt),
      updatedAt,
    };
  }

  shutdown(): void {}

  private elapsed(): number {
    return this.elapsedAt(this.now());
  }

  private elapsedAt(observedAt: number): number {
    if (this.runningSince === null) {
      return this.accumulatedMs;
    }
    return (
      this.accumulatedMs +
      Math.max(0, observedAt - this.runningSince)
    );
  }
}
