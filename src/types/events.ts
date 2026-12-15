import type { PrayerOrJumuahName, WellnessReminderType } from './settings';

export type EventCategory =
  | 'hydration'
  | 'salah'
  | 'salahAdvance'
  | 'jumuah'
  | 'jumuahPrep'
  | 'wellness'
  | 'pomodoro'
  | 'custom'
  | 'midnightRollover';

export interface ScheduledEvent {
  id: string;
  category: EventCategory;
  title: string;
  body: string;
  triggerAt: number; // epoch ms
  priority: number; // higher = more important when timestamps match
  isEssential?: boolean;
  payload?: {
    prayer?: PrayerOrJumuahName;
    isAudioEligible?: boolean;
    audioOnly?: boolean;
    isAdvance?: boolean;
    wellnessType?: WellnessReminderType;
    breakSeconds?: number;
    customReminderId?: string;
    pomodoroPhase?: PomodoroPhase;
  };
}

export type PomodoroPhase = 'idle' | 'focus' | 'shortBreak' | 'longBreak';

export interface PomodoroState {
  phase: PomodoroPhase;
  isRunning: boolean;
  isPaused: boolean;
  focusModeActive: boolean;
  remainingSeconds: number;
  totalPhaseSeconds: number;
  phaseEndsAt: number | null;
  completedSessionsToday: number;
  cycleSessionCount: number;
  activeSessionStartedAt: number | null;
}

export type AudioPlaybackStatus = 'idle' | 'playing' | 'error';

export interface AudioState {
  status: AudioPlaybackStatus;
  activeSource: 'default' | 'custom';
  fileName: string;
  filePath: string;
  durationSeconds: number | null;
  isDefaultAssetMissing: boolean;
  lastError: string | null;
  currentPrayer?: PrayerOrJumuahName | 'preview';
}

export interface CalculatedPrayerItem {
  name: PrayerOrJumuahName;
  timeIso: string;
  timestamp: number;
  source: 'auto' | 'manual' | 'adjusted' | 'jumuah';
  offsetMinutes: number;
  completed: boolean;
  isNext: boolean;
  isPassed: boolean;
  isJumuahReplacement?: boolean;
}

export interface DailyPrayerSchedule {
  dateKey: string; // YYYY-MM-DD in configured timezone
  timezone: string;
  isFriday: boolean;
  jumuahActive: boolean;
  jumuahNeedsConfiguration: boolean;
  khutbahTimeIso?: string | null;
  mosqueName?: string;
  prayers: CalculatedPrayerItem[];
  nextPrayer: CalculatedPrayerItem | null;
  locationError?: string | null;
}

export interface ActiveWellnessBreak {
  type: WellnessReminderType;
  durationSeconds: number;
  startedAt: number;
  endsAt: number;
}
