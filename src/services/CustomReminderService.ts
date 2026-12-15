import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { STORAGE_KEYS } from '../config/constants';
import type { HistoryManager } from '../storage/HistoryManager';
import type { StorageManager } from '../storage/StorageManager';
import type { CustomReminder, DevBalanceSettings } from '../types';
import { getDateKeyInZone, getSafeTimezone } from '../utils/time';
import { CustomReminderInputSchema, CustomReminderSchema } from '../validation/schemas';

export class CustomReminderService {
  private reminders: CustomReminder[] = [];

  constructor(
    private readonly storage: StorageManager,
    private readonly history: HistoryManager
  ) {
    this.reminders = this.loadPersisted();
  }

  list(): CustomReminder[] {
    return structuredClone(this.reminders);
  }

  async create(
    input: Omit<CustomReminder, 'id' | 'createdAt' | 'updatedAt'>,
    nowMs = Date.now()
  ): Promise<CustomReminder> {
    const parsed = CustomReminderInputSchema.parse(input);
    const nowIso = new Date(nowMs).toISOString();
    const created: CustomReminder = {
      ...parsed,
      id: randomUUID(),
      createdAt: nowIso,
      updatedAt: nowIso
    };
    this.reminders.push(created);
    await this.persist();
    return structuredClone(created);
  }

  async update(reminder: CustomReminder, nowMs = Date.now()): Promise<CustomReminder> {
    const parsed = CustomReminderSchema.parse(reminder);
    const idx = this.reminders.findIndex((r) => r.id === parsed.id);
    if (idx === -1) {
      throw new Error('Reminder not found.');
    }
    const updated: CustomReminder = {
      ...parsed,
      updatedAt: new Date(nowMs).toISOString()
    };
    this.reminders[idx] = updated;
    await this.persist();
    return structuredClone(updated);
  }

  async delete(id: string): Promise<boolean> {
    const prevLen = this.reminders.length;
    this.reminders = this.reminders.filter((r) => r.id !== id);
    if (this.reminders.length !== prevLen) {
      await this.persist();
      return true;
    }
    return false;
  }

  async bulkDelete(ids: string[]): Promise<number> {
    const idSet = new Set(ids);
    const prevLen = this.reminders.length;
    this.reminders = this.reminders.filter((r) => !idSet.has(r.id));
    const removed = prevLen - this.reminders.length;
    if (removed > 0) {
      await this.persist();
    }
    return removed;
  }

  async duplicate(id: string, nowMs = Date.now()): Promise<CustomReminder | null> {
    const source = this.reminders.find((r) => r.id === id);
    if (!source) {
      return null;
    }
    const nowIso = new Date(nowMs).toISOString();
    const copy: CustomReminder = {
      ...structuredClone(source),
      id: randomUUID(),
      title: `${source.title} (Copy)`,
      completed: false,
      lastCompletedAt: undefined,
      lastTriggeredAt: undefined,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    this.reminders.push(copy);
    await this.persist();
    return structuredClone(copy);
  }

  async toggleEnabled(id: string, enabled: boolean, nowMs = Date.now()): Promise<CustomReminder | null> {
    const target = this.reminders.find((r) => r.id === id);
    if (!target) {
      return null;
    }
    target.enabled = enabled;
    target.updatedAt = new Date(nowMs).toISOString();
    await this.persist();
    return structuredClone(target);
  }

  async markComplete(
    id: string,
    settings: DevBalanceSettings,
    nowMs = Date.now()
  ): Promise<CustomReminder | null> {
    const target = this.reminders.find((r) => r.id === id);
    if (!target) {
      return null;
    }
    target.lastCompletedAt = new Date(nowMs).toISOString();
    target.updatedAt = target.lastCompletedAt;
    if (target.recurrence.type === 'once') {
      target.completed = true;
      target.enabled = false;
    }
    await this.persist();
    const dateKey = getDateKeyInZone(nowMs, settings.salah.location.timezone);
    await this.history.recordCustomReminderCompletion(target.id, target.title, nowMs, dateKey);
    return structuredClone(target);
  }

  async markTriggered(id: string, nowMs = Date.now()): Promise<void> {
    const target = this.reminders.find((r) => r.id === id);
    if (!target) {
      return;
    }
    target.lastTriggeredAt = new Date(nowMs).toISOString();
    if (target.recurrence.type === 'once') {
      target.enabled = false;
      target.completed = true;
    }
    target.updatedAt = new Date(nowMs).toISOString();
    await this.persist();
  }

  async snoozeReminder(id: string, minutes: number, nowMs = Date.now()): Promise<number | null> {
    const target = this.reminders.find((r) => r.id === id);
    if (!target) {
      return null;
    }
    const nextMs = nowMs + minutes * 60_000;
    if (target.recurrence.type === 'once') {
      target.enabled = true;
      target.completed = false;
      target.scheduledAt = new Date(nextMs).toISOString();
      await this.persist();
    }
    return nextMs;
  }

  computeNextOccurrence(
    reminder: CustomReminder,
    timezone: string,
    nowMs = Date.now()
  ): number | null {
    if (!reminder.enabled) {
      return null;
    }

    const safeTz = getSafeTimezone(timezone);
    const baseDt = DateTime.fromISO(reminder.scheduledAt, { zone: safeTz });
    if (!baseDt.isValid) {
      return null;
    }

    const nowDt = DateTime.fromMillis(nowMs, { zone: safeTz });
    const rule = reminder.recurrence;

    if (rule.type === 'once') {
      if (reminder.completed) return null;
      const ts = baseDt.toMillis();
      return ts > nowMs - 60_000 ? ts : null;
    }

    if (rule.type === 'interval') {
      const intervalMins = Math.max(1, rule.intervalMinutes ?? 60);
      const baseMs = baseDt.toMillis();
      if (baseMs > nowMs) {
        return baseMs;
      }
      const intervalMs = intervalMins * 60_000;
      const elapsed = nowMs - baseMs;
      const steps = Math.floor(elapsed / intervalMs) + 1;
      return baseMs + steps * intervalMs;
    }

    if (rule.type === 'daily') {
      let candidate = nowDt.set({
        hour: baseDt.hour,
        minute: baseDt.minute,
        second: 0,
        millisecond: 0
      });
      if (candidate.toMillis() < baseDt.toMillis()) {
        candidate = baseDt;
      }
      if (candidate.toMillis() <= nowMs) {
        candidate = candidate.plus({ days: 1 });
      }
      return candidate.toMillis();
    }

    if (rule.type === 'weekly') {
      const candidate = nowDt.set({
        hour: baseDt.hour,
        minute: baseDt.minute,
        second: 0,
        millisecond: 0
      });
      const targetWeekday = baseDt.weekday;
      for (let i = 0; i < 8; i += 1) {
        const probe = candidate.plus({ days: i });
        if (probe.weekday === targetWeekday && probe.toMillis() > nowMs && probe.toMillis() >= baseDt.toMillis()) {
          return probe.toMillis();
        }
      }
      return null;
    }

    if (rule.type === 'weekdays') {
      const allowed = new Set(rule.weekdays && rule.weekdays.length > 0 ? rule.weekdays : [1, 2, 3, 4, 5]);
      const baseTimeToday = nowDt.set({
        hour: baseDt.hour,
        minute: baseDt.minute,
        second: 0,
        millisecond: 0
      });
      for (let i = 0; i < 14; i += 1) {
        const probe = baseTimeToday.plus({ days: i });
        if (allowed.has(probe.weekday) && probe.toMillis() > nowMs && probe.toMillis() >= baseDt.toMillis()) {
          return probe.toMillis();
        }
      }
      return null;
    }

    if (rule.type === 'monthly') {
      const desiredDay = rule.dayOfMonth ?? baseDt.day;
      for (let monthOffset = 0; monthOffset < 13; monthOffset += 1) {
        const monthDt = nowDt.plus({ months: monthOffset });
        const clampedDay = Math.min(desiredDay, monthDt.daysInMonth ?? 28);
        const probe = monthDt.set({
          day: clampedDay,
          hour: baseDt.hour,
          minute: baseDt.minute,
          second: 0,
          millisecond: 0
        });
        if (probe.toMillis() > nowMs && probe.toMillis() >= baseDt.toMillis()) {
          return probe.toMillis();
        }
      }
      return null;
    }

    return null;
  }

  private loadPersisted(): CustomReminder[] {
    const raw = this.storage.getState<unknown>(STORAGE_KEYS.CUSTOM_REMINDERS);
    if (!Array.isArray(raw)) {
      return [];
    }
    const valid: CustomReminder[] = [];
    for (const item of raw) {
      const parsed = CustomReminderSchema.safeParse(item);
      if (parsed.success) {
        valid.push(parsed.data);
      }
    }
    return valid;
  }

  private async persist(): Promise<void> {
    await this.storage.setState(STORAGE_KEYS.CUSTOM_REMINDERS, this.reminders);
  }
}
