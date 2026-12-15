import { DateTime } from 'luxon';
import type {
  CalculatedPrayerItem,
  DevBalanceSettings,
  FridayJumuahSettings
} from '../types';
import { getSafeTimezone, zonedDateTimeFromDateKeyAndHHMM } from '../utils/time';

export interface FridayEvaluation {
  isFriday: boolean;
  jumuahActive: boolean;
  jumuahNeedsConfiguration: boolean;
  jumuahTimestamp: number | null;
  jumuahTimeIso: string | null;
  khutbahTimeIso: string | null;
  prepReminderTimestamp: number | null;
  mosqueName: string;
}

export class FridayService {
  isFridayInZone(dateKey: string, timezone: string): boolean {
    const safeTz = getSafeTimezone(timezone);
    const dt = DateTime.fromFormat(dateKey, 'yyyy-MM-dd', { zone: safeTz });
    return dt.isValid && dt.weekday === 5;
  }

  evaluateFriday(
    dateKey: string,
    timezone: string,
    fridaySettings: FridayJumuahSettings
  ): FridayEvaluation {
    const safeTz = getSafeTimezone(timezone);
    const isFriday = this.isFridayInZone(dateKey, safeTz);

    if (!isFriday || !fridaySettings.enabled) {
      return {
        isFriday,
        jumuahActive: false,
        jumuahNeedsConfiguration: false,
        jumuahTimestamp: null,
        jumuahTimeIso: null,
        khutbahTimeIso: null,
        prepReminderTimestamp: null,
        mosqueName: fridaySettings.mosqueName.trim()
      };
    }

    const congregation = fridaySettings.congregationTime
      ? zonedDateTimeFromDateKeyAndHHMM(dateKey, fridaySettings.congregationTime, safeTz)
      : null;

    if (!congregation) {
      // Never invent a Jumu'ah time from Dhuhr! Request config and safely fall back to Dhuhr.
      return {
        isFriday: true,
        jumuahActive: false,
        jumuahNeedsConfiguration: true,
        jumuahTimestamp: null,
        jumuahTimeIso: null,
        khutbahTimeIso: null,
        prepReminderTimestamp: null,
        mosqueName: fridaySettings.mosqueName.trim()
      };
    }

    const khutbah = fridaySettings.khutbahTime
      ? zonedDateTimeFromDateKeyAndHHMM(dateKey, fridaySettings.khutbahTime, safeTz)
      : null;

    const jumuahTs = congregation.toMillis();
    const prepTs =
      fridaySettings.prepReminderEnabled && fridaySettings.prepReminderMinutes > 0
        ? jumuahTs - fridaySettings.prepReminderMinutes * 60_000
        : null;

    return {
      isFriday: true,
      jumuahActive: true,
      jumuahNeedsConfiguration: false,
      jumuahTimestamp: jumuahTs,
      jumuahTimeIso: congregation.toISO(),
      khutbahTimeIso: khutbah ? khutbah.toISO() : null,
      prepReminderTimestamp: prepTs,
      mosqueName: fridaySettings.mosqueName.trim()
    };
  }

  applyFridayOverride(
    prayers: CalculatedPrayerItem[],
    evaluation: FridayEvaluation,
    completedMap: Partial<Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | 'jumuah', number>>,
    nowMs: number,
    settings: DevBalanceSettings
  ): CalculatedPrayerItem[] {
    if (!evaluation.jumuahActive || evaluation.jumuahTimestamp === null || !evaluation.jumuahTimeIso) {
      return prayers;
    }

    const jumuahTs = evaluation.jumuahTimestamp;
    const jumuahIso = evaluation.jumuahTimeIso;

    return prayers.map((item) => {
      if (item.name !== 'dhuhr') {
        return item;
      }
      const completed = settings.salah.enableCompletionTracking
        ? Boolean(completedMap.jumuah)
        : false;
      return {
        name: 'jumuah',
        timeIso: jumuahIso,
        timestamp: jumuahTs,
        source: 'jumuah',
        offsetMinutes: 0,
        completed,
        isNext: false,
        isPassed: jumuahTs <= nowMs,
        isJumuahReplacement: true
      };
    });
  }
}
