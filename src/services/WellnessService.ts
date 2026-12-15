import { STORAGE_KEYS } from '../config/constants';
import type { HistoryManager } from '../storage/HistoryManager';
import type { StorageManager } from '../storage/StorageManager';
import type { ActiveWellnessBreak, DevBalanceSettings, WellnessReminderType } from '../types';
import { getDateKeyInZone } from '../utils/time';

const WELLNESS_TYPES: WellnessReminderType[] = ['eyeRest', 'stretch', 'stand', 'walk', 'posture'];

export class WellnessService {
  private lastTriggeredAt: Partial<Record<WellnessReminderType, number>> = {};
  private snoozedUntil: Partial<Record<WellnessReminderType, number>> = {};
  private activeBreak: ActiveWellnessBreak | null = null;

  constructor(
    private readonly history: HistoryManager,
    private readonly storage: StorageManager
  ) {
    const saved = this.storage.getState<Partial<Record<WellnessReminderType, number>>>(
      STORAGE_KEYS.WELLNESS_LAST_AT
    );
    if (saved && typeof saved === 'object') {
      this.lastTriggeredAt = { ...saved };
    }
  }

  getActiveBreak(nowMs = Date.now()): ActiveWellnessBreak | null {
    if (this.activeBreak && nowMs >= this.activeBreak.endsAt) {
      // Auto-clear expired break view state; completion can still be recorded explicitly
      this.activeBreak = null;
    }
    return this.activeBreak ? { ...this.activeBreak } : null;
  }

  startBreak(
    type: WellnessReminderType,
    settings: DevBalanceSettings,
    nowMs = Date.now()
  ): ActiveWellnessBreak {
    const cfg = settings.wellness[type];
    const durationSeconds = cfg.breakSeconds;
    const item: ActiveWellnessBreak = {
      type,
      durationSeconds,
      startedAt: nowMs,
      endsAt: nowMs + durationSeconds * 1000
    };
    this.activeBreak = item;
    this.lastTriggeredAt[type] = nowMs;
    delete this.snoozedUntil[type];
    void this.storage.setState(STORAGE_KEYS.WELLNESS_LAST_AT, this.lastTriggeredAt);
    return { ...item };
  }

  async completeBreak(
    type: WellnessReminderType,
    settings: DevBalanceSettings,
    nowMs = Date.now()
  ): Promise<void> {
    const cfg = settings.wellness[type];
    const dateKey = getDateKeyInZone(nowMs, settings.salah.location.timezone);
    await this.history.recordWellnessBreak(type, cfg.breakSeconds, nowMs, dateKey);
    if (this.activeBreak?.type === type) {
      this.activeBreak = null;
    }
    this.lastTriggeredAt[type] = nowMs;
    delete this.snoozedUntil[type];
    await this.storage.setState(STORAGE_KEYS.WELLNESS_LAST_AT, this.lastTriggeredAt);
  }

  skipBreak(type: WellnessReminderType, nowMs = Date.now()): void {
    if (this.activeBreak?.type === type) {
      this.activeBreak = null;
    }
    this.lastTriggeredAt[type] = nowMs;
    delete this.snoozedUntil[type];
    void this.storage.setState(STORAGE_KEYS.WELLNESS_LAST_AT, this.lastTriggeredAt);
  }

  snooze(type: WellnessReminderType, minutes = 5, nowMs = Date.now()): number {
    const until = nowMs + minutes * 60_000;
    this.snoozedUntil[type] = until;
    return until;
  }

  markTriggered(type: WellnessReminderType, nowMs: number): void {
    this.lastTriggeredAt[type] = nowMs;
    delete this.snoozedUntil[type];
    void this.storage.setState(STORAGE_KEYS.WELLNESS_LAST_AT, this.lastTriggeredAt);
  }

  getNextTimestamps(
    settings: DevBalanceSettings,
    nowMs = Date.now()
  ): Partial<Record<WellnessReminderType, number>> {
    const result: Partial<Record<WellnessReminderType, number>> = {};
    if (settings.general.remindersPaused) {
      return result;
    }

    for (const type of WELLNESS_TYPES) {
      const item = settings.wellness[type];
      if (!item.enabled) {
        continue;
      }
      const snooze = this.snoozedUntil[type];
      if (snooze && snooze > nowMs) {
        result[type] = snooze;
        continue;
      }
      const base = (this.lastTriggeredAt[type] ??= nowMs);
      let next = base + item.intervalMinutes * 60_000;
      if (next <= nowMs) {
        this.lastTriggeredAt[type] = nowMs;
        next = nowMs + item.intervalMinutes * 60_000;
      }
      result[type] = next;
    }

    return result;
  }
}
