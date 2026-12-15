import { randomUUID } from 'node:crypto';
import { FILE_NAMES } from '../config/constants';
import type {
  DailyHydrationRecord,
  DevBalanceHistory,
  FocusSessionRecord,
  PrayerCompletionRecord,
  PrayerOrJumuahName,
  WellnessBreakRecord,
  WellnessReminderType
} from '../types';
import type { Logger } from '../utils/logger';
import { getLocalDateKey } from '../utils/time';
import { DevBalanceHistorySchema } from '../validation/schemas';
import type { StorageManager } from './StorageManager';

export function createEmptyHistory(): DevBalanceHistory {
  return {
    version: 1,
    hydrationByDate: {},
    prayerByDate: {},
    focusSessions: [],
    wellnessBreaks: [],
    customReminderLogs: []
  };
}

export class HistoryManager {
  private history: DevBalanceHistory = createEmptyHistory();
  private loaded = false;

  constructor(
    private readonly storage: StorageManager,
    private readonly logger: Logger
  ) {}

  async load(): Promise<{ recoveredFromCorruption: boolean }> {
    const { data, corrupted } = await this.storage.readJsonFile<unknown>(FILE_NAMES.HISTORY);
    if (!data) {
      this.history = createEmptyHistory();
      this.loaded = true;
      return { recoveredFromCorruption: corrupted };
    }

    const parsed = DevBalanceHistorySchema.safeParse(data);
    if (!parsed.success) {
      this.logger.warn('History schema mismatch; resetting safely');
      this.history = createEmptyHistory();
      this.loaded = true;
      return { recoveredFromCorruption: true };
    }

    this.history = parsed.data as DevBalanceHistory;
    this.loaded = true;
    return { recoveredFromCorruption: false };
  }

  getHistory(): DevBalanceHistory {
    return structuredClone(this.history);
  }

  getHydrationForDate(dateKey: string, defaultGoalMl: number): DailyHydrationRecord {
    const existing = this.history.hydrationByDate[dateKey];
    if (existing) {
      return structuredClone(existing);
    }
    return {
      dateKey,
      goalMl: defaultGoalMl,
      totalMl: 0,
      entries: []
    };
  }

  async updateWaterGoal(dateKey: string, goalMl: number) {
    const today = this.history.hydrationByDate[dateKey];
    if (today && today.goalMl !== goalMl) {
      today.goalMl = goalMl;
      await this.persist();
    }
  }

  async logWater(
    amountMl: number,
    dateKey: string,
    goalMl: number,
    timestamp = Date.now(),
    note?: string
  ): Promise<DailyHydrationRecord> {
    await this.ensureLoaded();
    const record = this.history.hydrationByDate[dateKey] ?? {
      dateKey,
      goalMl,
      totalMl: 0,
      entries: []
    };
    record.goalMl = goalMl;
    record.entries.push({
      id: randomUUID(),
      amountMl,
      timestamp,
      note
    });
    record.totalMl = record.entries.reduce((sum, entry) => sum + entry.amountMl, 0);
    this.history.hydrationByDate[dateKey] = record;
    await this.persist();
    return structuredClone(record);
  }

  async undoLastWater(dateKey: string, goalMl: number): Promise<DailyHydrationRecord> {
    await this.ensureLoaded();
    const record = this.history.hydrationByDate[dateKey];
    if (!record || record.entries.length === 0) {
      return this.getHydrationForDate(dateKey, goalMl);
    }
    record.entries.pop();
    record.totalMl = record.entries.reduce((sum, entry) => sum + entry.amountMl, 0);
    await this.persist();
    return structuredClone(record);
  }

  async editWaterEntry(
    entryId: string,
    amountMl: number
  ): Promise<{ updated: boolean; dateKey?: string }> {
    await this.ensureLoaded();
    for (const [dateKey, record] of Object.entries(this.history.hydrationByDate)) {
      const target = record.entries.find((e) => e.id === entryId);
      if (target) {
        target.amountMl = amountMl;
        record.totalMl = record.entries.reduce((sum, entry) => sum + entry.amountMl, 0);
        await this.persist();
        return { updated: true, dateKey };
      }
    }
    return { updated: false };
  }

  async deleteWaterEntry(entryId: string): Promise<boolean> {
    await this.ensureLoaded();
    for (const record of Object.values(this.history.hydrationByDate)) {
      const idx = record.entries.findIndex((e) => e.id === entryId);
      if (idx !== -1) {
        record.entries.splice(idx, 1);
        record.totalMl = record.entries.reduce((sum, entry) => sum + entry.amountMl, 0);
        await this.persist();
        return true;
      }
    }
    return false;
  }

  getPrayerCompletion(dateKey: string): PrayerCompletionRecord {
    return (
      structuredClone(this.history.prayerByDate[dateKey]) ?? {
        dateKey,
        completed: {}
      }
    );
  }

  async markPrayerComplete(
    dateKey: string,
    prayer: PrayerOrJumuahName,
    completed: boolean,
    timestamp = Date.now()
  ): Promise<PrayerCompletionRecord> {
    await this.ensureLoaded();
    const record = this.history.prayerByDate[dateKey] ?? {
      dateKey,
      completed: {}
    };
    if (completed) {
      record.completed[prayer] = timestamp;
    } else {
      delete record.completed[prayer];
    }
    this.history.prayerByDate[dateKey] = record;
    await this.persist();
    return structuredClone(record);
  }

  async recordFocusSession(
    type: FocusSessionRecord['type'],
    durationMinutes: number,
    startedAt: number,
    completedAt = Date.now(),
    dateKey = getLocalDateKey(completedAt)
  ): Promise<FocusSessionRecord> {
    await this.ensureLoaded();
    const session: FocusSessionRecord = {
      id: randomUUID(),
      startedAt,
      completedAt,
      durationMinutes,
      type,
      dateKey
    };
    this.history.focusSessions.push(session);
    await this.persist();
    return session;
  }

  async recordWellnessBreak(
    type: WellnessReminderType,
    durationSeconds: number,
    completedAt = Date.now(),
    dateKey = getLocalDateKey(completedAt)
  ): Promise<WellnessBreakRecord> {
    await this.ensureLoaded();
    const entry: WellnessBreakRecord = {
      id: randomUUID(),
      type,
      completedAt,
      durationSeconds,
      dateKey
    };
    this.history.wellnessBreaks.push(entry);
    await this.persist();
    return entry;
  }

  async recordCustomReminderCompletion(
    reminderId: string,
    title: string,
    completedAt = Date.now(),
    dateKey = getLocalDateKey(completedAt)
  ): Promise<void> {
    await this.ensureLoaded();
    this.history.customReminderLogs.push({
      id: randomUUID(),
      reminderId,
      title,
      completedAt,
      dateKey
    });
    await this.persist();
  }

  async deleteHistoryItem(
    kind: 'hydration' | 'focus' | 'wellness' | 'prayer',
    dateKey?: string,
    id?: string
  ): Promise<void> {
    await this.ensureLoaded();
    if (kind === 'hydration') {
      if (id) {
        await this.deleteWaterEntry(id);
        return;
      }
      if (dateKey && this.history.hydrationByDate[dateKey]) {
        delete this.history.hydrationByDate[dateKey];
      }
    } else if (kind === 'prayer' && dateKey) {
      delete this.history.prayerByDate[dateKey];
    } else if (kind === 'focus' && id) {
      this.history.focusSessions = this.history.focusSessions.filter((s) => s.id !== id);
    } else if (kind === 'wellness' && id) {
      this.history.wellnessBreaks = this.history.wellnessBreaks.filter((w) => w.id !== id);
    }
    await this.persist();
  }

  async resetAll(): Promise<void> {
    this.history = createEmptyHistory();
    this.loaded = true;
    await this.persist();
  }

  private async ensureLoaded(): Promise<void> {
    if (!this.loaded) {
      await this.load();
    }
  }

  private async persist(): Promise<void> {
    await this.storage.writeJsonFileAtomic(FILE_NAMES.HISTORY, this.history);
  }
}
