export const EXTENSION_ID = 'devbalance';
export const OUTPUT_CHANNEL_NAME = 'DevBalance';

export const STORAGE_KEYS = {
  SETTINGS: 'devbalance.settings.v1',
  CUSTOM_REMINDERS: 'devbalance.customReminders.v1',
  POMODORO_STATE: 'devbalance.pomodoroState.v1',
  HYDRATION_SNOOZE_UNTIL: 'devbalance.hydrationSnoozeUntil.v1',
  WELLNESS_LAST_AT: 'devbalance.wellnessLastAt.v1',
  DELIVERED_EVENTS: 'devbalance.deliveredEvents.v1'
} as const;

export const FILE_NAMES = {
  HISTORY: 'history.json',
  LOCK: 'scheduler.lock',
  LOCK_CLEANUP: 'scheduler.cleanup.lock',
  CUSTOM_AUDIO_DIR: 'audio',
  DELIVERED_LEDGER: 'delivered-events.json'
} as const;

export const LIMITS = {
  MAX_AUDIO_FILE_BYTES: 15 * 1024 * 1024, // 15 MB
  SCHEDULER_LEASE_TTL_MS: 45_000,
  SCHEDULER_HEARTBEAT_MS: 15_000,
  SLEEP_DRIFT_THRESHOLD_MS: 90_000,
  MISSED_GRACE_WINDOW_MS: 120_000,
  MAX_TIMEOUT_MS: 60 * 60 * 1000, // 1h bounded timer chunk
  DELIVERED_EVENT_RETENTION_MS: 48 * 60 * 60 * 1000
} as const;

export const DEFAULT_AZAN_ASSET_RELATIVE = ['assets', 'audio', 'azan.mp3'] as const;
