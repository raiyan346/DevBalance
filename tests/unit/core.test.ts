import { expect, it, vi } from 'vitest';
import { createDefaultSettings } from '../../src/config/defaults';
import { PrayerService } from '../../src/services/PrayerService';
import { FridayService } from '../../src/services/FridayService';
import { EventQueue } from '../../src/core/EventQueue';
import { Scheduler } from '../../src/core/Scheduler';
import type { ScheduledEvent } from '../../src/types';
import { DevBalanceSettingsSchema, WebviewMessageSchema } from '../../src/validation/schemas';
import type { HistoryManager } from '../../src/storage/HistoryManager';
import type { Logger } from '../../src/utils/logger';
const settings = createDefaultSettings();
const service = new PrayerService(
  { getPrayerCompletion: () => ({ completed: {} }) } as unknown as HistoryManager,
  console as unknown as Logger
);
it('accepts defaults and starts silent', () => {
  expect(DevBalanceSettingsSchema.parse(settings).audio.enabled).toBe(false);
});
it.each([-1, 0, 999999])('rejects invalid intake %i', (amountMl) => {
  expect(WebviewMessageSchema.safeParse({ type: 'logWater', amountMl }).success).toBe(false);
});
it('orders simultaneous reminders, deduplicates and drains once', () => {
  const q = new EventQueue();
  const e = {
    id: 'a',
    category: 'hydration' as const,
    title: 'Water',
    body: '',
    triggerAt: 10,
    priority: 1
  };
  q.setEvents([e, e, { ...e, id: 'b', priority: 5 }, { ...e, id: 'c', triggerAt: 12 }]);
  expect(q.drainDueEvents(10).map((item) => item.id)).toEqual(['b', 'a']);
  expect(q.drainDueEvents(10)).toEqual([]);
  expect(q.peekNext()?.id).toBe('c');
});
it('keeps Dhuhr until a mosque time is set', () => {
  expect(
    new FridayService().evaluateFriday('2026-12-18', 'Asia/Kolkata', settings.friday)
  ).toMatchObject({ jumuahActive: false, jumuahNeedsConfiguration: true });
});
it('uses the configured Friday time and restores Dhuhr on Saturday', () => {
  const config = createDefaultSettings();
  config.friday.congregationTime = '13:00';
  const friday = service.getDailySchedule(config, Date.parse('2026-12-18T00:00Z'));
  expect(friday.prayers.map((p) => p.name)).toEqual(['fajr', 'jumuah', 'asr', 'maghrib', 'isha']);
  expect(friday.prayers[1].timestamp).toBe(Date.parse('2026-12-18T07:30Z'));
  const saturday = service.getDailySchedule(config, Date.parse('2026-12-19T00:00Z'));
  expect(saturday.prayers[1].name).toBe('dhuhr');
  expect(saturday.prayers[0].timestamp).toBeGreaterThan(friday.prayers[4].timestamp);
});
import { HydrationService } from '../../src/services/HydrationService';
import { WellnessService } from '../../src/services/WellnessService';
import type { StorageManager } from '../../src/storage/StorageManager';
it('does not postpone water reminders on a dashboard refresh', async () => {
  const storage = {
    getState: () => undefined,
    setState: async () => {}
  } as unknown as StorageManager;
  const water = new HydrationService({} as HistoryManager, storage);
  const first = water.getNextReminderTimestamp(settings, 100);
  expect(first).toBe(100 + 30 * 60000);
  expect(water.getNextReminderTimestamp(settings, 30100)).toBe(first);
  await water.snooze(5, 30100);
  expect(water.getNextReminderTimestamp(settings, 30200)).toBe(330100);
  const paused = createDefaultSettings();
  paused.general.remindersPaused = true;
  expect(water.getNextReminderTimestamp(paused, 30200)).toBeNull();
});
it('keeps independent wellness deadlines across refreshes', () => {
  const breaks = new WellnessService(
    {} as HistoryManager,
    { getState: () => undefined } as unknown as StorageManager
  );
  const first = breaks.getNextTimestamps(settings, 100);
  expect(first.eyeRest).toBe(1200100);
  expect(first.stand).toBeUndefined();
  expect(breaks.getNextTimestamps(settings, 30100)).toEqual(first);
});
import { AudioService } from '../../src/services/AudioService';
import type { AudioAdapter } from '../../src/audio/AudioAdapter';
it.each(['disabled', 'prayer', 'quiet', 'focus'])('blocks automatic audio: %s', async (reason) => {
  const audio = new AudioService(
    process.cwd(),
    {} as StorageManager,
    console as unknown as Logger,
    {} as AudioAdapter
  );
  const config = createDefaultSettings();
  config.audio.enabled = reason !== 'disabled';
  config.audio.perPrayer.fajr = reason !== 'prayer';
  const result = await audio.playPrayerAzan('fajr', config, {
    eventId: 'test',
    isQuietHours: reason === 'quiet',
    isFocusMode: reason === 'focus'
  });
  expect(result.played).toBe(false);
  expect(audio.getState().status).toBe('idle');
});

it('plays scheduled Azan on the matching Friday preparation reminder', async () => {
  const settings = createDefaultSettings();
  settings.audio.enabled = true;
  const now = Date.parse('2026-12-18T07:15:00Z');
  const event: ScheduledEvent = {
    id: 'jumuahPrep:2026-12-18:15',
    category: 'jumuahPrep',
    title: 'Jumuah',
    body: 'Jumuah starts in 15 minutes',
    triggerAt: now,
    priority: 82,
    isEssential: true,
    payload: { prayer: 'jumuah', isAudioEligible: true, isAdvance: true }
  };
  let delivered = false;
  const playPrayerAzan = vi.fn().mockResolvedValue({ played: true });
  const dispatchEventNotification = vi.fn().mockResolvedValue(undefined);
  const handlers = {};
  const scheduler = new Scheduler(
    ...([
      { getSettings: () => settings },
      {
        buildUpcomingEvents: () => (delivered ? [] : [event]),
        isQuietHoursActive: () => false
      },
      {
        hasDelivered: async () => delivered,
        markDelivered: async () => {
          delivered = true;
        },
        dispatchEventNotification
      },
      { playPrayerAzan },
      {},
      {},
      {},
      { isFocusModeActive: () => false },
      {},
      { isOwner: () => true, release: () => {} },
      { info: () => {} },
      handlers,
      () => now
    ] as unknown as ConstructorParameters<typeof Scheduler>)
  );
  try {
    await scheduler.reconcile();
    await scheduler.reconcile();
    expect(playPrayerAzan).toHaveBeenCalledTimes(1);
    expect(playPrayerAzan).toHaveBeenCalledWith('jumuah', settings, {
      eventId: 'azan:2026-12-18:jumuah',
      isQuietHours: false,
      isFocusMode: false
    });
    expect(dispatchEventNotification).toHaveBeenCalledTimes(1);
    expect(dispatchEventNotification).toHaveBeenCalledWith(event, settings, true, handlers);
  } finally {
    scheduler.dispose();
  }
});
it('delivers the due water reminder and snooze exactly once, then restarts from the drink', async () => {
  const config = createDefaultSettings();
  config.hydration.intervalMinutes = 1;
  const history = { logWater: vi.fn().mockResolvedValue({}) } as unknown as HistoryManager;
  const water = new HydrationService(history, {
    getState: () => undefined,
    setState: async () => {}
  } as unknown as StorageManager);
  let now = 1000;
  const due = () => water.getNextReminderTimestamp(config, now)!;
  const dispatch = vi.fn();
  const scheduler = new Scheduler(
    ...([
      { getSettings: () => config },
      {
        buildUpcomingEvents: () => [
          { id: String(due()), category: 'hydration', triggerAt: due(), priority: 60 }
        ],
        isQuietHoursActive: () => false
      },
      {
        hasDelivered: async () => false,
        markDelivered: async () => {},
        dispatchEventNotification: dispatch
      },
      { getState: () => ({ status: 'idle' }) },
      water,
      {},
      {},
      { isFocusModeActive: () => false },
      {},
      { isOwner: () => true, release: () => {} },
      { info: () => {} },
      {},
      () => now
    ] as unknown as ConstructorParameters<typeof Scheduler>)
  );
  try {
    await scheduler.reconcile();
    now = 61001;
    expect(due()).toBe(61000);
    await scheduler.reconcile();
    await scheduler.reconcile();
    expect(dispatch).toHaveBeenCalledTimes(1);
    await water.snooze(5, now);
    now += 300000;
    expect(due()).toBe(now);
    await scheduler.reconcile();
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(history.logWater).not.toHaveBeenCalled();
    now += 8000;
    await water.logWater(250, config, now);
    expect(due()).toBe(now + 60000);
    expect(history.logWater).toHaveBeenCalledTimes(1);
    now += 2000;
    config.hydration.intervalMinutes = 17;
    expect(due()).toBe(now + 17 * 60000);
  } finally {
    scheduler.dispose();
  }
});
import { mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SchedulerCoordinator } from '../../src/core/SchedulerCoordinator';
it('transfers one active hydration schedule to the focused VS Code window', () => {
  const dir = mkdtempSync(join(tmpdir(), 'buddy-lease-'));
  const first = new SchedulerCoordinator(dir, console as unknown as Logger);
  const next = new SchedulerCoordinator(dir, console as unknown as Logger);
  try {
    expect(first.start()).toBe(true);
    expect(next.start()).toBe(false);
    const due = { at: Date.now() + 60000, minutes: 1, snoozed: true };
    first.publishWater(due);
    expect(next.focus()).toBe(true);
    expect(first.isOwner()).toBe(false);
    expect(first.tryAcquireOrRenew()).toBe(false);
    expect(next.isOwner()).toBe(true);
    expect(next.waterDeadline()).toEqual(due);
    const water = new HydrationService(
      {} as HistoryManager,
      { getState: () => undefined } as unknown as StorageManager
    );
    const config = createDefaultSettings();
    config.hydration.intervalMinutes = 1;
    water.adoptDeadline(next.waterDeadline(), config);
    expect(water.getNextReminderTimestamp(config, due.at - 5000)).toBe(due.at);
    expect(water.isSnoozed).toBe(true);
    expect(first.focus()).toBe(true);
    expect(next.isOwner()).toBe(false);
    expect(first.waterDeadline()).toEqual(due);
  } finally {
    first.release();
    next.release();
    rmdirSync(dir);
  }
});
