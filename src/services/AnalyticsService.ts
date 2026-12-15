import { DateTime } from 'luxon';
import type { HistoryManager } from '../storage/HistoryManager';
import type {
  AnalyticsSummary,
  DailyAnalyticsPoint,
  DevBalanceSettings
} from '../types';
import { getSafeTimezone } from '../utils/time';

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export class AnalyticsService {
  constructor(private readonly history: HistoryManager) {}

  buildSummary(
    range: 'daily' | 'weekly' | 'monthly',
    settings: DevBalanceSettings,
    nowMs = Date.now()
  ): AnalyticsSummary {
    const tz = getSafeTimezone(settings.salah.location.timezone);
    const locale = settings.general.language === 'ta' ? 'ta-IN' : 'en-US';
    const raw = this.history.getHistory();
    const today = DateTime.fromMillis(nowMs, { zone: tz }).startOf('day');

    const daysCount = range === 'daily' ? 1 : range === 'weekly' ? 7 : 30;
    const points: DailyAnalyticsPoint[] = [];

    for (let i = daysCount - 1; i >= 0; i -= 1) {
      const dayDt = today.minus({ days: i });
      const dateKey = dayDt.toFormat('yyyy-MM-dd');
      const label =
        range === 'daily'
          ? dayDt.setLocale(locale).toFormat('ccc, LLL d')
          : range === 'weekly'
            ? dayDt.setLocale(locale).toFormat('ccc')
            : dayDt.setLocale(locale).toFormat('LLL d');

      const hydration = raw.hydrationByDate[dateKey];
      const waterMl = hydration?.totalMl ?? 0;
      const waterGoalMl = hydration?.goalMl ?? settings.hydration.dailyGoalMl;

      const dayFocus = raw.focusSessions.filter((s) => s.dateKey === dateKey && s.type === 'focus');
      const focusMinutes = dayFocus.reduce((acc, s) => acc + s.durationMinutes, 0);
      const focusSessions = dayFocus.length;

      const wellnessBreaks = raw.wellnessBreaks.filter((w) => w.dateKey === dateKey).length;
      const prayersCompleted = Object.keys(raw.prayerByDate[dateKey]?.completed ?? {}).length;
      const customCompleted = raw.customReminderLogs.filter((c) => c.dateKey === dateKey).length;

      points.push({
        dateKey,
        label,
        waterMl,
        waterGoalMl,
        focusMinutes,
        focusSessions,
        wellnessBreaks,
        prayersCompleted,
        customCompleted
      });
    }

    const totalWater = points.reduce((acc, p) => acc + p.waterMl, 0);
    const goalDaysMet = points.filter((p) => p.waterMl > 0 && p.waterMl >= p.waterGoalMl).length;
    const totalFocusMinutes = points.reduce((acc, p) => acc + p.focusMinutes, 0);
    const totalFocusSessions = points.reduce((acc, p) => acc + p.focusSessions, 0);
    const totalWellnessBreaks = points.reduce((acc, p) => acc + p.wellnessBreaks, 0);
    const totalPrayersCompleted = points.reduce((acc, p) => acc + p.prayersCompleted, 0);
    const totalCustomCompleted = points.reduce((acc, p) => acc + p.customCompleted, 0);

    return {
      range,
      points,
      totals: {
        waterMl: totalWater,
        averageWaterMl: points.length > 0 ? Math.round(totalWater / points.length) : 0,
        goalDaysMet,
        focusMinutes: totalFocusMinutes,
        focusSessions: totalFocusSessions,
        wellnessBreaks: totalWellnessBreaks,
        prayersCompleted: totalPrayersCompleted,
        customCompleted: totalCustomCompleted
      }
    };
  }

  exportCsv(settings: DevBalanceSettings, nowMs = Date.now()): string {
    const summary = this.buildSummary('monthly', settings, nowMs);
    const header = [
      'date',
      'water_ml',
      'water_goal_ml',
      'focus_minutes',
      'focus_sessions',
      'wellness_breaks',
      'prayers_completed',
      'custom_reminders_completed'
    ];
    const lines = [header.join(',')];
    for (const pt of summary.points) {
      lines.push(
        [
          escapeCsvField(pt.dateKey),
          escapeCsvField(pt.waterMl),
          escapeCsvField(pt.waterGoalMl),
          escapeCsvField(pt.focusMinutes),
          escapeCsvField(pt.focusSessions),
          escapeCsvField(pt.wellnessBreaks),
          escapeCsvField(pt.prayersCompleted),
          escapeCsvField(pt.customCompleted)
        ].join(',')
      );
    }
    return lines.join('\n');
  }

  exportJson(): string {
    return JSON.stringify(this.history.getHistory(), null, 2);
  }
}
