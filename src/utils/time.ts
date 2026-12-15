import { DateTime, IANAZone } from 'luxon';
import type { LanguageCode, TimeFormat } from '../types';

export function getSafeTimezone(tz: string): string {
  if (tz && IANAZone.isValidZone(tz)) {
    return tz;
  }
  return DateTime.local().zoneName || 'UTC';
}

export function getDateKeyInZone(nowMs: number, timezone: string): string {
  const safeTz = getSafeTimezone(timezone);
  return DateTime.fromMillis(nowMs, { zone: safeTz }).toFormat('yyyy-MM-dd');
}

export function getLocalDateKey(nowMs = Date.now()): string {
  return DateTime.fromMillis(nowMs).toFormat('yyyy-MM-dd');
}

export function parseHHMM(value: string): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) {
    return null;
  }
  return {
    hour: Number(match[1]),
    minute: Number(match[2])
  };
}

export function zonedDateTimeFromDateKeyAndHHMM(
  dateKey: string,
  hhmm: string,
  timezone: string
): DateTime | null {
  const parsed = parseHHMM(hhmm);
  if (!parsed) {
    return null;
  }
  const safeTz = getSafeTimezone(timezone);
  const dt = DateTime.fromFormat(dateKey, 'yyyy-MM-dd', { zone: safeTz }).set({
    hour: parsed.hour,
    minute: parsed.minute,
    second: 0,
    millisecond: 0
  });
  return dt.isValid ? dt : null;
}

export function isTimeInWindow(
  nowMs: number,
  startHHMM: string,
  endHHMM: string,
  timezone?: string
): boolean {
  const start = parseHHMM(startHHMM);
  const end = parseHHMM(endHHMM);
  if (!start || !end) {
    return false;
  }
  const dt = timezone
    ? DateTime.fromMillis(nowMs, { zone: getSafeTimezone(timezone) })
    : DateTime.fromMillis(nowMs);
  const currentMins = dt.hour * 60 + dt.minute;
  const startMins = start.hour * 60 + start.minute;
  const endMins = end.hour * 60 + end.minute;

  if (startMins === endMins) {
    return false;
  }
  if (startMins < endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  // Overnight window (e.g., 23:00 -> 05:00)
  return currentMins >= startMins || currentMins < endMins;
}

export function formatTimeForUser(
  epochMs: number,
  timezone: string,
  timeFormat: TimeFormat,
  language: LanguageCode
): string {
  const safeTz = getSafeTimezone(timezone);
  const locale = language === 'ta' ? 'ta-IN' : 'en-US';
  const dt = DateTime.fromMillis(epochMs, { zone: safeTz }).setLocale(locale);
  return dt.toLocaleString({
    hour: 'numeric',
    minute: '2-digit',
    hour12: timeFormat === '12h'
  });
}

export function formatCountdown(targetMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

export function formatCompactCountdown(targetMs: number, nowMs: number): string {
  const diffMins = Math.max(0, Math.ceil((targetMs - nowMs) / 60_000));
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins}m`;
}
