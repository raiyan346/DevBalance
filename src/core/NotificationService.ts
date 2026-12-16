import * as vscode from 'vscode';
import { FILE_NAMES, LIMITS } from '../config/constants';
import type { StorageManager } from '../storage/StorageManager';
import type {
  DevBalanceSettings,
  PrayerOrJumuahName,
  ScheduledEvent,
  WellnessReminderType
} from '../types';
import { t } from '../utils/i18n';
import type { Logger } from '../utils/logger';

export interface NotificationHandlers {
  buddy: import('../services/MascotService').MascotService;
  onMarkPrayerComplete: (prayer: PrayerOrJumuahName) => Promise<void>;
  onRemindPrayerLater: (event: ScheduledEvent, minutes: number) => Promise<void>;
  onStopAzan: () => Promise<void>;
  onOpenPrayerSchedule: () => Promise<void>;
  onStartWellnessBreak: (type: WellnessReminderType) => Promise<void>;
  onSnoozeWellness: (type: WellnessReminderType, minutes: number) => Promise<void>;
  onSkipWellnessBreak: (type: WellnessReminderType) => Promise<void>;
  onCompleteCustomReminder: (id: string) => Promise<void>;
  onSnoozeCustomReminder: (id: string, minutes: number) => Promise<void>;
  onPomodoroNextAction: () => Promise<void>;
}

export class NotificationService {
  private deliveredLedger: Record<string, number> = {};
  private ledgerLoaded = false;

  constructor(
    private readonly storage: StorageManager,
    private readonly logger: Logger
  ) {}

  async loadLedger(refresh = false): Promise<void> {
    if (!refresh && this.ledgerLoaded) return;
    const { data } = await this.storage.readJsonFile<Record<string, number>>(
      FILE_NAMES.DELIVERED_LEDGER
    );
    if (data && typeof data === 'object') {
      this.deliveredLedger = data;
      this.pruneLedger(Date.now());
    }
    this.ledgerLoaded = true;
  }

  async hasDelivered(eventId: string, nowMs = Date.now()): Promise<boolean> {
    await this.loadLedger();
    this.pruneLedger(nowMs);
    return typeof this.deliveredLedger[eventId] === 'number';
  }

  async markDelivered(eventId: string, nowMs = Date.now()): Promise<void> {
    await this.loadLedger();
    this.deliveredLedger[eventId] = nowMs;
    this.pruneLedger(nowMs);
    try {
      await this.storage.writeJsonFileAtomic(FILE_NAMES.DELIVERED_LEDGER, this.deliveredLedger);
    } catch (err) {
      this.logger.warn(`Failed persisting delivered event ledger: ${String(err)}`);
    }
  }

  async dispatchEventNotification(
    event: ScheduledEvent,
    settings: DevBalanceSettings,
    isAudioPlaying: boolean,
    handlers: NotificationHandlers
  ): Promise<void> {
    const lang = settings.general.language;

    if (event.category === 'hydration') {
      const msg = t(lang, 'notifications.waterTitle');
      const drankLabel = t(lang, 'notifications.waterDrank');
      const snoozeLabel = t(lang, 'common.snooze');
      const dismissLabel = t(lang, 'common.dismiss');

      const buddy = handlers.buddy;
      const show = lang === 'ta' ? 'நண்பனைக் காட்டு' : 'Show Buddy';
      buddy.start(settings, false, (cue) => {
        const actions =
          cue.settings.enabled && !buddy.visible
            ? [show, drankLabel, snoozeLabel, dismissLabel]
            : [drankLabel, snoozeLabel, dismissLabel];
        void vscode.window.showInformationMessage(msg, ...actions).then((choice) => {
          if (choice === show) buddy.reveal(cue.id);
          else if (choice)
            void buddy.respond(
              cue.id,
              choice === drankLabel ? 'drink' : choice === snoozeLabel ? 'snooze' : 'dismiss'
            );
        });
      });
      return;
    }

    if (event.category === 'salah' || event.category === 'jumuah') {
      const prayer = event.payload?.prayer ?? 'dhuhr';
      const msg =
        event.category === 'jumuah'
          ? t(lang, 'notifications.jumuahTitle')
          : t(lang, 'notifications.salahNamed', {
              prayer: t(lang, `prayers.${prayer}`)
            });

      const markLabel = t(lang, 'notifications.markPrayed');
      const laterLabel = t(lang, 'notifications.remindLater');
      const openLabel = t(lang, 'notifications.openSchedule');
      const stopLabel = t(lang, 'notifications.stopAzan');

      const actions = isAudioPlaying
        ? [markLabel, laterLabel, stopLabel, openLabel]
        : [markLabel, laterLabel, openLabel];

      void vscode.window.showInformationMessage(msg, ...actions).then(async (choice) => {
        if (choice === markLabel) {
          await handlers.onMarkPrayerComplete(prayer);
        } else if (choice === laterLabel) {
          await handlers.onRemindPrayerLater(event, 10);
        } else if (choice === stopLabel) {
          await handlers.onStopAzan();
        } else if (choice === openLabel) {
          await handlers.onOpenPrayerSchedule();
        }
      });
      return;
    }

    if (event.category === 'salahAdvance' || event.category === 'jumuahPrep') {
      const openLabel = t(lang, 'notifications.openSchedule');
      const dismissLabel = t(lang, 'common.dismiss');
      void vscode.window
        .showInformationMessage(event.body, openLabel, dismissLabel)
        .then(async (choice) => {
          if (choice === openLabel) {
            await handlers.onOpenPrayerSchedule();
          }
        });
      return;
    }

    if (event.category === 'wellness' && event.payload?.wellnessType) {
      const wType = event.payload.wellnessType;
      const startLabel = t(lang, 'notifications.startBreak');
      const snoozeLabel = t(lang, 'common.snooze');
      const skipLabel = t(lang, 'common.skip');
      void vscode.window
        .showInformationMessage(event.body, startLabel, snoozeLabel, skipLabel)
        .then(async (choice) => {
          if (choice === startLabel) {
            await handlers.onStartWellnessBreak(wType);
          } else if (choice === snoozeLabel) {
            await handlers.onSnoozeWellness(wType, 5);
          } else if (choice === skipLabel) {
            await handlers.onSkipWellnessBreak(wType);
          }
        });
      return;
    }

    if (event.category === 'pomodoro') {
      const startLabel = t(lang, 'common.start');
      const dismissLabel = t(lang, 'common.dismiss');
      void vscode.window
        .showInformationMessage(event.body, startLabel, dismissLabel)
        .then(async (choice) => {
          if (choice === startLabel) {
            await handlers.onPomodoroNextAction();
          }
        });
      return;
    }

    if (event.category === 'custom' && event.payload?.customReminderId) {
      const reminderId = event.payload.customReminderId;
      const completeLabel = t(lang, 'common.complete');
      const snoozeLabel = t(lang, 'common.snooze');
      const dismissLabel = t(lang, 'common.dismiss');
      void vscode.window
        .showInformationMessage(
          `${event.title}${event.body ? ` — ${event.body}` : ''}`,
          completeLabel,
          snoozeLabel,
          dismissLabel
        )
        .then(async (choice) => {
          if (choice === completeLabel) {
            await handlers.onCompleteCustomReminder(reminderId);
          } else if (choice === snoozeLabel) {
            await handlers.onSnoozeCustomReminder(reminderId, 10);
          }
        });
    }
  }

  showMissedSummary(count: number, settings: DevBalanceSettings): void {
    const lang = settings.general.language;
    const msg = t(lang, 'notifications.missedSummary', { count });
    void vscode.window.showInformationMessage(msg);
  }

  showTestNotification(settings: DevBalanceSettings): void {
    void vscode.window.showInformationMessage(
      t(settings.general.language, 'notifications.testTitle')
    );
  }

  private pruneLedger(nowMs: number): void {
    for (const [id, ts] of Object.entries(this.deliveredLedger)) {
      if (nowMs - ts > LIMITS.DELIVERED_EVENT_RETENTION_MS) {
        delete this.deliveredLedger[id];
      }
    }
  }
}
