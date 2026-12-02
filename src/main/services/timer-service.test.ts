import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimerService } from './timer-service';

describe('TimerService', () => {
  const timers: TimerService[] = [];

  afterEach(() => {
    timers.splice(0).forEach((timer) => timer.shutdown());
  });

  function createTimer(clock: { now: number }): {
    timer: TimerService;
    onChange: ReturnType<typeof vi.fn>;
  } {
    const onChange = vi.fn();
    const timer = new TimerService(onChange, () => clock.now);
    timers.push(timer);
    return { timer, onChange };
  }

  it('starts idle and advances only while running', () => {
    const clock = { now: 1_000 };
    const { timer } = createTimer(clock);

    expect(timer.getState()).toEqual({
      status: 'idle',
      elapsedMs: 0,
      updatedAt: 1_000,
    });
    timer.start();
    clock.now = 2_250;
    expect(timer.getState()).toEqual({
      status: 'running',
      elapsedMs: 1_250,
      updatedAt: 2_250,
    });
  });

  it('pauses and resumes from the accumulated duration', () => {
    const clock = { now: 1_000 };
    const { timer } = createTimer(clock);

    timer.start();
    clock.now = 2_500;
    timer.pause();
    clock.now = 10_000;
    expect(timer.getState()).toEqual({
      status: 'paused',
      elapsedMs: 1_500,
      updatedAt: 10_000,
    });

    timer.start();
    clock.now = 11_250;
    expect(timer.getState()).toEqual({
      status: 'running',
      elapsedMs: 2_750,
      updatedAt: 11_250,
    });
  });

  it('toggles between start and pause', () => {
    const clock = { now: 0 };
    const { timer } = createTimer(clock);

    expect(timer.toggle().status).toBe('running');
    clock.now = 900;
    expect(timer.toggle()).toEqual({
      status: 'paused',
      elapsedMs: 900,
      updatedAt: 900,
    });
    expect(timer.toggle().status).toBe('running');
  });

  it('reset stops and clears an active timer', () => {
    const clock = { now: 0 };
    const { timer } = createTimer(clock);

    timer.start();
    clock.now = 5_000;
    timer.reset();
    clock.now = 20_000;

    expect(timer.getState()).toEqual({
      status: 'idle',
      elapsedMs: 0,
      updatedAt: 20_000,
    });
  });

  it('ignores duplicate start and pause calls', () => {
    const clock = { now: 100 };
    const { timer, onChange } = createTimer(clock);

    timer.start();
    timer.start();
    timer.pause();
    timer.pause();

    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
