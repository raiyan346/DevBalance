import { LIMITS } from '../config/constants';
import type { AudioService } from '../services/AudioService';
import type { CustomReminderService } from '../services/CustomReminderService';
import type { HydrationService } from '../services/HydrationService';
import type { PomodoroService } from '../services/PomodoroService';
import type { PrayerService } from '../services/PrayerService';
import type { WellnessService } from '../services/WellnessService';
import type { SettingsManager } from '../storage/SettingsManager';
import type { ScheduledEvent } from '../types';
import type { Logger } from '../utils/logger';
import { EventQueue } from './EventQueue';
import type { NotificationHandlers, NotificationService } from './NotificationService';
import type { ReminderManager } from './ReminderManager';
import type { SchedulerCoordinator } from './SchedulerCoordinator';

export class Scheduler {
  private readonly queue = new EventQueue();
  private nextTimer: NodeJS.Timeout | null = null;
  private watchdogTimer: NodeJS.Timeout | null = null;
  private lastWatchdogAt = Date.now();
  private disposed = false;
  private readonly changeListeners = new Set<() => void>();

  constructor(
    private readonly settingsManager: SettingsManager,
    private readonly reminderManager: ReminderManager,
    private readonly notifications: NotificationService,
    private readonly audioService: AudioService,
    private readonly hydrationService: HydrationService,
    private readonly prayerService: PrayerService,
    private readonly wellnessService: WellnessService,
    private readonly pomodoroService: PomodoroService,
    private readonly customReminderService: CustomReminderService,
    private readonly coordinator: SchedulerCoordinator,
    private readonly logger: Logger,
    private readonly handlers: NotificationHandlers,
    private readonly nowFn: () => number = () => Date.now()
  ) {}

  onDidChangeSchedule(listener: () => void): { dispose(): void } {
    this.changeListeners.add(listener);
    return {
      dispose: () => {
        this.changeListeners.delete(listener);
      }
    };
  }

  async start(): Promise<void> {
    if (this.disposed) return;
    await this.notifications.loadLedger();
    this.coordinator.start();
    this.lastWatchdogAt = this.nowFn();
    await this.reconcile(true);

    // Bounded watchdog detects sleep/wake and clock jumps without frequent polling
    if (!this.watchdogTimer) {
      this.watchdogTimer = setInterval(() => {
        void this.onWatchdogTick();
      }, 30_000);
      this.watchdogTimer.unref?.();
    }
    this.logger.info('Central Scheduler started', {
      isOwner: this.coordinator.isOwner()
    });
  }

  async reconcile(isRecoveryCheck = false): Promise<void> {
    if (this.disposed) return;
    const nowMs = this.nowFn();
    const settings = this.settingsManager.getSettings();
    const candidateEvents = this.reminderManager.buildUpcomingEvents(settings, nowMs);
    this.queue.setEvents(candidateEvents);

    const overdue = this.queue.drainDueEvents(nowMs);
    if (!this.coordinator.isOwner() && overdue.some((e) => e.category === 'hydration')) {
      this.hydrationService.markTriggered(nowMs);
      this.queue.setEvents(
        this.reminderManager.buildUpcomingEvents(settings, nowMs).filter((e) => e.triggerAt > nowMs)
      );
    } else if (overdue.length > 0 && this.coordinator.isOwner()) {
      await this.handleDueEvents(overdue, nowMs, isRecoveryCheck);
      // Rebuild queue after advancing triggered recurring items
      this.queue.setEvents(this.reminderManager.buildUpcomingEvents(settings, nowMs));
    }

    this.scheduleNextTimer(nowMs);
    this.emitChange();
  }

  getUpcomingEvents(limit = 8): ScheduledEvent[] {
    const nowMs = this.nowFn();
    return this.queue
      .listAll()
      .filter(
        (e) => e.category !== 'midnightRollover' && !e.payload?.audioOnly && e.triggerAt >= nowMs
      )
      .slice(0, limit);
  }

  getNextEvent(): ScheduledEvent | null {
    return this.queue.peekNext();
  }

  isOwner(): boolean {
    return this.coordinator.isOwner();
  }

  async handleWatchdogCheckForTest(): Promise<void> {
    await this.onWatchdogTick();
  }

  dispose(): void {
    this.disposed = true;
    if (this.nextTimer) {
      clearTimeout(this.nextTimer);
      this.nextTimer = null;
    }
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    this.queue.clear();
    this.coordinator.release();
    this.changeListeners.clear();
    this.logger.info('Central Scheduler disposed');
  }

  private async onWatchdogTick(): Promise<void> {
    if (this.disposed) return;
    const nowMs = this.nowFn();
    const elapsed = nowMs - this.lastWatchdogAt;
    this.lastWatchdogAt = nowMs;

    this.coordinator.tryAcquireOrRenew(nowMs);

    // Detect sleep/wake or significant clock/timezone drift (> 90s when interval is 30s)
    if (elapsed > LIMITS.SLEEP_DRIFT_THRESHOLD_MS || elapsed < 0) {
      this.logger.info('Detected system sleep/wake or clock adjustment; reconciling schedules', {
        driftMs: elapsed
      });
      this.prayerService.invalidateCache();
      await this.reconcile(true);
    }
  }

  private scheduleNextTimer(nowMs: number): void {
    if (this.nextTimer) {
      clearTimeout(this.nextTimer);
      this.nextTimer = null;
    }
    if (this.disposed) return;

    const next = this.queue.peekNext();
    if (!next) return;

    const delay = Math.min(LIMITS.MAX_TIMEOUT_MS, Math.max(0, next.triggerAt - nowMs));
    this.nextTimer = setTimeout(() => {
      void this.onTimerFired();
    }, delay);
    this.nextTimer.unref?.();
  }

  private async onTimerFired(): Promise<void> {
    if (this.disposed) return;
    const nowMs = this.nowFn();
    this.coordinator.tryAcquireOrRenew(nowMs);

    const due = this.queue.drainDueEvents(nowMs);
    if (due.length > 0 && this.coordinator.isOwner()) {
      await this.handleDueEvents(due, nowMs, false);
    }
    await this.reconcile(false);
  }

  private async handleDueEvents(
    events: ScheduledEvent[],
    nowMs: number,
    isRecoveryCheck: boolean
  ): Promise<void> {
    const settings = this.settingsManager.getSettings();
    const timely: ScheduledEvent[] = [];
    const stale: ScheduledEvent[] = [];

    for (const evt of events) {
      if (evt.category === 'midnightRollover') {
        this.prayerService.invalidateCache();
        this.logger.info('Processed midnight rollover');
        continue;
      }

      if (evt.category === 'pomodoro') {
        // Complete active Pomodoro phase cleanly
        await this.pomodoroService.completeActivePhase(settings, nowMs);
        timely.push(evt);
        continue;
      }

      const ageMs = nowMs - evt.triggerAt;
      if (isRecoveryCheck && ageMs > LIMITS.MISSED_GRACE_WINDOW_MS) {
        stale.push(evt);
      } else {
        timely.push(evt);
      }
    }

    // Handle missed reminders safely without audio replay or notification bursts
    if (stale.length > 0) {
      this.logger.info('Handled missed reminders after sleep/restart', {
        count: stale.length,
        behavior: settings.general.missedReminderBehavior
      });
      for (const s of stale) {
        await this.advanceTriggeredState(s, nowMs);
        await this.notifications.markDelivered(s.id, nowMs);
      }

      if (settings.general.missedReminderBehavior === 'summarize') {
        this.notifications.showMissedSummary(stale.length, settings);
      } else if (settings.general.missedReminderBehavior === 'deliverLatest') {
        const latest = stale[stale.length - 1];
        // Never replay old Azan audio for stale reminders!
        await this.notifications.dispatchEventNotification(latest, settings, false, this.handlers);
      }
    }

    for (const evt of timely) {
      if (!this.coordinator.isOwner()) return;
      if (await this.notifications.hasDelivered(evt.id, nowMs)) {
        if (evt.category === 'hydration') this.hydrationService.markTriggered(nowMs);
        continue;
      }
      await this.notifications.markDelivered(evt.id, nowMs);
      await this.advanceTriggeredState(evt, nowMs);

      const isQuiet = this.reminderManager.isQuietHoursActive(settings, nowMs);
      const isFocusMode = this.pomodoroService.isFocusModeActive(settings, nowMs);

      let audioStarted = false;
      if (
        (evt.category === 'salah' ||
          evt.category === 'jumuah' ||
          evt.category === 'salahAdvance' ||
          evt.category === 'jumuahPrep') &&
        evt.payload?.prayer &&
        evt.payload.isAudioEligible
      ) {
        const prayerDateKey = evt.id.split(':')[1] ?? 'today';
        const audioResult = await this.audioService.playPrayerAzan(evt.payload.prayer, settings, {
          eventId: `azan:${prayerDateKey}:${evt.payload.prayer}`,
          isQuietHours: isQuiet,
          isFocusMode
        });
        audioStarted = audioResult.played;
        if (!audioStarted && audioResult.reason) {
          this.logger.info('Scheduled Azan did not play', {
            prayer: evt.payload.prayer,
            reason: audioResult.reason
          });
        }
      }

      // Suppress non-essential notifications during quiet hours
      if (isQuiet && !evt.isEssential) {
        continue;
      }

      // If this was purely an audio-only pre-prayer trigger, skip extra toast
      if (evt.payload?.audioOnly) {
        continue;
      }

      await this.notifications.dispatchEventNotification(
        evt,
        settings,
        audioStarted || this.audioService.getState().status === 'playing',
        this.handlers
      );
    }
  }

  private async advanceTriggeredState(evt: ScheduledEvent, nowMs: number): Promise<void> {
    if (evt.category === 'hydration') {
      this.hydrationService.markTriggered(nowMs);
    } else if (evt.category === 'wellness' && evt.payload?.wellnessType) {
      this.wellnessService.markTriggered(evt.payload.wellnessType, nowMs);
    } else if (evt.category === 'custom' && evt.payload?.customReminderId) {
      await this.customReminderService.markTriggered(evt.payload.customReminderId, nowMs);
    }
  }

  private emitChange(): void {
    for (const listener of this.changeListeners) {
      listener();
    }
  }
}
