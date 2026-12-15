import type { PrayerOrJumuahName, WellnessReminderType } from './settings';

export interface HydrationEntry {
  id: string;
  amountMl: number;
  timestamp: number;
  note?: string;
}

export interface DailyHydrationRecord {
  dateKey: string; // YYYY-MM-DD
  goalMl: number;
  totalMl: number;
  entries: HydrationEntry[];
}

export interface PrayerCompletionRecord {
  dateKey: string;
  completed: Partial<Record<PrayerOrJumuahName, number>>; // epoch ms when marked
}

export interface FocusSessionRecord {
  id: string;
  startedAt: number;
  completedAt: number;
  durationMinutes: number;
  type: 'focus' | 'shortBreak' | 'longBreak';
  dateKey: string;
}

export interface WellnessBreakRecord {
  id: string;
  type: WellnessReminderType;
  completedAt: number;
  durationSeconds: number;
  dateKey: string;
}

export interface CustomReminderLog {
  id: string;
  reminderId: string;
  title: string;
  completedAt: number;
  dateKey: string;
}

export interface DevBalanceHistory {
  version: number;
  hydrationByDate: Record<string, DailyHydrationRecord>;
  prayerByDate: Record<string, PrayerCompletionRecord>;
  focusSessions: FocusSessionRecord[];
  wellnessBreaks: WellnessBreakRecord[];
  customReminderLogs: CustomReminderLog[];
}

export interface DailyAnalyticsPoint {
  dateKey: string;
  label: string;
  waterMl: number;
  waterGoalMl: number;
  focusMinutes: number;
  focusSessions: number;
  wellnessBreaks: number;
  prayersCompleted: number;
  customCompleted: number;
}

export interface AnalyticsSummary {
  range: 'daily' | 'weekly' | 'monthly';
  points: DailyAnalyticsPoint[];
  totals: {
    waterMl: number;
    averageWaterMl: number;
    goalDaysMet: number;
    focusMinutes: number;
    focusSessions: number;
    wellnessBreaks: number;
    prayersCompleted: number;
    customCompleted: number;
  };
}
