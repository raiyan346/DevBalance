export type LanguageCode = 'en' | 'ta';
export type TimeFormat = '12h' | '24h';
export type MissedReminderBehavior = 'skip' | 'summarize' | 'deliverLatest';

export type PrayerName = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PrayerOrJumuahName = PrayerName | 'jumuah';

export type CalculationMethodName =
  | 'MuslimWorldLeague'
  | 'Egyptian'
  | 'Karachi'
  | 'UmmAlQura'
  | 'Dubai'
  | 'MoonsightingCommittee'
  | 'NorthAmerica'
  | 'Kuwait'
  | 'Qatar'
  | 'Singapore'
  | 'Tehran'
  | 'Turkey'
  | 'Other';

export type MadhabName = 'Shafi' | 'Hanafi';
export type PrayerTimingMode = 'auto' | 'manual' | 'autoWithOffsets';
export type AudioTimingMode = 'atTime' | 'before5' | 'before10' | 'before15' | 'custom';

export type CompactMode = 'auto' | 'compact' | 'expanded';
export type ReducedMotionPreference = 'system' | 'reduce' | 'no-preference';

export interface LocationConfig {
  country: string;
  region: string;
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  allowOnlineGeocoding: boolean;
}

export interface PrayerOffsets {
  fajr: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

export interface ManualPrayerTimes {
  fajr: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface HydrationSettings {
  enabled: boolean;
  intervalMinutes: number;
  dailyGoalMl: number;
  defaultGlassMl: number;
  snoozeMinutes: number;
  respectWorkingHours: boolean;
}

export interface SalahSettings {
  enabled: boolean;
  location: LocationConfig;
  timingMode: PrayerTimingMode;
  calculationMethod: CalculationMethodName;
  madhab: MadhabName;
  offsets: PrayerOffsets;
  manualTimes: ManualPrayerTimes;
  advanceReminderMinutes: number;
  enableCompletionTracking: boolean;
  suppressDuringFocus: boolean;
}

export interface FridayJumuahSettings {
  enabled: boolean;
  congregationTime: string | null;
  khutbahTime: string | null;
  mosqueName: string;
  prepReminderMinutes: number;
  prepReminderEnabled: boolean;
}

export interface PerPrayerAudioSettings {
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  jumuah: boolean;
}

export interface AudioSettings {
  enabled: boolean;
  volume: number;
  customFilePath: string | null;
  customFileName: string | null;
  timing: AudioTimingMode;
  customOffsetMinutes: number;
  perPrayer: PerPrayerAudioSettings;
  respectQuietHours: boolean;
  respectFocusMode: boolean;
}

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  dailyGoalSessions: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  suppressNonEssentialReminders: boolean;
  playTransitionSound: boolean;
}

export type WellnessReminderType = 'eyeRest' | 'stretch' | 'stand' | 'walk' | 'posture';

export interface WellnessItemSettings {
  enabled: boolean;
  intervalMinutes: number;
  breakSeconds: number;
  soundEnabled?: boolean;
}

export interface WellnessSettings {
  eyeRest: WellnessItemSettings;
  stretch: WellnessItemSettings;
  stand: WellnessItemSettings;
  walk: WellnessItemSettings;
  posture: WellnessItemSettings;
}

export interface StatusBarSettings {
  enabled: boolean;
  showNextPrayer: boolean;
  showWaterCountdown: boolean;
  showFocusTimer: boolean;
  compact: boolean;
}

export interface NotificationSettings {
  soundEnabled: boolean;
  respectQuietHours: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  workingHoursEnabled: boolean;
  workingHoursStart: string;
  workingHoursEnd: string;
}

export interface GeneralSettings {
  language: LanguageCode;
  timeFormat: TimeFormat;
  remindersPaused: boolean;
  missedReminderBehavior: MissedReminderBehavior;
}

export interface AppearanceSettings {
  compactMode: CompactMode;
  reducedMotion: ReducedMotionPreference;
  showDailySummary: boolean;
}

export interface DevBalanceSettings {
  version: number;
  general: GeneralSettings;
  statusBar: StatusBarSettings;
  notifications: NotificationSettings;
  buddy: import('./mascot').BuddySettings;
  hydration: HydrationSettings;
  salah: SalahSettings;
  friday: FridayJumuahSettings;
  audio: AudioSettings;
  pomodoro: PomodoroSettings;
  wellness: WellnessSettings;
  appearance: AppearanceSettings;
}

export type RecurrenceType =
  | 'once'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'weekdays'
  | 'interval';

export type ReminderCategory =
  | 'meal'
  | 'health'
  | 'meeting'
  | 'deadline'
  | 'study'
  | 'personal'
  | 'other';

export interface RecurrenceRule {
  type: RecurrenceType;
  weekdays?: number[]; // 1 (Mon) .. 7 (Sun) matching Luxon
  intervalMinutes?: number;
  dayOfMonth?: number;
}

export interface CustomReminder {
  id: string;
  title: string;
  description?: string;
  category: ReminderCategory;
  icon: string;
  color: string;
  scheduledAt: string; // ISO string or YYYY-MM-DDTHH:mm
  recurrence: RecurrenceRule;
  enabled: boolean;
  snoozeMinutes: number;
  notifySound: boolean;
  completed: boolean;
  lastCompletedAt?: string;
  lastTriggeredAt?: string;
  createdAt: string;
  updatedAt: string;
}
