import type {
  ActiveWellnessBreak,
  AudioState,
  DailyPrayerSchedule,
  PomodoroState,
  ScheduledEvent
} from './events';
import type { AnalyticsSummary, DailyHydrationRecord, DevBalanceHistory } from './history';
import type { DesktopBuddyStatus } from './mascot';
import type {
  CustomReminder,
  DevBalanceSettings,
  PrayerOrJumuahName,
  WellnessReminderType
} from './settings';

export type DashboardSection =
  'overview' | 'salah' | 'hydration' | 'focus' | 'reminders' | 'analytics' | 'settings';

export interface DashboardSnapshot {
  now: number;
  settings: DevBalanceSettings;
  desktopBuddyStatus: DesktopBuddyStatus;
  todayHydration: DailyHydrationRecord;
  prayerSchedule: DailyPrayerSchedule;
  pomodoro: PomodoroState;
  audio: AudioState;
  customReminders: CustomReminder[];
  upcomingEvents: ScheduledEvent[];
  activeWellnessBreak: ActiveWellnessBreak | null;
  nextHydrationAt: number | null;
  nextWellnessAt: Partial<Record<WellnessReminderType, number>>;
  todayStats: {
    focusMinutes: number;
    focusSessions: number;
    wellnessBreaks: number;
    customCompleted: number;
    prayersCompleted: number;
  };
  analytics: {
    daily: AnalyticsSummary;
    weekly: AnalyticsSummary;
    monthly: AnalyticsSummary;
  };
  activeSectionHint?: DashboardSection;
  isSchedulerOwner: boolean;
  warnings: string[];
}

export type ExtensionToWebviewMessage =
  | { type: 'snapshot'; payload: DashboardSnapshot }
  | { type: 'navigate'; section: DashboardSection }
  | { type: 'toast'; level: 'info' | 'warning' | 'error'; message: string }
  | { type: 'themeChanged'; kind: 'dark' | 'light' | 'highContrast' }
  | { type: 'historyExported'; format: 'json' | 'csv'; content: string }
  | { type: 'settingsImported'; ok: boolean; message?: string };

type SettingsPatch<T> = { [K in keyof T]?: T[K] extends object ? SettingsPatch<T[K]> : T[K] };

export type WebviewToExtensionMessage =
  | { type: 'previewBuddy' }
  | { type: 'connectBuddy' }
  | { type: 'ready' }
  | { type: 'navigate'; section: DashboardSection }
  | { type: 'openAnalyticsPanel' }
  | { type: 'updateSettings'; patch: SettingsPatch<DevBalanceSettings> }
  | { type: 'resetSettings' }
  | { type: 'exportSettings' }
  | { type: 'importSettings'; json: string }
  | { type: 'logWater'; amountMl: number; note?: string }
  | { type: 'undoLastWater' }
  | { type: 'editWaterEntry'; entryId: string; amountMl: number }
  | { type: 'deleteWaterEntry'; entryId: string }
  | { type: 'snoozeHydration'; minutes?: number }
  | { type: 'togglePauseReminders'; paused: boolean }
  | { type: 'markPrayerComplete'; prayer: PrayerOrJumuahName; dateKey?: string; completed: boolean }
  | { type: 'recalculatePrayers' }
  | { type: 'previewAudio' }
  | { type: 'stopAudio' }
  | { type: 'selectCustomAudio' }
  | { type: 'resetDefaultAudio' }
  | { type: 'pomodoroAction'; action: 'start' | 'pause' | 'resume' | 'reset' | 'skip' }
  | { type: 'startWellnessBreak'; wellnessType: WellnessReminderType }
  | { type: 'completeWellnessBreak'; wellnessType: WellnessReminderType }
  | { type: 'skipWellnessBreak'; wellnessType: WellnessReminderType }
  | { type: 'snoozeWellness'; wellnessType: WellnessReminderType; minutes?: number }
  | {
      type: 'createCustomReminder';
      reminder: Omit<CustomReminder, 'id' | 'createdAt' | 'updatedAt'>;
    }
  | { type: 'updateCustomReminder'; reminder: CustomReminder }
  | { type: 'deleteCustomReminder'; id: string }
  | { type: 'duplicateCustomReminder'; id: string }
  | { type: 'toggleCustomReminder'; id: string; enabled: boolean }
  | { type: 'completeCustomReminder'; id: string }
  | { type: 'bulkDeleteCustomReminders'; ids: string[] }
  | { type: 'exportHistory'; format: 'json' | 'csv' }
  | {
      type: 'deleteHistoryItem';
      kind: 'hydration' | 'focus' | 'wellness' | 'prayer';
      dateKey?: string;
      id?: string;
    }
  | { type: 'resetAllHistory' }
  | { type: 'geocodeCity'; query: string }
  | { type: 'testNotification' };

export type FullExportBundle = {
  exportedAt: string;
  settings: DevBalanceSettings;
  customReminders: CustomReminder[];
  history: DevBalanceHistory;
};
