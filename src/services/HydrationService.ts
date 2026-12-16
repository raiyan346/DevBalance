import { STORAGE_KEYS } from '../config/constants';
import type { HistoryManager } from '../storage/HistoryManager';
import type { StorageManager } from '../storage/StorageManager';
import type { DailyHydrationRecord, DevBalanceSettings } from '../types';
import { getDateKeyInZone, isTimeInWindow } from '../utils/time';

export class HydrationService {
  private interval?: number;
  get isSnoozed() {
    return this.snoozeUntil !== null;
  }
  private lastReminderAt: number | null = null;
  private snoozeUntil: number | null = null;

  constructor(
    private readonly history: HistoryManager,
    private readonly storage: StorageManager
  ) {
    const savedSnooze = this.storage.getState<number>(STORAGE_KEYS.HYDRATION_SNOOZE_UNTIL);
    if (
      typeof savedSnooze === 'number' &&
      Number.isFinite(savedSnooze) &&
      savedSnooze > Date.now()
    ) {
      this.snoozeUntil = savedSnooze;
    }
  }

  getTodayDateKey(settings: DevBalanceSettings, nowMs = Date.now()): string {
    return getDateKeyInZone(nowMs, settings.salah.location.timezone);
  }

  getTodayHydration(settings: DevBalanceSettings, nowMs = Date.now()): DailyHydrationRecord {
    const dateKey = this.getTodayDateKey(settings, nowMs);
    return this.history.getHydrationForDate(dateKey, settings.hydration.dailyGoalMl);
  }

  async logWater(
    amountMl: number,
    settings: DevBalanceSettings,
    nowMs = Date.now(),
    note?: string
  ): Promise<DailyHydrationRecord> {
    const dateKey = this.getTodayDateKey(settings, nowMs);
    const updated = await this.history.logWater(
      amountMl,
      dateKey,
      settings.hydration.dailyGoalMl,
      nowMs,
      note
    );
    // Reset interval timer cleanly from the logged moment and clear any active snooze
    this.lastReminderAt = nowMs;
    this.interval = settings.hydration.intervalMinutes;
    await this.clearSnooze();
    return updated;
  }

  async undoLastWater(
    settings: DevBalanceSettings,
    nowMs = Date.now()
  ): Promise<DailyHydrationRecord> {
    const dateKey = this.getTodayDateKey(settings, nowMs);
    return this.history.undoLastWater(dateKey, settings.hydration.dailyGoalMl);
  }

  async editWaterEntry(entryId: string, amountMl: number): Promise<boolean> {
    const result = await this.history.editWaterEntry(entryId, amountMl);
    return result.updated;
  }

  async deleteWaterEntry(entryId: string): Promise<boolean> {
    return this.history.deleteWaterEntry(entryId);
  }

  async snooze(minutes: number, nowMs = Date.now()): Promise<number> {
    const until = nowMs + minutes * 60_000;
    this.snoozeUntil = until;
    await this.storage.setState(STORAGE_KEYS.HYDRATION_SNOOZE_UNTIL, until);
    return until;
  }

  async clearSnooze(): Promise<void> {
    this.snoozeUntil = null;
    await this.storage.setState(STORAGE_KEYS.HYDRATION_SNOOZE_UNTIL, null);
  }

  adoptDeadline(
    deadline: import('../core/SchedulerCoordinator').WaterDeadline | undefined,
    settings: DevBalanceSettings
  ) {
    if (
      !deadline ||
      !Number.isFinite(deadline.at) ||
      deadline.minutes !== settings.hydration.intervalMinutes
    )
      return;
    this.interval = deadline.minutes;
    this.lastReminderAt = deadline.at - deadline.minutes * 60000;
    this.snoozeUntil = deadline.snoozed ? deadline.at : null;
  }
  markTriggered(nowMs: number): void {
    this.lastReminderAt = nowMs;
    this.snoozeUntil = null;
  }

  getNextReminderTimestamp(settings: DevBalanceSettings, nowMs = Date.now()): number | null {
    if (!settings.hydration.enabled || settings.general.remindersPaused) {
      this.interval = undefined;
      return null;
    }
    const minutes = settings.hydration.intervalMinutes;
    if (this.interval !== minutes) {
      this.interval = minutes;
      this.lastReminderAt = nowMs;
    }
    // Only the scheduler consumes a due deadline. Reading a snapshot must never skip it.
    if (this.snoozeUntil !== null) return this.snoozeUntil;
    const candidate = (this.lastReminderAt ?? nowMs) + minutes * 60_000;

    // If working hours are enabled and respected, ensure candidate falls inside working hours
    if (settings.hydration.respectWorkingHours && settings.notifications.workingHoursEnabled) {
      const tz = settings.salah.location.timezone;
      const inHours = isTimeInWindow(
        candidate,
        settings.notifications.workingHoursStart,
        settings.notifications.workingHoursEnd,
        tz
      );
      if (!inHours) {
        // Advance in 5-minute steps up to 24h to locate next working window start cleanly
        for (let step = 1; step <= 288; step += 1) {
          const probe = candidate + step * 5 * 60_000;
          if (
            isTimeInWindow(
              probe,
              settings.notifications.workingHoursStart,
              settings.notifications.workingHoursEnd,
              tz
            )
          ) {
            return probe;
          }
        }
      }
    }

    return candidate;
  }
}
