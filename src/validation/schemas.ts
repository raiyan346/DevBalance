import { z } from 'zod';
import { IANAZone } from 'luxon';

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const TimeHHMMSchema = z.string().regex(HHMM_REGEX, 'Expected HH:mm 24-hour format');
export const NullableTimeHHMMSchema = z.union([TimeHHMMSchema, z.null()]);

export const IanaTimezoneSchema = z
  .string()
  .min(1)
  .max(100)
  .refine((tz) => IANAZone.isValidZone(tz), { message: 'Invalid IANA timezone' });

export const LanguageSchema = z.enum(['en', 'ta']);
export const TimeFormatSchema = z.enum(['12h', '24h']);
export const MissedBehaviorSchema = z.enum(['skip', 'summarize', 'deliverLatest']);

export const CalculationMethodSchema = z.enum([
  'MuslimWorldLeague',
  'Egyptian',
  'Karachi',
  'UmmAlQura',
  'Dubai',
  'MoonsightingCommittee',
  'NorthAmerica',
  'Kuwait',
  'Qatar',
  'Singapore',
  'Tehran',
  'Turkey',
  'Other'
]);

export const MadhabSchema = z.enum(['Shafi', 'Hanafi']);
export const PrayerTimingModeSchema = z.enum(['auto', 'manual', 'autoWithOffsets']);
export const AudioTimingSchema = z.enum(['atTime', 'before5', 'before10', 'before15', 'custom']);
export const PrayerOrJumuahSchema = z.enum(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah']);
export const WellnessTypeSchema = z.enum(['eyeRest', 'stretch', 'stand', 'walk', 'posture']);
export const DashboardSectionSchema = z.enum([
  'overview',
  'salah',
  'hydration',
  'focus',
  'reminders',
  'analytics',
  'settings'
]);

export const LocationConfigSchema = z.object({
  country: z.string().max(120),
  region: z.string().max(120),
  city: z.string().max(120),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  timezone: IanaTimezoneSchema,
  allowOnlineGeocoding: z.boolean()
});

export const PrayerOffsetsSchema = z.object({
  fajr: z.number().int().min(-180).max(180),
  dhuhr: z.number().int().min(-180).max(180),
  asr: z.number().int().min(-180).max(180),
  maghrib: z.number().int().min(-180).max(180),
  isha: z.number().int().min(-180).max(180)
});

export const ManualPrayerTimesSchema = z.object({
  fajr: TimeHHMMSchema,
  dhuhr: TimeHHMMSchema,
  asr: TimeHHMMSchema,
  maghrib: TimeHHMMSchema,
  isha: TimeHHMMSchema
});

export const DevBalanceSettingsSchema = z.object({
  version: z.number().int().min(1),
  general: z.object({
    language: LanguageSchema,
    timeFormat: TimeFormatSchema,
    remindersPaused: z.boolean(),
    missedReminderBehavior: MissedBehaviorSchema
  }),
  statusBar: z.object({
    enabled: z.boolean(),
    showNextPrayer: z.boolean(),
    showWaterCountdown: z.boolean(),
    showFocusTimer: z.boolean(),
    compact: z.boolean()
  }),
  notifications: z.object({
    soundEnabled: z.boolean(),
    respectQuietHours: z.boolean(),
    quietHoursStart: TimeHHMMSchema,
    quietHoursEnd: TimeHHMMSchema,
    workingHoursEnabled: z.boolean(),
    workingHoursStart: TimeHHMMSchema,
    workingHoursEnd: TimeHHMMSchema
  }),
  buddy: z.object({
    enabled: z.boolean(),
    size: z.number().int().min(72).max(200),
    speed: z.number().min(0.5).max(3),
    direction: z.enum(['left', 'right']),
    walkSeconds: z.number().min(1).max(15),
    bubbleSeconds: z.number().int().min(3).max(120),
    sound: z.boolean(),
    autoReveal: z.boolean(),
    reducedMotion: z.boolean(),
    random: z.boolean(),
    message: z.string().max(160),
    mode: z.enum(['panel', 'desktop']),
    hideInactive: z.boolean()
  }),
  hydration: z.object({
    enabled: z.boolean(),
    intervalMinutes: z.number().int().min(1).max(360),
    dailyGoalMl: z.number().int().min(100).max(15000),
    defaultGlassMl: z.number().int().min(25).max(3000),
    snoozeMinutes: z.number().int().min(1).max(120),
    respectWorkingHours: z.boolean()
  }),
  salah: z.object({
    enabled: z.boolean(),
    location: LocationConfigSchema,
    timingMode: PrayerTimingModeSchema,
    calculationMethod: CalculationMethodSchema,
    madhab: MadhabSchema,
    offsets: PrayerOffsetsSchema,
    manualTimes: ManualPrayerTimesSchema,
    advanceReminderMinutes: z.number().int().min(0).max(120),
    enableCompletionTracking: z.boolean(),
    suppressDuringFocus: z.boolean()
  }),
  friday: z.object({
    enabled: z.boolean(),
    congregationTime: NullableTimeHHMMSchema,
    khutbahTime: NullableTimeHHMMSchema,
    mosqueName: z.string().max(150),
    prepReminderMinutes: z.number().int().min(1).max(180),
    prepReminderEnabled: z.boolean()
  }),
  audio: z.object({
    enabled: z.boolean(),
    volume: z.number().int().min(0).max(100),
    customFilePath: z.string().max(500).nullable(),
    customFileName: z.string().max(255).nullable(),
    timing: AudioTimingSchema,
    customOffsetMinutes: z.number().int().min(0).max(60),
    perPrayer: z.object({
      fajr: z.boolean(),
      dhuhr: z.boolean(),
      asr: z.boolean(),
      maghrib: z.boolean(),
      isha: z.boolean(),
      jumuah: z.boolean()
    }),
    respectQuietHours: z.boolean(),
    respectFocusMode: z.boolean()
  }),
  pomodoro: z.object({
    focusMinutes: z.number().int().min(1).max(180),
    shortBreakMinutes: z.number().int().min(1).max(60),
    longBreakMinutes: z.number().int().min(1).max(90),
    longBreakInterval: z.number().int().min(1).max(12),
    dailyGoalSessions: z.number().int().min(1).max(24),
    autoStartBreaks: z.boolean(),
    autoStartFocus: z.boolean(),
    suppressNonEssentialReminders: z.boolean(),
    playTransitionSound: z.boolean()
  }),
  wellness: z.object({
    eyeRest: z.object({
      enabled: z.boolean(),
      intervalMinutes: z.number().int().min(1).max(240),
      breakSeconds: z.number().int().min(5).max(600),
      soundEnabled: z.boolean().optional()
    }),
    stretch: z.object({
      enabled: z.boolean(),
      intervalMinutes: z.number().int().min(1).max(360),
      breakSeconds: z.number().int().min(5).max(600)
    }),
    stand: z.object({
      enabled: z.boolean(),
      intervalMinutes: z.number().int().min(1).max(360),
      breakSeconds: z.number().int().min(5).max(900)
    }),
    walk: z.object({
      enabled: z.boolean(),
      intervalMinutes: z.number().int().min(1).max(480),
      breakSeconds: z.number().int().min(5).max(1800)
    }),
    posture: z.object({
      enabled: z.boolean(),
      intervalMinutes: z.number().int().min(1).max(360),
      breakSeconds: z.number().int().min(5).max(600)
    })
  }),
  appearance: z.object({
    compactMode: z.enum(['auto', 'compact', 'expanded']),
    reducedMotion: z.enum(['system', 'reduce', 'no-preference']),
    showDailySummary: z.boolean()
  })
});

export const RecurrenceRuleSchema = z.object({
  type: z.enum(['once', 'daily', 'weekly', 'monthly', 'weekdays', 'interval']),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  intervalMinutes: z.number().int().min(1).max(10080).optional(),
  dayOfMonth: z.number().int().min(1).max(31).optional()
});

export const CustomReminderInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional(),
  category: z.enum(['meal', 'health', 'meeting', 'deadline', 'study', 'personal', 'other']),
  icon: z.string().min(1).max(40),
  color: z.string().min(1).max(32),
  scheduledAt: z.string().min(1).max(64),
  recurrence: RecurrenceRuleSchema,
  enabled: z.boolean(),
  snoozeMinutes: z.number().int().min(1).max(180),
  notifySound: z.boolean(),
  completed: z.boolean(),
  lastCompletedAt: z.string().optional(),
  lastTriggeredAt: z.string().optional()
});

export const CustomReminderSchema = CustomReminderInputSchema.extend({
  id: z.string().min(1).max(100),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const DevBalanceHistorySchema = z.object({
  version: z.number().int().min(1),
  hydrationByDate: z.record(
    z.object({
      dateKey: z.string(),
      goalMl: z.number().nonnegative(),
      totalMl: z.number().nonnegative(),
      entries: z.array(
        z.object({
          id: z.string(),
          amountMl: z.number().positive().max(10000),
          timestamp: z.number(),
          note: z.string().optional()
        })
      )
    })
  ),
  prayerByDate: z.record(
    z.object({
      dateKey: z.string(),
      completed: z.record(z.number())
    })
  ),
  focusSessions: z.array(
    z.object({
      id: z.string(),
      startedAt: z.number(),
      completedAt: z.number(),
      durationMinutes: z.number().nonnegative(),
      type: z.enum(['focus', 'shortBreak', 'longBreak']),
      dateKey: z.string()
    })
  ),
  wellnessBreaks: z.array(
    z.object({
      id: z.string(),
      type: WellnessTypeSchema,
      completedAt: z.number(),
      durationSeconds: z.number().nonnegative(),
      dateKey: z.string()
    })
  ),
  customReminderLogs: z.array(
    z.object({
      id: z.string(),
      reminderId: z.string(),
      title: z.string(),
      completedAt: z.number(),
      dateKey: z.string()
    })
  )
});

export const WebviewMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('previewBuddy') }),
  z.object({ type: z.literal('connectBuddy') }),
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('navigate'), section: DashboardSectionSchema }),
  z.object({ type: z.literal('openAnalyticsPanel') }),
  z.object({ type: z.literal('updateSettings'), patch: z.record(z.unknown()) }),
  z.object({ type: z.literal('resetSettings') }),
  z.object({ type: z.literal('exportSettings') }),
  z.object({ type: z.literal('importSettings'), json: z.string().max(100000) }),
  z.object({
    type: z.literal('logWater'),
    amountMl: z.number().int().min(10).max(5000),
    note: z.string().max(120).optional()
  }),
  z.object({ type: z.literal('undoLastWater') }),
  z.object({
    type: z.literal('editWaterEntry'),
    entryId: z.string().min(1).max(100),
    amountMl: z.number().int().min(10).max(5000)
  }),
  z.object({ type: z.literal('deleteWaterEntry'), entryId: z.string().min(1).max(100) }),
  z.object({
    type: z.literal('snoozeHydration'),
    minutes: z.number().int().min(1).max(120).optional()
  }),
  z.object({ type: z.literal('togglePauseReminders'), paused: z.boolean() }),
  z.object({
    type: z.literal('markPrayerComplete'),
    prayer: PrayerOrJumuahSchema,
    dateKey: z.string().max(20).optional(),
    completed: z.boolean()
  }),
  z.object({ type: z.literal('recalculatePrayers') }),
  z.object({ type: z.literal('previewAudio') }),
  z.object({ type: z.literal('stopAudio') }),
  z.object({ type: z.literal('selectCustomAudio') }),
  z.object({ type: z.literal('resetDefaultAudio') }),
  z.object({
    type: z.literal('pomodoroAction'),
    action: z.enum(['start', 'pause', 'resume', 'reset', 'skip'])
  }),
  z.object({ type: z.literal('startWellnessBreak'), wellnessType: WellnessTypeSchema }),
  z.object({ type: z.literal('completeWellnessBreak'), wellnessType: WellnessTypeSchema }),
  z.object({ type: z.literal('skipWellnessBreak'), wellnessType: WellnessTypeSchema }),
  z.object({
    type: z.literal('snoozeWellness'),
    wellnessType: WellnessTypeSchema,
    minutes: z.number().int().min(1).max(120).optional()
  }),
  z.object({ type: z.literal('createCustomReminder'), reminder: CustomReminderInputSchema }),
  z.object({ type: z.literal('updateCustomReminder'), reminder: CustomReminderSchema }),
  z.object({ type: z.literal('deleteCustomReminder'), id: z.string().min(1).max(100) }),
  z.object({ type: z.literal('duplicateCustomReminder'), id: z.string().min(1).max(100) }),
  z.object({
    type: z.literal('toggleCustomReminder'),
    id: z.string().min(1).max(100),
    enabled: z.boolean()
  }),
  z.object({ type: z.literal('completeCustomReminder'), id: z.string().min(1).max(100) }),
  z.object({
    type: z.literal('bulkDeleteCustomReminders'),
    ids: z.array(z.string().min(1).max(100)).max(500)
  }),
  z.object({ type: z.literal('exportHistory'), format: z.enum(['json', 'csv']) }),
  z.object({
    type: z.literal('deleteHistoryItem'),
    kind: z.enum(['hydration', 'focus', 'wellness', 'prayer']),
    dateKey: z.string().max(20).optional(),
    id: z.string().max(100).optional()
  }),
  z.object({ type: z.literal('resetAllHistory') }),
  z.object({ type: z.literal('geocodeCity'), query: z.string().trim().min(1).max(120) }),
  z.object({ type: z.literal('testNotification') })
]);
