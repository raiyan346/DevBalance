import { DateTime } from 'luxon';
import type { CustomReminderService } from '../services/CustomReminderService';
import type { HydrationService } from '../services/HydrationService';
import type { PomodoroService } from '../services/PomodoroService';
import type { PrayerService } from '../services/PrayerService';
import type { WellnessService } from '../services/WellnessService';
import type { DevBalanceSettings, ScheduledEvent, WellnessReminderType } from '../types';
import { t } from '../utils/i18n';
import { getSafeTimezone, isTimeInWindow } from '../utils/time';

const WELLNESS_TYPES: WellnessReminderType[] = ['eyeRest', 'stretch', 'stand', 'walk', 'posture'];

export class ReminderManager {
  private readonly snoozedOneOffEvents: ScheduledEvent[] = [];

  constructor(
    private readonly hydration: HydrationService,
    private readonly prayer: PrayerService,
    private readonly wellness: WellnessService,
    private readonly pomodoro: PomodoroService,
    private readonly customReminders: CustomReminderService
  ) {}

  addSnoozedEvent(event: ScheduledEvent): void {
    this.snoozedOneOffEvents.push(event);
  }

  pruneExpiredSnoozes(nowMs: number): void {
    for (let i = this.snoozedOneOffEvents.length - 1; i >= 0; i -= 1) {
      if (this.snoozedOneOffEvents[i].triggerAt < nowMs - 10 * 60_000) {
        this.snoozedOneOffEvents.splice(i, 1);
      }
    }
  }

  isQuietHoursActive(settings: DevBalanceSettings, nowMs = Date.now()): boolean {
    if (!settings.notifications.respectQuietHours) {
      return false;
    }
    return isTimeInWindow(
      nowMs,
      settings.notifications.quietHoursStart,
      settings.notifications.quietHoursEnd,
      settings.salah.location.timezone
    );
  }

  buildUpcomingEvents(settings: DevBalanceSettings, nowMs = Date.now()): ScheduledEvent[] {
    this.pruneExpiredSnoozes(nowMs);
    const events: ScheduledEvent[] = [];
    const lang = settings.general.language;
    const tz = getSafeTimezone(settings.salah.location.timezone);

    // Always schedule midnight rollover in the user's configured timezone so daily prayers & hydration reset cleanly
    const nextMidnight = DateTime.fromMillis(nowMs, { zone: tz }).plus({ days: 1 }).startOf('day');
    events.push({
      id: `midnight:${nextMidnight.toFormat('yyyy-MM-dd')}`,
      category: 'midnightRollover',
      title: 'Midnight Rollover',
      body: '',
      triggerAt: nextMidnight.toMillis(),
      priority: 100,
      isEssential: true
    });

    // Pomodoro completion timer runs even when general reminders are paused
    const pomo = this.pomodoro.getState(settings, nowMs);
    if (pomo.isRunning && pomo.phaseEndsAt !== null) {
      const body =
        pomo.phase === 'focus'
          ? t(lang, 'notifications.pomodoroFocusDone')
          : t(lang, 'notifications.pomodoroBreakDone');
      events.push({
        id: `pomodoro:${pomo.phase}:${pomo.phaseEndsAt}`,
        category: 'pomodoro',
        title: t(lang, `focus.phases.${pomo.phase}`),
        body,
        triggerAt: pomo.phaseEndsAt,
        priority: 95,
        isEssential: true,
        payload: {
          pomodoroPhase: pomo.phase
        }
      });
    }

    if (settings.general.remindersPaused) {
      return events;
    }

    const isFocusSuppressingNonEssential =
      this.pomodoro.isFocusModeActive(settings, nowMs) &&
      settings.pomodoro.suppressNonEssentialReminders;

    // 1. Salah & Jumu'ah events for today and tomorrow
    if (settings.salah.enabled) {
      const isSalahSuppressedByFocus =
        this.pomodoro.isFocusModeActive(settings, nowMs) && settings.salah.suppressDuringFocus;

      if (!isSalahSuppressedByFocus) {
        const { todaySchedule, tomorrowSchedule, todayFridayEval, tomorrowFridayEval } =
          this.prayer.getTodayAndTomorrowEvents(settings, nowMs);

        const pushDayPrayers = (
          schedule: typeof todaySchedule,
          fridayEval: typeof todayFridayEval
        ) => {
          for (const item of schedule.prayers) {
            const isJumuah = item.name === 'jumuah';
            const category = isJumuah ? 'jumuah' : 'salah';
            const prayerLabel = t(lang, `prayers.${item.name}`);

            const audioOffsetMins = this.resolveAudioOffsetMinutes(settings);
            const audioPlaysAtMainTime = settings.audio.enabled && audioOffsetMins === 0;
            const advOffsetMins = !isJumuah ? settings.salah.advanceReminderMinutes : 0;
            const audioMergesWithAdvance =
              settings.audio.enabled && audioOffsetMins > 0 && audioOffsetMins === advOffsetMins;

            events.push({
              id: `${category}:${schedule.dateKey}:${item.name}:main`,
              category,
              title: prayerLabel,
              body: isJumuah
                ? t(lang, 'notifications.jumuahTitle')
                : t(lang, 'notifications.salahNamed', { prayer: prayerLabel }),
              triggerAt: item.timestamp,
              priority: 90,
              isEssential: true,
              payload: {
                prayer: item.name,
                isAudioEligible: audioPlaysAtMainTime
              }
            });

            // Advance visual reminder
            if (!isJumuah && advOffsetMins > 0) {
              const advTs = item.timestamp - advOffsetMins * 60_000;
              events.push({
                id: `salahAdvance:${schedule.dateKey}:${item.name}:${advOffsetMins}`,
                category: 'salahAdvance',
                title: prayerLabel,
                body: t(lang, 'notifications.salahAdvance', {
                  prayer: prayerLabel,
                  minutes: advOffsetMins
                }),
                triggerAt: advTs,
                priority: 75,
                isEssential: true,
                payload: {
                  prayer: item.name,
                  isAdvance: true,
                  isAudioEligible: audioMergesWithAdvance
                }
              });
            }

            // Friday Jumu'ah preparation reminder
            if (isJumuah && fridayEval.prepReminderTimestamp !== null) {
              const prepAudioEligible =
                settings.audio.enabled &&
                audioOffsetMins > 0 &&
                audioOffsetMins === settings.friday.prepReminderMinutes;
              events.push({
                id: `jumuahPrep:${schedule.dateKey}:${settings.friday.prepReminderMinutes}`,
                category: 'jumuahPrep',
                title: t(lang, 'prayers.jumuah'),
                body: t(lang, 'notifications.jumuahPrep', {
                  minutes: settings.friday.prepReminderMinutes
                }),
                triggerAt: fridayEval.prepReminderTimestamp,
                priority: 82,
                isEssential: true,
                payload: {
                  prayer: 'jumuah',
                  isAdvance: true,
                  isAudioEligible: prepAudioEligible
                }
              });
            }

            // Separate pre-prayer Azan audio trigger if audio timing differs from visual advance reminder
            const jumuahPrepMatchesAudio =
              isJumuah &&
              fridayEval.prepReminderTimestamp !== null &&
              audioOffsetMins === settings.friday.prepReminderMinutes;

            if (
              settings.audio.enabled &&
              audioOffsetMins > 0 &&
              !audioMergesWithAdvance &&
              !jumuahPrepMatchesAudio
            ) {
              const audioTs = item.timestamp - audioOffsetMins * 60_000;
              events.push({
                id: `salahAudio:${schedule.dateKey}:${item.name}:before${audioOffsetMins}`,
                category: 'salahAdvance',
                title: prayerLabel,
                body: t(lang, 'notifications.salahAdvance', {
                  prayer: prayerLabel,
                  minutes: audioOffsetMins
                }),
                triggerAt: audioTs,
                priority: 80,
                isEssential: true,
                payload: {
                  prayer: item.name,
                  isAdvance: true,
                  isAudioEligible: true,
                  audioOnly: true
                }
              });
            }
          }
        };

        pushDayPrayers(todaySchedule, todayFridayEval);
        pushDayPrayers(tomorrowSchedule, tomorrowFridayEval);
      }
    }

    // Non-essential reminders suppressed when focus mode is active
    if (!isFocusSuppressingNonEssential) {
      // 2. Hydration reminder
      const nextWaterAt = this.hydration.getNextReminderTimestamp(settings, nowMs);
      if (nextWaterAt !== null) {
        const slotKey = Math.floor(nextWaterAt / 60_000);
        events.push({
          id: `hydration:${slotKey}`,
          category: 'hydration',
          title: t(lang, 'hydration.title'),
          body: t(lang, 'notifications.waterTitle'),
          triggerAt: nextWaterAt,
          priority: 60
        });
      }

      // 3. Wellness reminders (Eye rest, stretch, stand, walk, posture)
      const wellnessTimes = this.wellness.getNextTimestamps(settings, nowMs);
      for (const wType of WELLNESS_TYPES) {
        const ts = wellnessTimes[wType];
        if (!ts) continue;
        const cfg = settings.wellness[wType];
        const title = t(lang, `wellness.${wType}`);
        const body =
          wType === 'eyeRest'
            ? t(lang, 'notifications.eyeRestTitle', { seconds: cfg.breakSeconds })
            : t(lang, 'notifications.wellnessTitle', { title, seconds: cfg.breakSeconds });
        const slotKey = Math.floor(ts / 60_000);
        events.push({
          id: `wellness:${wType}:${slotKey}`,
          category: 'wellness',
          title,
          body,
          triggerAt: ts,
          priority: 50,
          payload: {
            wellnessType: wType,
            breakSeconds: cfg.breakSeconds
          }
        });
      }

      // 4. Custom Reminders
      for (const reminder of this.customReminders.list()) {
        const nextTs = this.customReminders.computeNextOccurrence(reminder, tz, nowMs);
        if (nextTs !== null) {
          events.push({
            id: `custom:${reminder.id}:${nextTs}`,
            category: 'custom',
            title: reminder.title,
            body: reminder.description ?? '',
            triggerAt: nextTs,
            priority: 65,
            payload: {
              customReminderId: reminder.id
            }
          });
        }
      }
    }

    // 5. Explicit snoozed reminders (such as "Remind Later" on Salah)
    for (const snoozed of this.snoozedOneOffEvents) {
      events.push(snoozed);
    }

    return events.filter((evt) => evt.triggerAt >= nowMs - 60 * 60 * 1000);
  }

  private resolveAudioOffsetMinutes(settings: DevBalanceSettings): number {
    switch (settings.audio.timing) {
      case 'before5':
        return 5;
      case 'before10':
        return 10;
      case 'before15':
        return 15;
      case 'custom':
        return Math.max(0, settings.audio.customOffsetMinutes);
      default:
        return 0;
    }
  }
}
