import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import { DateTime, IANAZone } from 'luxon';
import type { HistoryManager } from '../storage/HistoryManager';
import type {
  CalculatedPrayerItem,
  CalculationMethodName,
  DailyPrayerSchedule,
  DevBalanceSettings,
  PrayerName,
  PrayerOrJumuahName
} from '../types';
import type { Logger } from '../utils/logger';
import { getDateKeyInZone, getSafeTimezone, zonedDateTimeFromDateKeyAndHHMM } from '../utils/time';
import { FridayService, type FridayEvaluation } from './FridayService';

const PRAYER_ORDER: PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function resolveCalculationParams(method: CalculationMethodName) {
  switch (method) {
    case 'MuslimWorldLeague':
      return CalculationMethod.MuslimWorldLeague();
    case 'Egyptian':
      return CalculationMethod.Egyptian();
    case 'Karachi':
      return CalculationMethod.Karachi();
    case 'UmmAlQura':
      return CalculationMethod.UmmAlQura();
    case 'Dubai':
      return CalculationMethod.Dubai();
    case 'MoonsightingCommittee':
      return CalculationMethod.MoonsightingCommittee();
    case 'NorthAmerica':
      return CalculationMethod.NorthAmerica();
    case 'Kuwait':
      return CalculationMethod.Kuwait();
    case 'Qatar':
      return CalculationMethod.Qatar();
    case 'Singapore':
      return CalculationMethod.Singapore();
    case 'Tehran':
      return CalculationMethod.Tehran();
    case 'Turkey':
      return CalculationMethod.Turkey();
    default:
      return CalculationMethod.Other();
  }
}

export class PrayerService {
  readonly fridayService = new FridayService();
  private cachedDayKey = '';
  private cachedConfigFingerprint = '';
  private cachedTodayBase: CalculatedPrayerItem[] = [];
  private cachedTomorrowBase: CalculatedPrayerItem[] = [];
  private cachedLocationError: string | null = null;

  constructor(
    private readonly history: HistoryManager,
    private readonly logger: Logger
  ) {}

  invalidateCache(): void {
    this.cachedDayKey = '';
    this.cachedConfigFingerprint = '';
  }

  getDailySchedule(
    settings: DevBalanceSettings,
    nowMs = Date.now(),
    targetDateKey?: string
  ): DailyPrayerSchedule {
    const { location } = settings.salah;
    const tz = getSafeTimezone(location.timezone);
    const dateKey = targetDateKey ?? getDateKeyInZone(nowMs, tz);
    const completedRecord = this.history.getPrayerCompletion(dateKey);

    const isLocValid = this.isValidLocation(location.latitude, location.longitude, location.timezone);
    if (!isLocValid) {
      this.cachedLocationError =
        'Invalid location coordinates or timezone. Please verify latitude, longitude, and timezone.';
      return {
        dateKey,
        timezone: tz,
        isFriday: this.fridayService.isFridayInZone(dateKey, tz),
        jumuahActive: false,
        jumuahNeedsConfiguration: false,
        prayers: [],
        nextPrayer: null,
        locationError: this.cachedLocationError
      };
    }

    const fingerprint = JSON.stringify({
      loc: [location.latitude, location.longitude, tz],
      mode: settings.salah.timingMode,
      method: settings.salah.calculationMethod,
      madhab: settings.salah.madhab,
      offsets: settings.salah.offsets,
      manual: settings.salah.manualTimes
    });

    if (
      targetDateKey ||
      this.cachedDayKey !== dateKey ||
      this.cachedConfigFingerprint !== fingerprint
    ) {
      const todayBase = this.computeBasePrayersForDate(dateKey, settings, completedRecord.completed, nowMs);
      const tomorrowKey = DateTime.fromFormat(dateKey, 'yyyy-MM-dd', { zone: tz })
        .plus({ days: 1 })
        .toFormat('yyyy-MM-dd');
      const tomorrowCompleted = this.history.getPrayerCompletion(tomorrowKey).completed;
      const tomorrowBase = this.computeBasePrayersForDate(
        tomorrowKey,
        settings,
        tomorrowCompleted,
        nowMs
      );

      if (!targetDateKey) {
        this.cachedDayKey = dateKey;
        this.cachedConfigFingerprint = fingerprint;
        this.cachedTodayBase = todayBase;
        this.cachedTomorrowBase = tomorrowBase;
        this.cachedLocationError = null;
      } else {
        return this.finalizeSchedule(dateKey, tz, todayBase, tomorrowBase, settings, nowMs, tomorrowKey);
      }
    }

    const tomorrowKey = DateTime.fromFormat(dateKey, 'yyyy-MM-dd', { zone: tz })
      .plus({ days: 1 })
      .toFormat('yyyy-MM-dd');

    // Refresh completion and passed state cheaply without recalculating Adhan astronomy every second
    const todayRefreshed = this.cachedTodayBase.map((item) => ({
      ...item,
      completed: settings.salah.enableCompletionTracking
        ? Boolean(completedRecord.completed[item.name])
        : false,
      isPassed: item.timestamp <= nowMs,
      isNext: false
    }));
    const tomorrowCompleted = this.history.getPrayerCompletion(tomorrowKey).completed;
    const tomorrowRefreshed = this.cachedTomorrowBase.map((item) => ({
      ...item,
      completed: settings.salah.enableCompletionTracking
        ? Boolean(tomorrowCompleted[item.name])
        : false,
      isPassed: item.timestamp <= nowMs,
      isNext: false
    }));

    return this.finalizeSchedule(
      dateKey,
      tz,
      todayRefreshed,
      tomorrowRefreshed,
      settings,
      nowMs,
      tomorrowKey
    );
  }

  getTodayAndTomorrowEvents(
    settings: DevBalanceSettings,
    nowMs = Date.now()
  ): {
    todaySchedule: DailyPrayerSchedule;
    tomorrowSchedule: DailyPrayerSchedule;
    todayFridayEval: FridayEvaluation;
    tomorrowFridayEval: FridayEvaluation;
  } {
    const tz = getSafeTimezone(settings.salah.location.timezone);
    const todayKey = getDateKeyInZone(nowMs, tz);
    const tomorrowKey = DateTime.fromFormat(todayKey, 'yyyy-MM-dd', { zone: tz })
      .plus({ days: 1 })
      .toFormat('yyyy-MM-dd');

    const todaySchedule = this.getDailySchedule(settings, nowMs);
    const tomorrowSchedule = this.getDailySchedule(settings, nowMs, tomorrowKey);
    const todayFridayEval = this.fridayService.evaluateFriday(todayKey, tz, settings.friday);
    const tomorrowFridayEval = this.fridayService.evaluateFriday(tomorrowKey, tz, settings.friday);

    return {
      todaySchedule,
      tomorrowSchedule,
      todayFridayEval,
      tomorrowFridayEval
    };
  }

  async markPrayerComplete(
    prayer: PrayerOrJumuahName,
    completed: boolean,
    settings: DevBalanceSettings,
    dateKey?: string,
    nowMs = Date.now()
  ): Promise<void> {
    if (!settings.salah.enableCompletionTracking) {
      return;
    }
    const tz = getSafeTimezone(settings.salah.location.timezone);
    const resolvedDate = dateKey ?? getDateKeyInZone(nowMs, tz);
    await this.history.markPrayerComplete(resolvedDate, prayer, completed, nowMs);
  }

  async geocodeCityOnline(query: string): Promise<
    Array<{
      city: string;
      region: string;
      country: string;
      latitude: number;
      longitude: number;
    }>
  > {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q=${encodeURIComponent(query)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'DevBalance-VSCode-Extension/1.0'
        }
      });
      if (!response.ok) {
        throw new Error(`Geocoding service responded with status ${response.status}`);
      }
      const data = (await response.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
        address?: {
          city?: string;
          town?: string;
          village?: string;
          state?: string;
          country?: string;
        };
      }>;

      return data
        .map((item) => {
          const lat = Number(item.lat);
          const lon = Number(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
          const city =
            item.address?.city ??
            item.address?.town ??
            item.address?.village ??
            item.display_name?.split(',')[0] ??
            query;
          return {
            city,
            region: item.address?.state ?? '',
            country: item.address?.country ?? '',
            latitude: Number(lat.toFixed(4)),
            longitude: Number(lon.toFixed(4))
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    } finally {
      clearTimeout(timer);
    }
  }

  private finalizeSchedule(
    dateKey: string,
    tz: string,
    todayBase: CalculatedPrayerItem[],
    tomorrowBase: CalculatedPrayerItem[],
    settings: DevBalanceSettings,
    nowMs: number,
    tomorrowKey: string
  ): DailyPrayerSchedule {
    const todayEval = this.fridayService.evaluateFriday(dateKey, tz, settings.friday);
    const todayCompleted = this.history.getPrayerCompletion(dateKey).completed;
    const todayPrayers = this.fridayService.applyFridayOverride(
      todayBase,
      todayEval,
      todayCompleted,
      nowMs,
      settings
    );

    const tomorrowEval = this.fridayService.evaluateFriday(tomorrowKey, tz, settings.friday);
    const tomorrowCompleted = this.history.getPrayerCompletion(tomorrowKey).completed;
    const tomorrowPrayers = this.fridayService.applyFridayOverride(
      tomorrowBase,
      tomorrowEval,
      tomorrowCompleted,
      nowMs,
      settings
    );

    let nextPrayer = todayPrayers.find((p) => p.timestamp > nowMs) ?? null;
    if (!nextPrayer && tomorrowPrayers.length > 0) {
      // Correctly identify tomorrow's Fajr after today's Isha!
      nextPrayer = { ...tomorrowPrayers[0], isNext: true };
    } else if (nextPrayer) {
      nextPrayer = { ...nextPrayer, isNext: true };
    }

    const markedToday = todayPrayers.map((p) => ({
      ...p,
      isNext: Boolean(nextPrayer && p.name === nextPrayer.name && p.timestamp === nextPrayer.timestamp),
      isPassed: p.timestamp <= nowMs
    }));

    return {
      dateKey,
      timezone: tz,
      isFriday: todayEval.isFriday,
      jumuahActive: todayEval.jumuahActive,
      jumuahNeedsConfiguration: todayEval.jumuahNeedsConfiguration,
      khutbahTimeIso: todayEval.khutbahTimeIso,
      mosqueName: todayEval.mosqueName,
      prayers: markedToday,
      nextPrayer,
      locationError: this.cachedLocationError
    };
  }

  private computeBasePrayersForDate(
    dateKey: string,
    settings: DevBalanceSettings,
    completedMap: Partial<Record<PrayerOrJumuahName, number>>,
    nowMs: number
  ): CalculatedPrayerItem[] {
    const tz = getSafeTimezone(settings.salah.location.timezone);
    const zonedDt = DateTime.fromFormat(dateKey, 'yyyy-MM-dd', { zone: tz });

    if (settings.salah.timingMode === 'manual') {
      return PRAYER_ORDER.map((name) => {
        const dt = zonedDateTimeFromDateKeyAndHHMM(dateKey, settings.salah.manualTimes[name], tz);
        const ts = dt ? dt.toMillis() : zonedDt.startOf('day').toMillis();
        return {
          name,
          timeIso: dt ? dt.toISO() ?? new Date(ts).toISOString() : new Date(ts).toISOString(),
          timestamp: ts,
          source: 'manual',
          offsetMinutes: 0,
          completed: settings.salah.enableCompletionTracking ? Boolean(completedMap[name]) : false,
          isNext: false,
          isPassed: ts <= nowMs
        };
      });
    }

    try {
      const coords = new Coordinates(
        settings.salah.location.latitude,
        settings.salah.location.longitude
      );
      const params = resolveCalculationParams(settings.salah.calculationMethod);
      params.madhab = settings.salah.madhab === 'Hanafi' ? Madhab.Hanafi : Madhab.Shafi;

      // Construct local JS calendar Date matching (year, month, day) in configured timezone
      const calendarDate = new Date(zonedDt.year, zonedDt.month - 1, zonedDt.day);
      const adhanTimes = new PrayerTimes(coords, calendarDate, params);

      return PRAYER_ORDER.map((name) => {
        const baseDate = adhanTimes[name];
        const offset =
          settings.salah.timingMode === 'autoWithOffsets' ? settings.salah.offsets[name] : 0;
        const ts = baseDate.getTime() + offset * 60_000;
        const iso =
          DateTime.fromMillis(ts, { zone: tz }).toISO() ?? new Date(ts).toISOString();

        return {
          name,
          timeIso: iso,
          timestamp: ts,
          source: offset !== 0 ? 'adjusted' : 'auto',
          offsetMinutes: offset,
          completed: settings.salah.enableCompletionTracking ? Boolean(completedMap[name]) : false,
          isNext: false,
          isPassed: ts <= nowMs
        };
      });
    } catch (err) {
      this.logger.error('Failed calculating Adhan prayer times', err);
      this.cachedLocationError =
        err instanceof Error ? err.message : 'Unable to calculate prayer times for location.';
      return [];
    }
  }

  private isValidLocation(lat: number, lon: number, tz: string): boolean {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= -90 &&
      lat <= 90 &&
      lon >= -180 &&
      lon <= 180 &&
      IANAZone.isValidZone(tz)
    );
  }
}
