/**
 * Countdown timer for timed readings. Elapsed time comes from a monotonic clock
 * (performance.now) rather than counting ticks, so a busy or throttled tab cannot make it drift.
 * The clock is injectable for tests.
 */
export type TimerState = 'ready' | 'running' | 'paused' | 'finished';

export class ReadingTimer {
  private startedAt = 0;
  private accumulated = 0;
  state: TimerState = 'ready';
  /** Set when the time ran out (as opposed to the teacher pressing Finish). */
  timeUp = false;

  constructor(
    public plannedSeconds: number,
    private clock: () => number = () => performance.now(),
  ) {}

  private runningMs() {
    return this.state === 'running' ? this.clock() - this.startedAt : 0;
  }

  /** Elapsed seconds, never more than the planned time. */
  elapsed(): number {
    const s = (this.accumulated + this.runningMs()) / 1000;
    return Math.min(s, this.plannedSeconds);
  }

  remaining(): number {
    return Math.max(0, this.plannedSeconds - this.elapsed());
  }

  start() {
    if (this.state !== 'ready' && this.state !== 'paused') return;
    this.startedAt = this.clock();
    this.state = 'running';
  }

  pause() {
    if (this.state !== 'running') return;
    this.accumulated += this.clock() - this.startedAt;
    this.state = 'paused';
  }

  /** Stops the timer and returns the elapsed seconds. */
  finish(): number {
    if (this.state === 'running') this.accumulated += this.clock() - this.startedAt;
    if (this.state !== 'finished') this.state = 'finished';
    this.accumulated = Math.min(this.accumulated, this.plannedSeconds * 1000);
    return this.elapsed();
  }

  /** Call regularly while running; finishes the timer when the time is up. Returns true when it did. */
  tick(): boolean {
    if (this.state === 'running' && this.elapsed() >= this.plannedSeconds) {
      this.finish();
      this.timeUp = true;
      return true;
    }
    return false;
  }

  /** Restore a reading that was left open: paused (or finished) at `elapsedSeconds`. */
  restore(elapsedSeconds: number, finished: boolean) {
    this.accumulated = Math.max(0, Math.min(elapsedSeconds, this.plannedSeconds)) * 1000;
    this.state = finished ? 'finished' : elapsedSeconds > 0 ? 'paused' : 'ready';
  }

  reset(plannedSeconds = this.plannedSeconds) {
    this.plannedSeconds = plannedSeconds;
    this.accumulated = 0;
    this.state = 'ready';
    this.timeUp = false;
  }
}

export const DURATION_PRESETS = [30, 60, 90, 120];
export const MIN_DURATION = 10;
export const MAX_DURATION = 600;

export function validDuration(s: number): boolean {
  return Number.isFinite(s) && s >= MIN_DURATION && s <= MAX_DURATION;
}
