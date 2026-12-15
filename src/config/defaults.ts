import { buddyDefaults } from '../types/mascot';
import type { DevBalanceSettings } from '../types';

export function createDefaultSettings(): DevBalanceSettings {
  return {
    version: 2,
    general: {
      language: 'en',
      timeFormat: '12h',
      remindersPaused: false,
      missedReminderBehavior: 'skip'
    },
    statusBar: {
      enabled: true,
      showNextPrayer: true,
      showWaterCountdown: true,
      showFocusTimer: true,
      compact: false
    },
    notifications: {
      soundEnabled: false,
      respectQuietHours: true,
      quietHoursStart: '23:00',
      quietHoursEnd: '05:00',
      workingHoursEnabled: false,
      workingHoursStart: '09:00',
      workingHoursEnd: '18:00'
    },
    buddy: { ...buddyDefaults },
    hydration: {
      enabled: true,
      intervalMinutes: 30,
      dailyGoalMl: 2000,
      defaultGlassMl: 250,
      snoozeMinutes: 5,
      respectWorkingHours: true
    },
    salah: {
      enabled: true,
      location: {
        country: 'India',
        region: 'Tamil Nadu',
        city: 'Chennai',
        latitude: 13.0827,
        longitude: 80.2707,
        timezone: 'Asia/Kolkata',
        allowOnlineGeocoding: false
      },
      timingMode: 'auto',
      calculationMethod: 'Karachi',
      madhab: 'Shafi',
      offsets: {
        fajr: 0,
        dhuhr: 0,
        asr: 0,
        maghrib: 0,
        isha: 0
      },
      manualTimes: {
        fajr: '05:00',
        dhuhr: '12:15',
        asr: '15:35',
        maghrib: '18:05',
        isha: '19:20'
      },
      advanceReminderMinutes: 0,
      enableCompletionTracking: true,
      suppressDuringFocus: false
    },
    friday: {
      enabled: true,
      congregationTime: null,
      khutbahTime: null,
      mosqueName: '',
      prepReminderMinutes: 15,
      prepReminderEnabled: true
    },
    audio: {
      enabled: false,
      volume: 80,
      customFilePath: null,
      customFileName: null,
      timing: 'atTime',
      customOffsetMinutes: 5,
      perPrayer: {
        fajr: true,
        dhuhr: true,
        asr: true,
        maghrib: true,
        isha: true,
        jumuah: true
      },
      respectQuietHours: true,
      respectFocusMode: true
    },
    pomodoro: {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      longBreakInterval: 4,
      dailyGoalSessions: 8,
      autoStartBreaks: false,
      autoStartFocus: false,
      suppressNonEssentialReminders: true,
      playTransitionSound: false
    },
    wellness: {
      eyeRest: {
        enabled: true,
        intervalMinutes: 20,
        breakSeconds: 20,
        soundEnabled: false
      },
      stretch: {
        enabled: true,
        intervalMinutes: 60,
        breakSeconds: 60
      },
      stand: {
        enabled: false,
        intervalMinutes: 90,
        breakSeconds: 120
      },
      walk: {
        enabled: false,
        intervalMinutes: 120,
        breakSeconds: 300
      },
      posture: {
        enabled: true,
        intervalMinutes: 45,
        breakSeconds: 30
      }
    },
    appearance: {
      compactMode: 'auto',
      reducedMotion: 'system',
      showDailySummary: true
    }
  };
}
