import { STORAGE_KEYS } from '../config/constants';
import type { HistoryManager } from '../storage/HistoryManager';
import type { StorageManager } from '../storage/StorageManager';
import type { DevBalanceSettings, PomodoroPhase, PomodoroState } from '../types';
import { getDateKeyInZone } from '../utils/time';

export class PomodoroService {
  private state: PomodoroState;
  private lastDateKey = '';

  constructor(
    private readonly history: HistoryManager,
    private readonly storage: StorageManager
  ) {
    const persisted = this.storage.getState<PomodoroState>(STORAGE_KEYS.POMODORO_STATE);
    if (persisted && typeof persisted === 'object') {
      this.state = {
        ...persisted,
        // On extension restart, pause active phase cleanly rather than falsely running across restart
        isRunning: false,
        isPaused: persisted.phase !== 'idle',
        focusModeActive: false,
        phaseEndsAt: null
      };
    } else {
      this.state = this.createIdleState(25);
    }
  }

  getState(settings: DevBalanceSettings, nowMs = Date.now()): PomodoroState {
    const todayKey = getDateKeyInZone(nowMs, settings.salah.location.timezone);
    if (this.lastDateKey !== todayKey) {
      this.lastDateKey = todayKey;
      const sessionsToday = this.history
        .getHistory()
        .focusSessions.filter((s) => s.dateKey === todayKey && s.type === 'focus').length;
      this.state.completedSessionsToday = sessionsToday;
    }

    if (this.state.isRunning && this.state.phaseEndsAt !== null) {
      const remaining = Math.max(0, Math.ceil((this.state.phaseEndsAt - nowMs) / 1000));
      return {
        ...this.state,
        remainingSeconds: remaining,
        focusModeActive:
          this.state.phase === 'focus' && settings.pomodoro.suppressNonEssentialReminders
      };
    }

    return {
      ...this.state,
      focusModeActive: false
    };
  }

  start(settings: DevBalanceSettings, nowMs = Date.now()): PomodoroState {
    const phase: PomodoroPhase = this.state.phase === 'idle' ? 'focus' : this.state.phase;
    const totalSeconds =
      this.state.phase === 'idle'
        ? this.getDurationSecondsForPhase('focus', settings)
        : this.state.remainingSeconds > 0
          ? this.state.remainingSeconds
          : this.getDurationSecondsForPhase(phase, settings);

    this.state = {
      ...this.state,
      phase,
      isRunning: true,
      isPaused: false,
      focusModeActive: phase === 'focus' && settings.pomodoro.suppressNonEssentialReminders,
      remainingSeconds: totalSeconds,
      totalPhaseSeconds:
        this.state.phase === 'idle' ? totalSeconds : this.state.totalPhaseSeconds,
      phaseEndsAt: nowMs + totalSeconds * 1000,
      activeSessionStartedAt: this.state.activeSessionStartedAt ?? nowMs
    };
    void this.persist();
    return this.getState(settings, nowMs);
  }

  pause(settings: DevBalanceSettings, nowMs = Date.now()): PomodoroState {
    if (!this.state.isRunning || this.state.phaseEndsAt === null) {
      return this.getState(settings, nowMs);
    }
    const remaining = Math.max(1, Math.ceil((this.state.phaseEndsAt - nowMs) / 1000));
    this.state = {
      ...this.state,
      isRunning: false,
      isPaused: true,
      focusModeActive: false,
      remainingSeconds: remaining,
      phaseEndsAt: null
    };
    void this.persist();
    return this.getState(settings, nowMs);
  }

  resume(settings: DevBalanceSettings, nowMs = Date.now()): PomodoroState {
    if (this.state.isRunning || this.state.phase === 'idle') {
      return this.start(settings, nowMs);
    }
    const remaining = Math.max(1, this.state.remainingSeconds);
    this.state = {
      ...this.state,
      isRunning: true,
      isPaused: false,
      focusModeActive:
        this.state.phase === 'focus' && settings.pomodoro.suppressNonEssentialReminders,
      phaseEndsAt: nowMs + remaining * 1000
    };
    void this.persist();
    return this.getState(settings, nowMs);
  }

  reset(settings: DevBalanceSettings, nowMs = Date.now()): PomodoroState {
    const todayCount = this.getState(settings, nowMs).completedSessionsToday;
    this.state = {
      ...this.createIdleState(settings.pomodoro.focusMinutes),
      completedSessionsToday: todayCount,
      cycleSessionCount: this.state.cycleSessionCount
    };
    void this.persist();
    return this.getState(settings, nowMs);
  }

  async skip(settings: DevBalanceSettings, nowMs = Date.now()): Promise<{
    completedPhase: PomodoroPhase;
    nextPhase: PomodoroPhase;
    state: PomodoroState;
  }> {
    return this.transitionPhase(settings, nowMs, false);
  }

  async completeActivePhase(settings: DevBalanceSettings, nowMs = Date.now()): Promise<{
    completedPhase: PomodoroPhase;
    nextPhase: PomodoroPhase;
    state: PomodoroState;
  }> {
    return this.transitionPhase(settings, nowMs, true);
  }

  isFocusModeActive(settings: DevBalanceSettings, nowMs = Date.now()): boolean {
    const current = this.getState(settings, nowMs);
    return current.phase === 'focus' && current.isRunning;
  }

  private async transitionPhase(
    settings: DevBalanceSettings,
    nowMs: number,
    recordCompletion: boolean
  ): Promise<{
    completedPhase: PomodoroPhase;
    nextPhase: PomodoroPhase;
    state: PomodoroState;
  }> {
    const completedPhase = this.state.phase === 'idle' ? 'focus' : this.state.phase;
    const dateKey = getDateKeyInZone(nowMs, settings.salah.location.timezone);

    if (recordCompletion) {
      const durationMinutes =
        completedPhase === 'focus'
          ? settings.pomodoro.focusMinutes
          : completedPhase === 'shortBreak'
            ? settings.pomodoro.shortBreakMinutes
            : settings.pomodoro.longBreakMinutes;

      await this.history.recordFocusSession(
        completedPhase,
        durationMinutes,
        this.state.activeSessionStartedAt ?? nowMs - durationMinutes * 60_000,
        nowMs,
        dateKey
      );

      if (completedPhase === 'focus') {
        this.state.completedSessionsToday += 1;
        this.state.cycleSessionCount += 1;
      }
    }

    let nextPhase: PomodoroPhase;
    let shouldAutoStart = false;
    if (completedPhase === 'focus') {
      const isLongBreak =
        this.state.cycleSessionCount > 0 &&
        this.state.cycleSessionCount % Math.max(1, settings.pomodoro.longBreakInterval) === 0;
      nextPhase = isLongBreak ? 'longBreak' : 'shortBreak';
      shouldAutoStart = settings.pomodoro.autoStartBreaks;
    } else {
      nextPhase = 'focus';
      shouldAutoStart = settings.pomodoro.autoStartFocus;
    }

    const nextSeconds = this.getDurationSecondsForPhase(nextPhase, settings);
    this.state = {
      ...this.state,
      phase: shouldAutoStart ? nextPhase : nextPhase === 'focus' ? 'idle' : nextPhase,
      isRunning: shouldAutoStart,
      isPaused: false,
      focusModeActive:
        shouldAutoStart &&
        nextPhase === 'focus' &&
        settings.pomodoro.suppressNonEssentialReminders,
      remainingSeconds: nextSeconds,
      totalPhaseSeconds: nextSeconds,
      phaseEndsAt: shouldAutoStart ? nowMs + nextSeconds * 1000 : null,
      activeSessionStartedAt: shouldAutoStart ? nowMs : null
    };

    await this.persist();
    return {
      completedPhase,
      nextPhase,
      state: this.getState(settings, nowMs)
    };
  }

  private getDurationSecondsForPhase(phase: PomodoroPhase, settings: DevBalanceSettings): number {
    switch (phase) {
      case 'shortBreak':
        return settings.pomodoro.shortBreakMinutes * 60;
      case 'longBreak':
        return settings.pomodoro.longBreakMinutes * 60;
      default:
        return settings.pomodoro.focusMinutes * 60;
    }
  }

  private createIdleState(focusMinutes: number): PomodoroState {
    const secs = focusMinutes * 60;
    return {
      phase: 'idle',
      isRunning: false,
      isPaused: false,
      focusModeActive: false,
      remainingSeconds: secs,
      totalPhaseSeconds: secs,
      phaseEndsAt: null,
      completedSessionsToday: 0,
      cycleSessionCount: 0,
      activeSessionStartedAt: null
    };
  }

  private async persist(): Promise<void> {
    await this.storage.setState(STORAGE_KEYS.POMODORO_STATE, this.state);
  }
}
